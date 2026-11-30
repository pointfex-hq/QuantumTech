package com.quantumtech.backend.dto;

public record UniversalLoginResponse(
        String token,
        String accountType,
        String id,
        String email,
        String name,
        String phone,
        String deliveryArea,
        String address,
        String role
) {}
