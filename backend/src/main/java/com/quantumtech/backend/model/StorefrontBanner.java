package com.quantumtech.backend.model;

import lombok.Data;

@Data
public class StorefrontBanner {
    private String id;
    private String imageUrl;
    private String link;
    private String altText;
    private boolean enabled = true;
}
