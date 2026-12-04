package com.quantumtech.backend.dto;

import jakarta.validation.constraints.NotBlank;

public record AdminSecurityRequest(
        @NotBlank String currentPassword,
        boolean twoFactorEnabled,
        boolean newDeviceAlertsEnabled
) {}
