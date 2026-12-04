package com.quantumtech.backend.repository;

import com.quantumtech.backend.model.Brand;
import org.springframework.data.mongodb.repository.MongoRepository;

public interface BrandRepository extends MongoRepository<Brand, String> {
}
