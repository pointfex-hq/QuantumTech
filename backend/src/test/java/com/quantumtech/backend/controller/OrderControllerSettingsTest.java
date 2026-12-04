package com.quantumtech.backend.controller;

import com.quantumtech.backend.exception.ApiException;
import com.quantumtech.backend.model.StoreSettings;
import com.quantumtech.backend.repository.SettingsRepository;
import com.quantumtech.backend.service.AdminCustomerService;
import com.quantumtech.backend.service.CustomerAccountService;
import com.quantumtech.backend.service.OrderService;
import com.quantumtech.backend.service.PaymentService;
import org.junit.jupiter.api.Test;

import java.util.Optional;

import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;

class OrderControllerSettingsTest {
    @Test
    void blocksCheckoutWhenStoreIsClosed() {
        SettingsRepository settings = mock(SettingsRepository.class);
        StoreSettings store = new StoreSettings();
        store.setStoreOpen(false);
        when(settings.findById("store")).thenReturn(Optional.of(store));
        OrderService orders = mock(OrderService.class);
        CustomerAccountService customerAccounts = mock(CustomerAccountService.class);
        OrderController controller = new OrderController(orders, mock(PaymentService.class),
                customerAccounts, mock(AdminCustomerService.class), settings);

        assertThrows(ApiException.class, () -> controller.create(null, null, null));
        verifyNoInteractions(orders, customerAccounts);
    }

    @Test
    void blocksGuestCheckoutWhenDisabled() {
        SettingsRepository settings = mock(SettingsRepository.class);
        StoreSettings store = new StoreSettings();
        store.setGuestCheckoutEnabled(false);
        when(settings.findById("store")).thenReturn(Optional.of(store));
        OrderService orders = mock(OrderService.class);
        CustomerAccountService customerAccounts = mock(CustomerAccountService.class);
        OrderController controller = new OrderController(orders, mock(PaymentService.class),
                customerAccounts, mock(AdminCustomerService.class), settings);

        assertThrows(ApiException.class, () -> controller.create(null, null, null));
        verifyNoInteractions(orders, customerAccounts);
    }
}
