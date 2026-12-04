package com.quantumtech.backend.dto;

import jakarta.validation.constraints.Size;

public record OrderDeliveryRequest(
        @Size(max = 80) String courier,
        @Size(max = 120) String trackingNumber
) {}
