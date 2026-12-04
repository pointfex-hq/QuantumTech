package com.quantumtech.backend.dto;

import com.quantumtech.backend.model.AdminUser;

public record LoginResponse(
        String token,
        String email,
        String name,
        String role,
        String sessionId,
        String profileImageUrl,
        boolean emailVerified,
        boolean requiresCode,
        String challengeToken
) {
    public LoginResponse(String token, String email, String name, String role) {
        this(token, email, name, role, null, null, true, false, null);
    }

    public static LoginResponse of(String token, AdminUser user) {
        return new LoginResponse(token, user.getEmail(), user.getName(), user.getRole(), null,
                user.getProfileImageUrl(), user.isEmailVerified(), false, null);
    }

    public static LoginResponse of(String token, AdminUser user, String sessionId) {
        return new LoginResponse(token, user.getEmail(), user.getName(), user.getRole(), sessionId,
                user.getProfileImageUrl(), user.isEmailVerified(), false, null);
    }

    public static LoginResponse codeRequired(AdminUser user, String challengeToken) {
        return new LoginResponse(null, user.getEmail(), user.getName(), user.getRole(), null,
                user.getProfileImageUrl(), user.isEmailVerified(), true, challengeToken);
    }
}
