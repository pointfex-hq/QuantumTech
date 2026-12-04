package com.quantumtech.backend.controller;

import com.quantumtech.backend.model.StoreSettings;
import com.quantumtech.backend.exception.ApiException;
import com.quantumtech.backend.repository.SettingsRepository;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.*;

import java.time.DateTimeException;
import java.time.ZoneId;
import java.util.Set;

@RestController
@RequestMapping("/api")
public class SettingsController {
    private static final Set<String> SUPPORTED_LANGUAGES = Set.of("en", "bn");
    private final SettingsRepository settings;

    public SettingsController(SettingsRepository settings) {
        this.settings = settings;
    }

    @GetMapping("/settings")
    public StoreSettings get() {
        return settings.findById("store").orElse(new StoreSettings());
    }

    @PutMapping("/admin/settings")
    public StoreSettings update(@RequestBody StoreSettings incoming) {
        incoming.setId("store");
        if (incoming.getDeliveryChargeInsideDhaka() < 0
                || incoming.getDeliveryChargeOutsideDhaka() < 0
                || incoming.getFreeDeliveryMinimum() < 0
                || incoming.getLowStockThreshold() < 0) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "Settings values cannot be negative");
        }
        if (incoming.isFreeDeliveryEnabled() && incoming.getFreeDeliveryMinimum() == 0) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "Free delivery minimum must be greater than zero");
        }
        if (incoming.getInsideDhakaDeliveryTime() == null || incoming.getInsideDhakaDeliveryTime().isBlank()
                || incoming.getOutsideDhakaDeliveryTime() == null || incoming.getOutsideDhakaDeliveryTime().isBlank()) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "Delivery time is required for both zones");
        }
        if (!"BDT".equals(incoming.getCurrencyCode())) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "Only BDT currency is supported");
        }
        if (incoming.getStorefrontLanguage() == null
                || !SUPPORTED_LANGUAGES.contains(incoming.getStorefrontLanguage())) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "Choose a supported storefront language");
        }
        String prefix = incoming.getOrderNumberPrefix() == null ? "" : incoming.getOrderNumberPrefix().trim();
        if (!prefix.matches("[A-Za-z0-9]{1,6}")) {
            throw new ApiException(HttpStatus.BAD_REQUEST,
                    "Order number prefix must contain 1 to 6 letters or numbers");
        }
        try {
            ZoneId.of(incoming.getTimeZone());
        } catch (DateTimeException | NullPointerException ex) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "Choose a valid store time zone");
        }
        String logoUrl = incoming.getStoreLogoUrl();
        if (logoUrl != null && !logoUrl.isBlank() && !logoUrl.trim().startsWith("https://")) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "Store logo must use a secure image URL");
        }
        incoming.setOrderNumberPrefix(prefix);
        incoming.setTimeZone(incoming.getTimeZone().trim());
        incoming.setCurrencyCode("BDT");
        incoming.setStorefrontLanguage(incoming.getStorefrontLanguage().trim());
        incoming.setStoreLogoUrl(logoUrl == null || logoUrl.isBlank() ? null : logoUrl.trim());
        if (incoming.isBkashEnabled()
                && (incoming.getBKashNumber() == null || incoming.getBKashNumber().isBlank())) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "A bKash account number is required when bKash is enabled");
        }
        if (incoming.isNagadEnabled()
                && (incoming.getNagadNumber() == null || incoming.getNagadNumber().isBlank())) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "A Nagad account number is required when Nagad is enabled");
        }
        boolean availablePaymentMethod = incoming.isCashOnDeliveryEnabled()
                || (incoming.isBkashEnabled()
                        && incoming.getBKashNumber() != null
                        && !incoming.getBKashNumber().isBlank())
                || (incoming.isNagadEnabled()
                        && incoming.getNagadNumber() != null
                        && !incoming.getNagadNumber().isBlank());
        if (!availablePaymentMethod) {
            throw new ApiException(HttpStatus.BAD_REQUEST,
                    "At least one payment method must be enabled and configured");
        }
        return settings.save(incoming);
    }
}
