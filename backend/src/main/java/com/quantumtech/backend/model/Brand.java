package com.quantumtech.backend.model;

import lombok.Data;
import org.springframework.data.annotation.Id;
import org.springframework.data.mongodb.core.mapping.Document;

@Data
@Document("brands")
public class Brand {
    @Id private String id;
    private String name;
    private String slug;
    private String logo;
    private boolean visible = true;
    private int sortOrder;
    private int productCount;
}
