package com.quantumtech.backend.model;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.Test;

import static org.junit.jupiter.api.Assertions.*;

class FrontendContractTest {
    private final ObjectMapper objectMapper = new ObjectMapper();

    @Test
    void productFlagsUseFrontendV2PropertyNamesAndAcceptLegacyNames() throws Exception {
        Product product = new Product();
        product.setFeatured(true);
        product.setNew(true);
        product.setSku("QT-CHG-001");

        JsonNode json = objectMapper.readTree(objectMapper.writeValueAsString(product));

        assertEquals("QT-CHG-001", json.get("sku").asText());
        assertTrue(json.get("isFeatured").asBoolean());
        assertTrue(json.get("isNew").asBoolean());
        assertNull(json.get("featured"));
        assertNull(json.get("new"));

        Product legacy = objectMapper.readValue(
                "{\"featured\":true,\"new\":true}", Product.class);
        assertTrue(legacy.isFeatured());
        assertTrue(legacy.isNew());
    }

    @Test
    void reviewPrivacyAndVerifiedFlagMatchFrontendContract() throws Exception {
        Review review = new Review();
        review.setCustomerEmail("private@example.com");
        review.setVerifiedPurchase(true);

        JsonNode json = objectMapper.readTree(objectMapper.writeValueAsString(review));

        assertTrue(json.get("isVerifiedPurchase").asBoolean());
        assertNull(json.get("customerEmail"));
    }

    @Test
    void promotionFlagsAndHeroSettingsUseFrontendV2PropertyNames() throws Exception {
        PromotionalPopup popup = new PromotionalPopup();
        popup.setEnabled(true);
        popup.setShowDontShowAgain(true);
        ProductDiscount discount = new ProductDiscount();
        discount.setActive(true);
        Coupon coupon = new Coupon();
        coupon.setActive(true);
        StoreSettings settings = new StoreSettings();
        settings.setHeroTitleLine1("Gear up.");
        settings.setFreeDeliveryEnabled(true);
        settings.setFreeDeliveryMinimum(2000);
        settings.setBkashEnabled(false);
        StorefrontBanner heroSlide = new StorefrontBanner();
        heroSlide.setId("hero-1");
        heroSlide.setImageUrl("https://example.com/hero.jpg");
        heroSlide.setLink("/shop");
        heroSlide.setAltText("Featured products");
        settings.setHeroSlides(java.util.List.of(heroSlide));

        JsonNode popupJson = objectMapper.readTree(objectMapper.writeValueAsString(popup));
        assertTrue(popupJson.get("isEnabled").asBoolean());
        assertTrue(popupJson.get("showDontShowAgain").asBoolean());
        assertTrue(objectMapper.readTree(objectMapper.writeValueAsString(discount))
                .get("isActive").asBoolean());
        assertTrue(objectMapper.readTree(objectMapper.writeValueAsString(coupon))
                .get("isActive").asBoolean());
        JsonNode settingsJson = objectMapper.readTree(objectMapper.writeValueAsString(settings));
        assertEquals("Gear up.", settingsJson.get("heroTitleLine1").asText());
        assertTrue(settingsJson.get("freeDeliveryEnabled").asBoolean());
        assertEquals(2000, settingsJson.get("freeDeliveryMinimum").asInt());
        assertFalse(settingsJson.get("bkashEnabled").asBoolean());
        assertEquals("https://example.com/hero.jpg", settingsJson.get("heroSlides").get(0).get("imageUrl").asText());
        assertEquals("/shop", settingsJson.get("heroSlides").get(0).get("link").asText());
    }
}
