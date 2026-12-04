package com.quantumtech.backend.dto;

import jakarta.validation.constraints.Size;

public record OrderInternalNoteRequest(
        @Size(max = 2000) String internalNote
) {}
