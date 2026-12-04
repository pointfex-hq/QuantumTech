package com.quantumtech.backend.service;

import com.quantumtech.backend.dto.PaymentMethodInfo;
import com.quantumtech.backend.model.StoreSettings;
import com.quantumtech.backend.repository.SettingsRepository;
import org.junit.jupiter.api.Test;

import java.util.List;
import java.util.Optional;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;

class PaymentMethodCatalogTest {
    private final SettingsRepository settings = mock(SettingsRepository.class);
    private final PaymentMethodCatalog catalog = new PaymentMethodCatalog(settings);

    @Test
    void exposesOnlyEnabledMethodsWithConfiguredWalletNumbers() {
        StoreSettings store = new StoreSettings();
        store.setCashOnDeliveryEnabled(false);
        store.setBkashEnabled(true);
        store.setNagadEnabled(false);
        store.setBKashNumber("01712345678");
        store.setNagadNumber("01912345678");
        when(settings.findById("store")).thenReturn(Optional.of(store));

        List<PaymentMethodInfo> methods = catalog.methods();

        assertEquals(3, methods.size());
        assertFalse(methods.get(0).available());
        assertTrue(methods.get(1).available());
        assertFalse(methods.get(2).available());
    }

    @Test
    void walletRequiresItsReceivingNumber() {
        StoreSettings store = new StoreSettings();
        store.setBkashEnabled(true);
        store.setNagadEnabled(true);
        store.setBKashNumber("01712345678");
        when(settings.findById("store")).thenReturn(Optional.of(store));

        List<PaymentMethodInfo> methods = catalog.methods();

        assertTrue(methods.get(1).available());
        assertFalse(methods.get(2).available());
    }
}
