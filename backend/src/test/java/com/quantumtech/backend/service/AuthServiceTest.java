package com.quantumtech.backend.service;

import com.quantumtech.backend.dto.AdminLoginCodeRequest;
import com.quantumtech.backend.dto.AdminEmailChangeRequest;
import com.quantumtech.backend.dto.AdminPasswordChangeRequest;
import com.quantumtech.backend.dto.LoginRequest;
import com.quantumtech.backend.dto.UpdateAdminProfileRequest;
import com.quantumtech.backend.exception.ApiException;
import com.quantumtech.backend.model.AdminLoginSession;
import com.quantumtech.backend.model.AdminUser;
import com.quantumtech.backend.repository.AdminUserRepository;
import com.quantumtech.backend.repository.CustomerUserRepository;
import com.quantumtech.backend.security.JwtService;
import org.junit.jupiter.api.Test;
import org.springframework.security.crypto.password.PasswordEncoder;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.time.Instant;
import java.util.ArrayList;
import java.util.HexFormat;
import java.util.List;
import java.util.Optional;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;
import org.mockito.ArgumentCaptor;

class AuthServiceTest {
    @Test
    void updatesAdminProfileNameAndPhoto() {
        AdminUserRepository users = mock(AdminUserRepository.class);
        JwtService jwtService = mock(JwtService.class);
        AdminUser user = new AdminUser();
        user.setId("admin-1");
        user.setEmail("old@example.com");
        user.setName("Old Name");
        when(users.findByEmailIgnoreCase("old@example.com")).thenReturn(Optional.of(user));
        when(users.save(user)).thenReturn(user);
        AuthService service = new AuthService(users, mock(CustomerUserRepository.class), null, jwtService, null);

        var response = service.updateProfile("old@example.com",
                new UpdateAdminProfileRequest(" New Name ", "https://images.example.com/profile.jpg"));

        assertEquals("New Name", user.getName());
        assertEquals("https://images.example.com/profile.jpg", user.getProfileImageUrl());
        assertEquals("old@example.com", user.getEmail());
        assertEquals("New Name", response.name());
        verify(users).save(user);
    }

    @Test
    void rejectsInsecureAdminProfilePhotoUrl() {
        AdminUserRepository users = mock(AdminUserRepository.class);
        AdminUser user = new AdminUser();
        user.setId("admin-1");
        user.setEmail("old@example.com");
        when(users.findByEmailIgnoreCase("old@example.com")).thenReturn(Optional.of(user));
        AuthService service = new AuthService(
                users, mock(CustomerUserRepository.class), null, mock(JwtService.class), null);

        assertThrows(ApiException.class, () -> service.updateProfile("old@example.com",
                new UpdateAdminProfileRequest("Name", "http://images.example.com/profile.jpg")));
        verify(users, never()).save(any(AdminUser.class));
    }

    @Test
    void requiresAndVerifiesEmailCodeWhenTwoStepSignInIsEnabled() throws Exception {
        AdminUserRepository users = mock(AdminUserRepository.class);
        PasswordEncoder passwordEncoder = mock(PasswordEncoder.class);
        JwtService jwtService = mock(JwtService.class);
        MailService mailService = mock(MailService.class);
        AdminUser user = new AdminUser();
        user.setId("admin-1");
        user.setEmail("admin@example.com");
        user.setName("Admin");
        user.setPasswordHash("encoded-password");
        user.setTwoFactorEnabled(true);
        user.setEmailVerified(true);
        when(users.findByEmailIgnoreCase("admin@example.com")).thenReturn(Optional.of(user));
        when(passwordEncoder.matches("correct-password", "encoded-password")).thenReturn(true);
        when(users.save(user)).thenReturn(user);
        when(mailService.sendAdminLoginCode(eq("admin@example.com"), anyString())).thenReturn(true);
        when(jwtService.getExpirationMs()).thenReturn(3_600_000L);
        when(jwtService.generateToken(eq("admin@example.com"), eq("ADMIN"), anyString())).thenReturn("admin-token");
        AuthService service = new AuthService(users, mock(CustomerUserRepository.class), passwordEncoder,
                jwtService, mailService);

        var challenge = service.login(new LoginRequest("admin@example.com", "correct-password", true),
                "Mozilla/5.0 (X11; Linux x86_64) Chrome/120.0", "127.0.0.1");

        assertTrue(challenge.requiresCode());
        assertNotNull(challenge.challengeToken());
        assertNull(challenge.token());
        ArgumentCaptor<String> codeCaptor = ArgumentCaptor.forClass(String.class);
        verify(mailService).sendAdminLoginCode(eq("admin@example.com"), codeCaptor.capture());
        when(users.findByLoginChallengeTokenHash(hash(challenge.challengeToken()))).thenReturn(Optional.of(user));

        var session = service.verifyLoginCode(
                new AdminLoginCodeRequest(challenge.challengeToken(), codeCaptor.getValue()),
                "Mozilla/5.0 (X11; Linux x86_64) Chrome/120.0", "127.0.0.1");

        assertFalse(session.requiresCode());
        assertEquals("admin-token", session.token());
        assertNotNull(session.sessionId());
        assertEquals(1, user.getSessions().size());
        verify(jwtService).generateToken("admin@example.com", "ADMIN", user.getSessions().get(0).getId());
    }

