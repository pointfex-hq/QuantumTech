package com.quantumtech.backend.model;

import lombok.Data;
import org.springframework.data.annotation.Id;
import org.springframework.data.mongodb.core.mapping.Document;

import java.time.Instant;
import java.util.ArrayList;
import java.util.List;

@Data
@Document("adminUsers")
public class AdminUser {
    @Id private String id;
    private String name;
    private String email;
    private String passwordHash;
    private String profileImageUrl;
    private boolean emailVerified = true;
    private String pendingEmail;
    private String emailChangeTokenHash;
    private Instant emailChangeExpiresAt;
    private boolean twoFactorEnabled;
    private boolean newDeviceAlertsEnabled;
    private String role = "Owner";
    private String status = "Active";
    private int failedAttempts;
    private Instant lockedUntil;
    private Instant lastLoginAt;
    private String resetTokenHash;
    private Instant resetTokenExpiresAt;
    private String loginChallengeTokenHash;
    private String loginCodeHash;
    private Instant loginCodeExpiresAt;
    private int loginCodeAttempts;
    private List<AdminLoginSession> sessions = new ArrayList<>();
    private List<String> knownDeviceFingerprints = new ArrayList<>();
}
