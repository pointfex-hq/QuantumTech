package com.quantumtech.backend.controller;

import com.quantumtech.backend.dto.AdminProfileResponse;
import com.quantumtech.backend.dto.AdminEmailChangeRequest;
import com.quantumtech.backend.dto.AdminPasswordChangeRequest;
import com.quantumtech.backend.dto.AdminSecurityRequest;
import com.quantumtech.backend.dto.AdminSessionInfo;
import com.quantumtech.backend.dto.UpdateAdminProfileRequest;
import com.quantumtech.backend.security.JwtService;
import com.quantumtech.backend.service.AuthService;
import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;

import java.security.Principal;
import java.util.Map;
import java.util.List;

@RestController
@RequestMapping("/api/admin/profile")
public class AdminProfileController {
    private final AuthService authService;
    private final JwtService jwtService;

    public AdminProfileController(AuthService authService, JwtService jwtService) {
        this.authService = authService;
        this.jwtService = jwtService;
    }

    @GetMapping
    public AdminProfileResponse getProfile(Principal principal) {
        return authService.getProfile(principal.getName());
    }

    @PutMapping
    public AdminProfileResponse updateProfile(Principal principal,
                                              @Valid @RequestBody UpdateAdminProfileRequest request) {
        return authService.updateProfile(principal.getName(), request);
    }

    @PostMapping("/email-change")
    public Map<String, String> requestEmailChange(Principal principal,
                                                  @Valid @RequestBody AdminEmailChangeRequest request) {
        authService.requestEmailChange(principal.getName(), request);
        return Map.of("message", "Verification link sent. Confirm the new address to finish changing your email.");
    }

    @PutMapping("/password")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void updatePassword(Principal principal, @RequestHeader("Authorization") String authorization,
                               @Valid @RequestBody AdminPasswordChangeRequest request) {
        authService.updatePassword(principal.getName(), request, currentSessionId(authorization));
    }

    @PutMapping("/security")
    public AdminProfileResponse updateSecurity(Principal principal, @RequestHeader("Authorization") String authorization,
                                               @Valid @RequestBody AdminSecurityRequest request) {
        return authService.updateSecurity(principal.getName(), request, currentSessionId(authorization));
    }

    @GetMapping("/sessions")
    public List<AdminSessionInfo> sessions(Principal principal, @RequestHeader("Authorization") String authorization) {
        return authService.listSessions(principal.getName(), currentSessionId(authorization));
    }

    @DeleteMapping("/sessions/{sessionId}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void revokeSession(Principal principal, @PathVariable String sessionId) {
        authService.revokeSession(principal.getName(), sessionId);
    }

    @DeleteMapping("/sessions")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void revokeOtherSessions(Principal principal, @RequestHeader("Authorization") String authorization) {
        authService.revokeOtherSessions(principal.getName(), currentSessionId(authorization));
    }

    private String currentSessionId(String authorization) {
        if (authorization == null || !authorization.startsWith("Bearer ")) {
            throw new ResponseStatusException(HttpStatus.UNAUTHORIZED, "Administrator session is unavailable");
        }
        return jwtService.extractSessionId(authorization.substring(7));
    }
}
