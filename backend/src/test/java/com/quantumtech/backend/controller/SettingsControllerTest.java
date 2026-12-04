package com.quantumtech.backend.controller;

import com.quantumtech.backend.exception.ApiException;
import com.quantumtech.backend.model.StoreSettings;
import com.quantumtech.backend.repository.SettingsRepository;
import org.junit.jupiter.api.Test;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;

class SettingsControllerTest {
    private final SettingsRepository settings = mock(SettingsRepository.class);
    private final SettingsController controller = new SettingsController(settings);

    @Test
    void rejectsSettingsWithoutAnAvailablePaymentMethod() {
        StoreSettings incoming = new StoreSettings();
        incoming.setCashOnDeliveryEnabled(false);
        incoming.setBkashEnabled(false);
        incoming.setNagadEnabled(false);

        ApiException error = assertThrows(ApiException.class, () -> controller.update(incoming));

        assertEquals("At least one payment method must be enabled and configured", error.getMessage());
        verifyNoInteractions(settings);
    }

    @Test
    void rejectsEnabledWalletWithoutReceivingNumberWhenCashOnDeliveryIsDisabled() {
        StoreSettings incoming = new StoreSettings();
        incoming.setCashOnDeliveryEnabled(false);
        incoming.setBkashEnabled(true);
        incoming.setNagadEnabled(false);

        ApiException error = assertThrows(ApiException.class, () -> controller.update(incoming));

        assertEquals("A bKash account number is required when bKash is enabled", error.getMessage());
        verifyNoInteractions(settings);
    }

    @Test
    void rejectsEnabledFreeDeliveryWithoutPositiveMinimum() {
        StoreSettings incoming = new StoreSettings();
        incoming.setFreeDeliveryEnabled(true);
        incoming.setFreeDeliveryMinimum(0);
        incoming.setBKashNumber("01712345678");
        incoming.setNagadNumber("01912345678");

        ApiException error = assertThrows(ApiException.class, () -> controller.update(incoming));

        assertEquals("Free delivery minimum must be greater than zero", error.getMessage());
        verifyNoInteractions(settings);
    }
}
