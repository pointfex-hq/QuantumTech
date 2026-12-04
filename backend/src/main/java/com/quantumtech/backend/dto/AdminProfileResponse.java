package com.quantumtech.backend.dto;

public record AdminProfileResponse(
        String name,
        String email,
        String role,
        String profileImageUrl,
        boolean emailVerified,
        String pendingEmail,
        boolean twoFactorEnabled,
        boolean newDeviceAlertsEnabled
) {}
