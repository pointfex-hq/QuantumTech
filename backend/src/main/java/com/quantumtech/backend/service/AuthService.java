package com.quantumtech.backend.service;

import com.quantumtech.backend.dto.*;
import com.quantumtech.backend.exception.ApiException;
import com.quantumtech.backend.model.AdminLoginSession;
import com.quantumtech.backend.model.AdminUser;
import com.quantumtech.backend.repository.AdminUserRepository;
import com.quantumtech.backend.repository.CustomerUserRepository;
import com.quantumtech.backend.security.JwtService;
import org.springframework.http.HttpStatus;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.SecureRandom;
import java.time.Instant;
import java.util.ArrayList;
import java.util.HexFormat;
import java.util.List;
import java.util.Objects;
import java.util.UUID;

@Service
public class AuthService {
    private static final long EMAIL_CHANGE_EXPIRY_SECONDS = 30 * 60;
    private static final long LOGIN_CODE_EXPIRY_SECONDS = 10 * 60;
    private static final int MAX_LOGIN_CODE_ATTEMPTS = 5;

    private final AdminUserRepository users;
    private final CustomerUserRepository customers;
    private final PasswordEncoder passwordEncoder;
    private final JwtService jwtService;
    private final MailService mailService;

    public AuthService(AdminUserRepository users, CustomerUserRepository customers, PasswordEncoder passwordEncoder,
                       JwtService jwtService, MailService mailService) {
        this.users = users;
        this.customers = customers;
        this.passwordEncoder = passwordEncoder;
        this.jwtService = jwtService;
        this.mailService = mailService;
    }

    public LoginResponse login(LoginRequest request) {
        return login(request, "", "");
    }

    public LoginResponse login(LoginRequest request, String userAgent, String remoteAddress) {
        AdminUser user = users.findByEmailIgnoreCase(request.email().trim())
                .orElseThrow(() -> new ApiException(HttpStatus.UNAUTHORIZED, "Invalid credentials"));

        if (user.getLockedUntil() != null && user.getLockedUntil().isAfter(Instant.now())) {
            throw new ApiException(HttpStatus.LOCKED, "Account locked for 15 minutes");
        }

        if (!passwordEncoder.matches(request.password(), user.getPasswordHash())) {
            int attempts = user.getFailedAttempts() + 1;
            user.setFailedAttempts(attempts);
            if (attempts >= 5) user.setLockedUntil(Instant.now().plusSeconds(15 * 60));
            users.save(user);
            throw new ApiException(HttpStatus.UNAUTHORIZED,
                    attempts >= 5 ? "Account locked for 15 minutes" :
                            "Invalid credentials. " + (5 - attempts) + " attempt(s) remaining");
        }

        user.setFailedAttempts(0);
        user.setLockedUntil(null);
        if (user.isTwoFactorEnabled()) {
            if (!user.isEmailVerified()) {
                throw new ApiException(HttpStatus.CONFLICT,
                        "Verify your administrator email before enabling two-step sign-in");
            }
            return issueLoginCode(user);
        }
        return createLoginSession(user, userAgent, remoteAddress);
    }

    public LoginResponse verifyLoginCode(AdminLoginCodeRequest request, String userAgent, String remoteAddress) {
        String challengeHash = hash(request.challengeToken());
        AdminUser user = users.findByLoginChallengeTokenHash(challengeHash)
                .orElseThrow(() -> new ApiException(HttpStatus.UNAUTHORIZED, "Sign-in code is invalid or expired"));
        Instant now = Instant.now();
        if (user.getLoginCodeExpiresAt() == null || !user.getLoginCodeExpiresAt().isAfter(now)) {
            clearLoginChallenge(user);
            users.save(user);
            throw new ApiException(HttpStatus.UNAUTHORIZED, "Sign-in code is invalid or expired");
        }
        if (!hash(request.code()).equals(user.getLoginCodeHash())) {
            user.setLoginCodeAttempts(user.getLoginCodeAttempts() + 1);
            if (user.getLoginCodeAttempts() >= MAX_LOGIN_CODE_ATTEMPTS) clearLoginChallenge(user);
            users.save(user);
            throw new ApiException(HttpStatus.UNAUTHORIZED, "Sign-in code is incorrect");
        }

        clearLoginChallenge(user);
        user.setLastLoginAt(now);
        return createLoginSession(user, userAgent, remoteAddress);
    }

