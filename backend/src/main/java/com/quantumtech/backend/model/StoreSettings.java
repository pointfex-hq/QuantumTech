package com.quantumtech.backend.model;

import lombok.Data;
import org.springframework.data.annotation.Id;
import org.springframework.data.mongodb.core.mapping.Document;

import java.util.ArrayList;
import java.util.List;

@Data
@Document("settings")
public class StoreSettings {
    @Id private String id = "store";
    private String storeName = "QuantumTech";
    private String tagline;
    private String taglineBn;
    private String slogan;
    private String phone;
    private String email;
    private String ownerNotificationEmail;
    private String bKashNumber;
    private String nagadNumber;
    private int deliveryChargeInsideDhaka = 70;
    private int deliveryChargeOutsideDhaka = 130;
    private String insideDhakaDeliveryTime = "1-2 days";
    private String outsideDhakaDeliveryTime = "2-4 days";
    private boolean freeDeliveryEnabled;
    private int freeDeliveryMinimum = 2000;
    private boolean cashOnDeliveryEnabled = true;
    private boolean bkashEnabled = true;
    private boolean nagadEnabled = true;
    private int lowStockThreshold = 5;
    private String facebookUrl;
    private String instagramUrl;
    private String whatsappNumber;
    private String messengerUrl;
    private String address;
    private String businessHours;
    private String storeLogoUrl;
    private String currencyCode = "BDT";
    private String timeZone = "Asia/Dhaka";
    private String storefrontLanguage = "en";
    private String orderNumberPrefix = "QT";
    private boolean storeOpen = true;
    private boolean maintenanceMode;
    private boolean guestCheckoutEnabled = true;
    private String heroBadgeText;
    private String heroBadgeTextBn;
    private String heroTitleLine1;
    private String heroTitleLine1Bn;
    private String heroTitleLine2;
    private String heroTitleLine2Bn;
    private String heroSubtitle;
    private String heroSubtitleBn;
    private String heroBannerImage;
    private String heroBannerBadge;
    private String heroBannerBadgeBn;
    private String heroBannerTagline;
    private String heroBannerTaglineBn;
    private String heroPrimaryCtaText;
    private String heroPrimaryCtaTextBn;
    private String heroPrimaryCtaLink;
    private String heroSecondaryCtaText;
    private String heroSecondaryCtaTextBn;
    private String heroSecondaryCtaLink;
    private String heroRatingScore;
    private String heroRatingText;
    private String heroRatingTextBn;
    private List<StorefrontBanner> heroSlides = new ArrayList<>();
    private List<StorefrontBanner> offerBanners = new ArrayList<>();
    private boolean reviewApprovalRequired = true;
    private boolean reviewVerifiedPurchaseRequired;
    private boolean reviewEmailAlerts;
}
