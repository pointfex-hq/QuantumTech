package com.quantumtech.backend.controller;

import com.quantumtech.backend.dto.ForgotPasswordRequest;
import com.quantumtech.backend.dto.CustomerAuthResponse;
import com.quantumtech.backend.dto.CustomerLoginRequest;
import com.quantumtech.backend.dto.CustomerRegistrationRequest;
import com.quantumtech.backend.dto.CustomerResetOtpResponse;
import com.quantumtech.backend.dto.AdminLoginCodeRequest;
import com.quantumtech.backend.dto.VerifyAdminEmailChangeRequest;
import com.quantumtech.backend.dto.LoginRequest;
import com.quantumtech.backend.dto.LoginResponse;
import com.quantumtech.backend.dto.ResetPasswordRequest;
import com.quantumtech.backend.dto.UniversalLoginResponse;
import com.quantumtech.backend.dto.VerifyCustomerResetOtpRequest;
import com.quantumtech.backend.service.CustomerAccountService;
import com.quantumtech.backend.service.AuthService;
import com.quantumtech.backend.service.UniversalAuthService;
import jakarta.validation.Valid;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;
import jakarta.servlet.http.HttpServletRequest;

import java.util.Map;

@RestController
@RequestMapping("/api/auth")
public class AuthController {
    private final AuthService authService;
    private final CustomerAccountService customerAccounts;
    private final UniversalAuthService universalAuthService;

    public AuthController(AuthService authService, CustomerAccountService customerAccounts,
                          UniversalAuthService universalAuthService) {
        this.authService = authService;
        this.customerAccounts = customerAccounts;
        this.universalAuthService = universalAuthService;
    }

    @PostMapping("/customer/register")
    public CustomerAuthResponse registerCustomer(@Valid @RequestBody CustomerRegistrationRequest request) {
        return universalAuthService.registerCustomer(request);
    }

    @PostMapping("/customer/login")
    public CustomerAuthResponse loginCustomer(@Valid @RequestBody CustomerLoginRequest request) {
        return customerAccounts.login(request);
    }

    @PostMapping("/customer/forgot-password")
    public ResponseEntity<Map<String, String>> forgotCustomerPassword(
            @Valid @RequestBody ForgotPasswordRequest request) {
        customerAccounts.forgotPassword(request.email());
            return ResponseEntity.ok(Map.of(
                    "message", "If the account exists and is eligible, a reset code will be sent."));
    }

    @PostMapping("/customer/verify-reset-otp")
    public CustomerResetOtpResponse verifyCustomerResetOtp(
            @Valid @RequestBody VerifyCustomerResetOtpRequest request) {
        return new CustomerResetOtpResponse(
                customerAccounts.verifyPasswordResetOtp(request.email(), request.otp()));
    }

    @PostMapping("/customer/reset-password")
    public ResponseEntity<Map<String, String>> resetCustomerPassword(
            @Valid @RequestBody ResetPasswordRequest request) {
        customerAccounts.resetPassword(request.token(), request.newPassword());
        return ResponseEntity.ok(Map.of("message", "Password reset successfully."));
    }

    @PostMapping("/login")
    public LoginResponse login(@Valid @RequestBody LoginRequest request, HttpServletRequest httpRequest) {
        return authService.login(request, httpRequest.getHeader("User-Agent"), httpRequest.getRemoteAddr());
    }

    @PostMapping("/verify-admin-login-code")
    public LoginResponse verifyAdminLoginCode(@Valid @RequestBody AdminLoginCodeRequest request,
                                              HttpServletRequest httpRequest) {
        return authService.verifyLoginCode(request,
                httpRequest.getHeader("User-Agent"), httpRequest.getRemoteAddr());
    }

    @PostMapping("/verify-email-change")
    public ResponseEntity<Map<String, String>> verifyAdminEmailChange(
            @Valid @RequestBody VerifyAdminEmailChangeRequest request) {
        authService.verifyEmailChange(request.token());
        return ResponseEntity.ok(Map.of("message", "Administrator email verified. Please sign in again."));
    }

    @PostMapping("/universal-login")
    public UniversalLoginResponse universalLogin(@Valid @RequestBody LoginRequest request,
                                                 HttpServletRequest httpRequest) {
        return universalAuthService.login(request, httpRequest.getHeader("User-Agent"), httpRequest.getRemoteAddr());
    }

    @PostMapping("/forgot-password")
    public ResponseEntity<Map<String, String>> forgot(@Valid @RequestBody ForgotPasswordRequest request) {
        authService.forgotPassword(request.email());
        return ResponseEntity.ok(Map.of("message", "If the account exists, a reset link will be sent."));
    }

    @PostMapping("/reset-password")
    public ResponseEntity<Map<String, String>> reset(@Valid @RequestBody ResetPasswordRequest request) {
        authService.resetPassword(request.token(), request.newPassword());
        return ResponseEntity.ok(Map.of("message", "Password reset successfully."));
    }
}