    private LoginResponse issueLoginCode(AdminUser user) {
        String challengeToken = randomToken();
        String code = String.format("%06d", new SecureRandom().nextInt(1_000_000));
        user.setLoginChallengeTokenHash(hash(challengeToken));
        user.setLoginCodeHash(hash(code));
        user.setLoginCodeExpiresAt(Instant.now().plusSeconds(LOGIN_CODE_EXPIRY_SECONDS));
        user.setLoginCodeAttempts(0);
        users.save(user);

        if (!mailService.sendAdminLoginCode(user.getEmail(), code)) {
            clearLoginChallenge(user);
            users.save(user);
            throw new ApiException(HttpStatus.SERVICE_UNAVAILABLE, "Unable to send a sign-in code. Please try again.");
        }
        return LoginResponse.codeRequired(user, challengeToken);
    }

    private LoginResponse createLoginSession(AdminUser user, String userAgent, String remoteAddress) {
        Instant now = Instant.now();
        List<AdminLoginSession> sessions = sessionsOf(user);
        sessions.removeIf(session -> session.getExpiresAt() == null || !session.getExpiresAt().isAfter(now));
        String fingerprint = hash(Objects.toString(userAgent, "") + "|" + Objects.toString(remoteAddress, ""));
        boolean isNewDevice = !knownDevicesOf(user).contains(fingerprint);

        AdminLoginSession session = new AdminLoginSession();
        session.setId(UUID.randomUUID().toString());
        session.setDeviceName(deviceName(userAgent));
        session.setFingerprint(fingerprint);
        session.setCreatedAt(now);
        session.setExpiresAt(now.plusMillis(jwtService.getExpirationMs()));
        sessions.add(session);

        List<String> knownDevices = knownDevicesOf(user);
        if (isNewDevice) {
            knownDevices.add(fingerprint);
            if (knownDevices.size() > 20) knownDevices.remove(0);
        }
        if (sessions.size() > 10) sessions.remove(0);
        user.setSessions(sessions);
        user.setKnownDeviceFingerprints(knownDevices);
        user.setLastLoginAt(now);
        AdminUser saved = users.save(user);

        if (isNewDevice && user.isNewDeviceAlertsEnabled()) {
            mailService.sendNewAdminDeviceAlert(user.getEmail(), session.getDeviceName(),
                    Objects.toString(remoteAddress, "unknown"));
        }
        String token = jwtService.generateToken(saved.getEmail(), "ADMIN", session.getId());
        return LoginResponse.of(token, saved, session.getId());
    }

    public AdminProfileResponse getProfile(String email) {
        return profile(findAdmin(email));
    }

