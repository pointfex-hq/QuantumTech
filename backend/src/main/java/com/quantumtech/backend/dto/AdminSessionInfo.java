package com.quantumtech.backend.dto;

import java.time.Instant;

public record AdminSessionInfo(
        String id,
        String deviceName,
        Instant createdAt,
        boolean current
) {}
