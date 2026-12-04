package com.quantumtech.backend.config;

import com.quantumtech.backend.model.AdminUser;
import com.quantumtech.backend.repository.AdminUserRepository;
import org.junit.jupiter.api.Test;
import org.springframework.security.crypto.password.PasswordEncoder;

import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

class AdminStartupTest {
    @Test
    void refusesToCreateFirstAdminWithoutConfiguredCredentials() {
        AdminUserRepository users = mock(AdminUserRepository.class);
        when(users.count()).thenReturn(0L);
        AdminStartup startup = new AdminStartup(users, mock(PasswordEncoder.class), "", "");

        assertThrows(IllegalStateException.class, () -> startup.run());
        verify(users, never()).save(any(AdminUser.class));
    }

    @Test
    void doesNotRequireBootstrapCredentialsWhenAnAdminAlreadyExists() {
        AdminUserRepository users = mock(AdminUserRepository.class);
        when(users.count()).thenReturn(1L);
        AdminStartup startup = new AdminStartup(users, mock(PasswordEncoder.class), "", "");

        startup.run();

        verify(users, never()).save(any(AdminUser.class));
    }
}
