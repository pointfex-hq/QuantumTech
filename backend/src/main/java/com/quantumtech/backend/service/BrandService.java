package com.quantumtech.backend.service;

import com.quantumtech.backend.exception.ApiException;
import com.quantumtech.backend.model.Brand;
import com.quantumtech.backend.model.Product;
import com.quantumtech.backend.repository.BrandRepository;
import com.quantumtech.backend.repository.ProductRepository;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;

import java.text.Normalizer;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.HashSet;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.UUID;

@Service
public class BrandService {
    private final BrandRepository brands;
    private final ProductRepository products;

    public BrandService(BrandRepository brands, ProductRepository products) {
        this.brands = brands;
        this.products = products;
    }

    public List<Brand> publicBrands() {
        List<Product> allProducts = products.findAll();
        Map<String, Brand> byName = new java.util.LinkedHashMap<>();
        brands.findAll().stream()
                .filter(brand -> brand.getName() != null)
                .forEach(brand -> byName.put(brand.getName().toLowerCase(Locale.ROOT), brand));
        int nextSortOrder = byName.values().stream().mapToInt(Brand::getSortOrder).max().orElse(0) + 1;
        for (Product product : allProducts) {
            if ("Deleted".equals(product.getStatus()) || "Hidden".equals(product.getStatus())
                    || ProductService.isLegacySeedProduct(product)) continue;
            String name = productBrand(product);
            if (name == null) continue;
            byName.computeIfAbsent(name.toLowerCase(Locale.ROOT), key -> {
                Brand discovered = new Brand();
                discovered.setId("public-" + slugify(name));
                discovered.setName(name);
                discovered.setSlug(slugify(name));
                discovered.setVisible(true);
                discovered.setSortOrder(nextSortOrder + byName.size());
                return discovered;
            });
        }
        return byName.values().stream()
                .filter(Brand::isVisible)
                .map(brand -> withProductCount(brand, allProducts, true))
                .filter(brand -> brand.getProductCount() > 0)
                .sorted(Comparator.comparingInt(Brand::getSortOrder)
                        .thenComparing(Brand::getName, String.CASE_INSENSITIVE_ORDER))
                .toList();
    }

    public List<Brand> adminBrands() {
        return listBrands(false);
    }

