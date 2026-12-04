package com.quantumtech.backend.controller;

import com.quantumtech.backend.model.Brand;
import com.quantumtech.backend.service.BrandService;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.*;

import java.util.List;

@RestController
@RequestMapping("/api")
public class BrandController {
    private final BrandService brands;

    public BrandController(BrandService brands) {
        this.brands = brands;
    }

    @GetMapping("/brands")
    public List<Brand> publicList() {
        return brands.publicBrands();
    }

    @GetMapping("/admin/brands")
    public List<Brand> adminList() {
        return brands.adminBrands();
    }

    @PostMapping("/admin/brands")
    @ResponseStatus(HttpStatus.CREATED)
    public Brand create(@RequestBody Brand brand) {
        brand.setId(null);
        return brands.save(brand);
    }

    @PutMapping("/admin/brands/{id}")
    public Brand update(@PathVariable String id, @RequestBody Brand brand) {
        brand.setId(id);
        return brands.save(brand);
    }

    @DeleteMapping("/admin/brands/{id}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void delete(@PathVariable String id) {
        brands.delete(id);
    }
}
