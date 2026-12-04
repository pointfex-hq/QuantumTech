package com.quantumtech.backend.dto;

import jakarta.validation.constraints.NotBlank;

public record VerifyAdminEmailChangeRequest(@NotBlank String token) {}
