package com.quantumtech.backend.service;

import com.quantumtech.backend.dto.CustomerAuthResponse;
import com.quantumtech.backend.dto.CustomerLoginRequest;
import com.quantumtech.backend.dto.LoginRequest;
import com.quantumtech.backend.dto.LoginResponse;
import com.quantumtech.backend.exception.ApiException;
import com.quantumtech.backend.model.AdminUser;
import com.quantumtech.backend.repository.AdminUserRepository;
import org.junit.jupiter.api.Test;
import org.springframework.http.HttpStatus;

import java.util.Optional;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.*;

class UniversalAuthServiceTest {
    @Test
    void authenticatesAdminAndReturnsAdminAccountType() {
        AdminUserRepository admins = mock(AdminUserRepository.class);
        AdminUser admin = new AdminUser();
        admin.setEmail("admin@example.com");
        when(admins.findByEmailIgnoreCase("admin@example.com")).thenReturn(Optional.of(admin));
        AuthService adminAuth = mock(AuthService.class);
        when(adminAuth.login(any(LoginRequest.class), anyString(), anyString())).thenReturn(
                new LoginResponse("admin-token", "admin@example.com", "Admin", "Owner"));
        CustomerAccountService customerAccounts = mock(CustomerAccountService.class);
        UniversalAuthService service = new UniversalAuthService(
                admins, adminAuth, customerAccounts);

        var response = service.login(new LoginRequest(" admin@example.com ", "password", true));

        assertEquals("ADMIN", response.accountType());
        assertEquals("Owner", response.role());
        assertEquals("admin-token", response.token());
        verify(adminAuth).login(new LoginRequest("admin@example.com", "password", true), "", "");
        verifyNoInteractions(customerAccounts);
    }

    @Test
    void authenticatesCustomerAndReturnsCustomerAccountData() {
        AdminUserRepository admins = mock(AdminUserRepository.class);
        when(admins.findByEmailIgnoreCase("customer@example.com")).thenReturn(Optional.empty());
        CustomerAccountService customerAccounts = mock(CustomerAccountService.class);
        when(customerAccounts.login(new CustomerLoginRequest("customer@example.com", "password")))
                .thenReturn(new CustomerAuthResponse("customer-token", "customer-1",
                        "customer@example.com", "Customer", "01712345678",
                        "Inside Dhaka", "House 10, Road 2", "Customer"));
        UniversalAuthService service = new UniversalAuthService(
                admins, mock(AuthService.class), customerAccounts);

        var response = service.login(new LoginRequest("customer@example.com", "password", false));

        assertEquals("CUSTOMER", response.accountType());
        assertEquals("Customer", response.role());
        assertEquals("customer-1", response.id());
        assertEquals("customer-token", response.token());
    }

    @Test
    void doesNotFallBackToCustomerLoginWhenAnAdministratorPasswordIsInvalid() {
        AdminUserRepository admins = mock(AdminUserRepository.class);
        when(admins.findByEmailIgnoreCase("admin@example.com")).thenReturn(Optional.of(new AdminUser()));
        AuthService adminAuth = mock(AuthService.class);
        var invalidCredentials = new ApiException(HttpStatus.UNAUTHORIZED, "Invalid credentials");
        when(adminAuth.login(any(LoginRequest.class), anyString(), anyString())).thenThrow(invalidCredentials);
        CustomerAccountService customerAccounts = mock(CustomerAccountService.class);
        UniversalAuthService service = new UniversalAuthService(admins, adminAuth, customerAccounts);

        assertThrows(ApiException.class, () ->
                service.login(new LoginRequest("admin@example.com", "wrong-password", false)));
        verifyNoInteractions(customerAccounts);
    }

    @Test
    void doesNotAllowUniversalLoginToBypassAdminTwoStepSignIn() {
        AdminUserRepository admins = mock(AdminUserRepository.class);
        AdminUser admin = new AdminUser();
        admin.setEmail("admin@example.com");
        admin.setTwoFactorEnabled(true);
        when(admins.findByEmailIgnoreCase("admin@example.com")).thenReturn(Optional.of(admin));
        AuthService adminAuth = mock(AuthService.class);
        CustomerAccountService customerAccounts = mock(CustomerAccountService.class);
        UniversalAuthService service = new UniversalAuthService(admins, adminAuth, customerAccounts);

        assertThrows(ApiException.class, () ->
                service.login(new LoginRequest("admin@example.com", "password", false)));
        verifyNoInteractions(adminAuth, customerAccounts);
    }
}
