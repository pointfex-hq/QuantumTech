package com.quantumtech.backend.model;

import lombok.Data;

import java.time.Instant;

@Data
public class AdminLoginSession {
    private String id;
    private String deviceName;
    private String fingerprint;
    private Instant createdAt;
    private Instant expiresAt;
}
