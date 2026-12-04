package com.quantumtech.backend.service;

import com.quantumtech.backend.dto.CustomerAuthResponse;
import com.quantumtech.backend.dto.CustomerLoginRequest;
import com.quantumtech.backend.dto.CustomerRegistrationRequest;
import com.quantumtech.backend.dto.LoginRequest;
import com.quantumtech.backend.dto.LoginResponse;
import com.quantumtech.backend.dto.UniversalLoginResponse;
import com.quantumtech.backend.exception.ApiException;
import com.quantumtech.backend.repository.AdminUserRepository;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;

@Service
public class UniversalAuthService {
    private final AdminUserRepository admins;
    private final AuthService adminAuth;
    private final CustomerAccountService customerAccounts;

    public UniversalAuthService(AdminUserRepository admins, AuthService adminAuth,
                                CustomerAccountService customerAccounts) {
        this.admins = admins;
        this.adminAuth = adminAuth;
        this.customerAccounts = customerAccounts;
    }

    public UniversalLoginResponse login(LoginRequest request) {
        return login(request, "", "");
    }

    public UniversalLoginResponse login(LoginRequest request, String userAgent, String remoteAddress) {
        String email = request.email().trim();
        var adminUser = admins.findByEmailIgnoreCase(email);
        if (adminUser.isPresent()) {
            if (adminUser.get().isTwoFactorEnabled()) {
                throw new ApiException(HttpStatus.BAD_REQUEST,
                        "Use administrator sign-in to complete two-step verification");
            }
            LoginResponse admin = adminAuth.login(
                    new LoginRequest(email, request.password(), request.rememberMe()), userAgent, remoteAddress);
            return new UniversalLoginResponse(admin.token(), "ADMIN", null, admin.email(), admin.name(),
                    null, null, null, admin.role());
        }

        CustomerAuthResponse customer = customerAccounts.login(
                new CustomerLoginRequest(email, request.password()));
        return new UniversalLoginResponse(customer.token(), "CUSTOMER", customer.id(), customer.email(),
                customer.name(), customer.phone(), customer.deliveryArea(), customer.address(), customer.role());
    }

    public CustomerAuthResponse registerCustomer(CustomerRegistrationRequest request) {
        return customerAccounts.register(request);
    }
}