    public AdminProfileResponse updateProfile(String email, UpdateAdminProfileRequest request) {
        AdminUser user = findAdmin(email);
        user.setName(request.name().trim());
        String imageUrl = request.profileImageUrl() == null ? "" : request.profileImageUrl().trim();
        if (!imageUrl.isEmpty() && !imageUrl.startsWith("https://")) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "Profile photo must be uploaded to a secure image URL");
        }
        user.setProfileImageUrl(imageUrl.isEmpty() ? null : imageUrl);
        return profile(users.save(user));
    }

    public void requestEmailChange(String email, AdminEmailChangeRequest request) {
        AdminUser user = findAdmin(email);
        verifyCurrentPassword(user, request.currentPassword());
        String newEmail = request.newEmail().trim().toLowerCase();
        if (newEmail.equalsIgnoreCase(user.getEmail())) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "Enter a different email address");
        }
        ensureEmailAvailable(user, newEmail);

        String token = randomToken();
        user.setPendingEmail(newEmail);
        user.setEmailChangeTokenHash(hash(token));
        user.setEmailChangeExpiresAt(Instant.now().plusSeconds(EMAIL_CHANGE_EXPIRY_SECONDS));
        users.save(user);
        if (!mailService.sendAdminEmailChangeLink(newEmail, token)) {
            user.setPendingEmail(null);
            user.setEmailChangeTokenHash(null);
            user.setEmailChangeExpiresAt(null);
            users.save(user);
            throw new ApiException(HttpStatus.SERVICE_UNAVAILABLE,
                    "Unable to send the verification link. Please try again.");
        }
    }

    public void verifyEmailChange(String token) {
        String tokenHash = hash(token);
        AdminUser user = users.findByEmailChangeTokenHash(tokenHash)
                .orElseThrow(() -> new ApiException(HttpStatus.BAD_REQUEST, "Email verification link is invalid"));
        if (user.getEmailChangeExpiresAt() == null || !user.getEmailChangeExpiresAt().isAfter(Instant.now())) {
            clearEmailChange(user);
            users.save(user);
            throw new ApiException(HttpStatus.BAD_REQUEST, "Email verification link has expired");
        }
        ensureEmailAvailable(user, user.getPendingEmail());
        user.setEmail(user.getPendingEmail());
        user.setEmailVerified(true);
        clearEmailChange(user);
        user.setSessions(new ArrayList<>());
        users.save(user);
    }

    public void updatePassword(String email, AdminPasswordChangeRequest request, String currentSessionId) {
        AdminUser user = findAdmin(email);
        verifyCurrentPassword(user, request.currentPassword());
        int passwordBytes = request.newPassword().getBytes(StandardCharsets.UTF_8).length;
        if (passwordBytes < 8 || passwordBytes > 72) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "Password must be between 8 and 72 bytes");
        }
        if (passwordEncoder.matches(request.newPassword(), user.getPasswordHash())) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "Choose a password you have not used before");
        }
        user.setPasswordHash(passwordEncoder.encode(request.newPassword()));
        user.setResetTokenHash(null);
        user.setResetTokenExpiresAt(null);
        user.setSessions(sessionsOf(user).stream()
                .filter(session -> session.getId().equals(currentSessionId))
                .collect(ArrayList::new, ArrayList::add, ArrayList::addAll));
        users.save(user);
    }

    public AdminProfileResponse updateSecurity(String email, AdminSecurityRequest request, String currentSessionId) {
        AdminUser user = findAdmin(email);
        verifyCurrentPassword(user, request.currentPassword());
        if (request.twoFactorEnabled() && !user.isEmailVerified()) {
            throw new ApiException(HttpStatus.CONFLICT,
                    "Verify your administrator email before enabling two-step sign-in");
        }
        user.setTwoFactorEnabled(request.twoFactorEnabled());
        user.setNewDeviceAlertsEnabled(request.newDeviceAlertsEnabled());
        if (request.twoFactorEnabled()) {
            user.setSessions(sessionsOf(user).stream()
                    .filter(session -> session.getId().equals(currentSessionId))
                    .collect(ArrayList::new, ArrayList::add, ArrayList::addAll));
        }
        return profile(users.save(user));
    }

    public List<AdminSessionInfo> listSessions(String email, String currentSessionId) {
        Instant now = Instant.now();
        return sessionsOf(findAdmin(email)).stream()
                .filter(session -> session.getExpiresAt() != null && session.getExpiresAt().isAfter(now))
                .sorted((first, second) -> second.getCreatedAt().compareTo(first.getCreatedAt()))
                .map(session -> new AdminSessionInfo(session.getId(), session.getDeviceName(),
                        session.getCreatedAt(), session.getId().equals(currentSessionId)))
                .toList();
    }

    public void revokeSession(String email, String sessionId) {
        AdminUser user = findAdmin(email);
        List<AdminLoginSession> sessions = sessionsOf(user);
        boolean removed = sessions.removeIf(session -> session.getId().equals(sessionId));
        if (!removed) throw new ApiException(HttpStatus.NOT_FOUND, "Administrator session not found");
        user.setSessions(sessions);
        users.save(user);
    }

    public void revokeOtherSessions(String email, String currentSessionId) {
        AdminUser user = findAdmin(email);
        user.setSessions(sessionsOf(user).stream()
                .filter(session -> session.getId().equals(currentSessionId))
                .collect(ArrayList::new, ArrayList::add, ArrayList::addAll));
        users.save(user);
    }

    private void ensureEmailAvailable(AdminUser user, String email) {
        users.findByEmailIgnoreCase(email)
                .filter(existing -> !existing.getId().equals(user.getId()))
                .ifPresent(existing -> {
                    throw new ApiException(HttpStatus.CONFLICT, "That administrator email is already in use");
                });
        if (customers.existsByEmailIgnoreCase(email)) {
            throw new ApiException(HttpStatus.CONFLICT, "That email is already used by a customer account");
        }
    }

    private void verifyCurrentPassword(AdminUser user, String password) {
        if (!passwordEncoder.matches(password, user.getPasswordHash())) {
            throw new ApiException(HttpStatus.UNAUTHORIZED, "Current password is incorrect");
        }
    }

    private AdminUser findAdmin(String email) {
        return users.findByEmailIgnoreCase(email)
                .orElseThrow(() -> new ApiException(HttpStatus.NOT_FOUND, "Administrator not found"));
    }

    private static AdminProfileResponse profile(AdminUser user) {
        return new AdminProfileResponse(user.getName(), user.getEmail(), user.getRole(),
                user.getProfileImageUrl(), user.isEmailVerified(), user.getPendingEmail(),
                user.isTwoFactorEnabled(), user.isNewDeviceAlertsEnabled());
    }

    private static List<AdminLoginSession> sessionsOf(AdminUser user) {
        if (user.getSessions() == null) user.setSessions(new ArrayList<>());
        return user.getSessions();
    }

    private static List<String> knownDevicesOf(AdminUser user) {
        if (user.getKnownDeviceFingerprints() == null) user.setKnownDeviceFingerprints(new ArrayList<>());
        return user.getKnownDeviceFingerprints();
    }

    private static void clearLoginChallenge(AdminUser user) {
        user.setLoginChallengeTokenHash(null);
        user.setLoginCodeHash(null);
        user.setLoginCodeExpiresAt(null);
        user.setLoginCodeAttempts(0);
    }

    private static void clearEmailChange(AdminUser user) {
        user.setPendingEmail(null);
        user.setEmailChangeTokenHash(null);
        user.setEmailChangeExpiresAt(null);
    }

    private static String deviceName(String userAgent) {
        String agent = Objects.toString(userAgent, "").toLowerCase();
        String browser = agent.contains("edg/") ? "Edge"
                : agent.contains("firefox/") ? "Firefox"
                : agent.contains("chrome/") ? "Chrome"
                : agent.contains("safari/") ? "Safari"
                : "Unknown browser";
        String platform = agent.contains("iphone") || agent.contains("ipad") ? "iOS"
                : agent.contains("android") ? "Android"
                : agent.contains("windows") ? "Windows"
                : agent.contains("mac os") ? "macOS"
                : agent.contains("linux") ? "Linux"
                : "Unknown device";
        return browser + " · " + platform;
    }

    private static String randomToken() {
        byte[] bytes = new byte[32];
        new SecureRandom().nextBytes(bytes);
        return HexFormat.of().formatHex(bytes);
    }

    private static String hash(String value) {
        try {
            MessageDigest digest = MessageDigest.getInstance("SHA-256");
            return HexFormat.of().formatHex(digest.digest(value.getBytes(StandardCharsets.UTF_8)));
        } catch (Exception ex) {
            throw new IllegalStateException(ex);
        }
    }

    public void forgotPassword(String email) {
        users.findByEmailIgnoreCase(email.trim()).ifPresent(user -> {
            String token = randomToken();
            user.setResetTokenHash(hash(token));
            user.setResetTokenExpiresAt(Instant.now().plusSeconds(30 * 60));
            users.save(user);
            mailService.sendResetLink(user.getEmail(), token);
        });
    }

    public void resetPassword(String token, String newPassword) {
        String tokenHash = hash(token);
        AdminUser user = users.findByResetTokenHash(tokenHash)
                .orElseThrow(() -> new ApiException(HttpStatus.BAD_REQUEST, "Reset link is invalid"));

        if (user.getResetTokenExpiresAt() == null || user.getResetTokenExpiresAt().isBefore(Instant.now())) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "Reset link has expired");
        }
        int passwordBytes = newPassword.getBytes(StandardCharsets.UTF_8).length;
        if (passwordBytes < 8 || passwordBytes > 72) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "Password must be between 8 and 72 bytes");
        }

        user.setPasswordHash(passwordEncoder.encode(newPassword));
        user.setResetTokenHash(null);
        user.setResetTokenExpiresAt(null);
        user.setFailedAttempts(0);
        user.setLockedUntil(null);
        user.setSessions(new ArrayList<>());
        users.save(user);
    }
}