    public Brand save(Brand incoming) {
        if (incoming.getName() == null || incoming.getName().isBlank()) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "Brand name is required");
        }

        Brand existing = incoming.getId() == null
                ? null
                : brands.findById(incoming.getId())
                        .orElseThrow(() -> new ApiException(HttpStatus.NOT_FOUND, "Brand not found"));
        String oldName = existing == null ? null : existing.getName();
        String name = incoming.getName().trim();

        boolean duplicateName = brands.findAll().stream()
                .anyMatch(brand -> !java.util.Objects.equals(brand.getId(), incoming.getId())
                        && brand.getName() != null
                        && brand.getName().equalsIgnoreCase(name));
        if (duplicateName) {
            throw new ApiException(HttpStatus.CONFLICT, "A brand with this name already exists");
        }

        Brand saved = existing == null ? incoming : merge(existing, incoming);
        saved.setId(existing == null ? UUID.randomUUID().toString() : existing.getId());
        saved.setName(name);
        saved.setSlug(uniqueSlug(name, saved.getId()));
        saved.setProductCount(0);
        if (saved.getSortOrder() <= 0) {
            saved.setSortOrder(brands.findAll().size() + 1);
        }

        if (oldName != null && !oldName.equals(name)) {
            renameProductBrands(oldName, name);
        }

        return withProductCount(brands.save(saved), products.findAll(), false);
    }

    public void delete(String id) {
        Brand brand = brands.findById(id)
                .orElseThrow(() -> new ApiException(HttpStatus.NOT_FOUND, "Brand not found"));
        int productCount = countProducts(brand.getName(), products.findAll(), false);
        if (productCount > 0) {
            throw new ApiException(HttpStatus.CONFLICT,
                    "Cannot delete a brand while products are assigned to it");
        }
        brands.deleteById(id);
    }

    private List<Brand> listBrands(boolean publicOnly) {
        List<Product> allProducts = products.findAll();
        discoverBrands(allProducts);
        return brands.findAll().stream()
                .filter(brand -> !publicOnly || brand.isVisible())
                .sorted(Comparator.comparingInt(Brand::getSortOrder)
                        .thenComparing(Brand::getName, String.CASE_INSENSITIVE_ORDER))
                .map(brand -> withProductCount(brand, allProducts, publicOnly))
                .toList();
    }

    private void discoverBrands(List<Product> allProducts) {
        List<Brand> existing = brands.findAll();
        Set<String> names = new HashSet<>();
        existing.stream()
                .map(Brand::getName)
                .filter(name -> name != null)
                .map(name -> name.toLowerCase(Locale.ROOT))
                .forEach(names::add);

        for (Product product : allProducts) {
            if ("Deleted".equals(product.getStatus()) || ProductService.isLegacySeedProduct(product)) continue;
            String name = productBrand(product);
            if (name == null || !names.add(name.toLowerCase(Locale.ROOT))) continue;

            Brand brand = new Brand();
            brand.setId(UUID.randomUUID().toString());
            brand.setName(name);
            brand.setSlug(uniqueSlug(name, null));
            brand.setVisible(true);
            brand.setSortOrder(existing.size() + 1);
            existing.add(brands.save(brand));
        }
    }

    private Brand merge(Brand existing, Brand incoming) {
        existing.setName(incoming.getName());
        existing.setLogo(incoming.getLogo());
        existing.setVisible(incoming.isVisible());
        if (incoming.getSortOrder() > 0) existing.setSortOrder(incoming.getSortOrder());
        return existing;
    }

    private void renameProductBrands(String oldName, String newName) {
        List<Product> changed = new ArrayList<>();
        for (Product product : products.findAll()) {
            if (product.getSpecifications() == null) continue;
            boolean updated = false;
            for (Map.Entry<String, String> entry : product.getSpecifications().entrySet()) {
                if (isBrandKey(entry.getKey()) && entry.getValue() != null
                        && entry.getValue().trim().equalsIgnoreCase(oldName)) {
                    entry.setValue(newName);
                    updated = true;
                }
            }
            if (updated) changed.add(product);
        }
        if (!changed.isEmpty()) products.saveAll(changed);
    }

    private Brand withProductCount(Brand brand, List<Product> allProducts, boolean publicOnly) {
        brand.setProductCount(countProducts(brand.getName(), allProducts, publicOnly));
        return brand;
    }

    private int countProducts(String brandName, List<Product> allProducts, boolean publicOnly) {
        if (brandName == null) return 0;
        return (int) allProducts.stream()
                .filter(product -> !"Deleted".equals(product.getStatus()))
                .filter(product -> !ProductService.isLegacySeedProduct(product))
                .filter(product -> !publicOnly || !"Hidden".equals(product.getStatus()))
                .filter(product -> brandName.equalsIgnoreCase(productBrand(product)))
                .count();
    }

    private String productBrand(Product product) {
        if (product.getSpecifications() == null) return null;
        return product.getSpecifications().entrySet().stream()
                .filter(entry -> isBrandKey(entry.getKey()))
                .map(Map.Entry::getValue)
                .filter(value -> value != null && !value.isBlank())
                .map(String::trim)
                .findFirst()
                .orElse(null);
    }

    private boolean isBrandKey(String key) {
        return key != null && (key.toLowerCase(Locale.ROOT).contains("brand")
                || key.toLowerCase(Locale.ROOT).contains("manufacturer"));
    }

    private String uniqueSlug(String name, String currentId) {
        String base = slugify(name);
        String baseSlug = base.isBlank() ? "brand" : base;
        String candidate = baseSlug;
        int suffix = 2;
        List<Brand> currentBrands = brands.findAll();
        while (hasSlugConflict(currentBrands, currentId, candidate)) {
            candidate = baseSlug + "-" + suffix++;
        }
        return candidate;
    }

    private boolean hasSlugConflict(List<Brand> currentBrands, String currentId, String candidate) {
        return currentBrands.stream().anyMatch(brand ->
                !java.util.Objects.equals(brand.getId(), currentId)
                        && candidate.equalsIgnoreCase(brand.getSlug()));
    }

    private String slugify(String value) {
        String normalized = Normalizer.normalize(value, Normalizer.Form.NFD)
                .replaceAll("\\p{InCombiningDiacriticalMarks}+", "")
                .toLowerCase(Locale.ROOT);
        return normalized.replaceAll("[^a-z0-9]+", "-").replaceAll("(^-|-$)", "");
    }
}
