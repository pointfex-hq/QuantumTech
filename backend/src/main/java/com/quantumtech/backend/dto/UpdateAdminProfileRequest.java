package com.quantumtech.backend.dto;

import jakarta.validation.constraints.Size;

public record UpdateAdminProfileRequest(
        @jakarta.validation.constraints.NotBlank @Size(max = 100) String name,
        @Size(max = 2048) String profileImageUrl
) {}