    @Test
    void passwordChangeKeepsOnlyTheCurrentSession() {
        AdminUserRepository users = mock(AdminUserRepository.class);
        PasswordEncoder passwordEncoder = mock(PasswordEncoder.class);
        AdminUser user = new AdminUser();
        user.setId("admin-1");
        user.setEmail("admin@example.com");
        user.setPasswordHash("old-hash");
        user.setSessions(new ArrayList<>(List.of(session("current"), session("other"))));
        when(users.findByEmailIgnoreCase("admin@example.com")).thenReturn(Optional.of(user));
        when(passwordEncoder.matches("old-password", "old-hash")).thenReturn(true);
        when(passwordEncoder.matches("New-password-123", "old-hash")).thenReturn(false);
        when(passwordEncoder.encode("New-password-123")).thenReturn("new-hash");
        when(users.save(user)).thenReturn(user);
        AuthService service = new AuthService(users, mock(CustomerUserRepository.class), passwordEncoder,
                mock(JwtService.class), mock(MailService.class));

        service.updatePassword("admin@example.com",
                new AdminPasswordChangeRequest("old-password", "New-password-123"), "current");

        assertEquals("new-hash", user.getPasswordHash());
        assertEquals(1, user.getSessions().size());
        assertEquals("current", user.getSessions().get(0).getId());
    }

    @Test
    void emailChangeRequiresVerificationAndRevokesExistingSessions() throws Exception {
        AdminUserRepository users = mock(AdminUserRepository.class);
        CustomerUserRepository customers = mock(CustomerUserRepository.class);
        PasswordEncoder passwordEncoder = mock(PasswordEncoder.class);
        MailService mailService = mock(MailService.class);
        AdminUser user = new AdminUser();
        user.setId("admin-1");
        user.setEmail("old@example.com");
        user.setPasswordHash("encoded-password");
        user.setSessions(new ArrayList<>(List.of(session("active-session"))));
        when(users.findByEmailIgnoreCase("old@example.com")).thenReturn(Optional.of(user));
        when(users.findByEmailIgnoreCase("new@example.com")).thenReturn(Optional.empty());
        when(passwordEncoder.matches("current-password", "encoded-password")).thenReturn(true);
        when(mailService.sendAdminEmailChangeLink(eq("new@example.com"), anyString())).thenReturn(true);
        when(users.save(user)).thenReturn(user);
        AuthService service = new AuthService(users, customers, passwordEncoder,
                mock(JwtService.class), mailService);

        service.requestEmailChange("old@example.com",
                new AdminEmailChangeRequest("new@example.com", "current-password"));

        ArgumentCaptor<String> tokenCaptor = ArgumentCaptor.forClass(String.class);
        verify(mailService).sendAdminEmailChangeLink(eq("new@example.com"), tokenCaptor.capture());
        when(users.findByEmailChangeTokenHash(hash(tokenCaptor.getValue()))).thenReturn(Optional.of(user));

        service.verifyEmailChange(tokenCaptor.getValue());

        assertEquals("new@example.com", user.getEmail());
        assertTrue(user.isEmailVerified());
        assertTrue(user.getSessions().isEmpty());
    }

    private static AdminLoginSession session(String id) {
        AdminLoginSession session = new AdminLoginSession();
        session.setId(id);
        session.setDeviceName("Test device");
        session.setCreatedAt(Instant.now());
        session.setExpiresAt(Instant.now().plusSeconds(3600));
        return session;
    }

    private static String hash(String value) throws Exception {
        return HexFormat.of().formatHex(MessageDigest.getInstance("SHA-256")
                .digest(value.getBytes(StandardCharsets.UTF_8)));
    }
}
