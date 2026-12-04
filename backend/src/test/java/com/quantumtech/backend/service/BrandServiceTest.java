package com.quantumtech.backend.service;

import com.quantumtech.backend.exception.ApiException;
import com.quantumtech.backend.model.Brand;
import com.quantumtech.backend.model.Product;
import com.quantumtech.backend.repository.BrandRepository;
import com.quantumtech.backend.repository.ProductRepository;
import org.junit.jupiter.api.Test;

import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.anyList;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.when;

class BrandServiceTest {
    @Test
    void renamingBrandUpdatesProductSpecificationAndProductCount() {
        BrandRepository brands = mock(BrandRepository.class);
        ProductRepository products = mock(ProductRepository.class);
        Brand existing = brand("brand-1", "Anker");
        Product product = product("product-1", "Anker");
        Brand incoming = brand("brand-1", "Anker Innovations");
        incoming.setLogo("/anker.png");

        when(brands.findById("brand-1")).thenReturn(Optional.of(existing));
        when(brands.findAll()).thenReturn(List.of(existing));
        when(brands.save(existing)).thenReturn(existing);
        when(products.findAll()).thenReturn(List.of(product));

        Brand saved = new BrandService(brands, products).save(incoming);

        assertEquals("Anker Innovations", product.getSpecifications().get("Brand"));
        assertEquals("/anker.png", saved.getLogo());
        assertEquals(1, saved.getProductCount());
        verify(products).saveAll(anyList());
    }

    @Test
    void rejectsDeletingBrandThatStillHasProducts() {
        BrandRepository brands = mock(BrandRepository.class);
        ProductRepository products = mock(ProductRepository.class);
        Brand brand = brand("brand-1", "Anker");
        when(brands.findById("brand-1")).thenReturn(Optional.of(brand));
        when(products.findAll()).thenReturn(List.of(product("product-1", "Anker")));

        assertThrows(ApiException.class, () -> new BrandService(brands, products).delete("brand-1"));
    }

    @Test
    void publicBrandsExcludeHiddenBrandsAndDoNotPersistDiscovery() {
        BrandRepository brands = mock(BrandRepository.class);
        ProductRepository products = mock(ProductRepository.class);
        Brand visible = brand("brand-1", "Anker");
        Brand hidden = brand("brand-2", "Boya");
        hidden.setVisible(false);
        Product activeProduct = product("product-1", "Anker");
        Product hiddenProduct = product("product-2", "Boya");
        hiddenProduct.setStatus("Hidden");
        when(brands.findAll()).thenReturn(List.of(visible, hidden));
        when(products.findAll()).thenReturn(List.of(activeProduct, hiddenProduct));

        List<Brand> result = new BrandService(brands, products).publicBrands();

        assertEquals(1, result.size());
        assertEquals("Anker", result.get(0).getName());
        assertEquals(1, result.get(0).getProductCount());
        assertTrue(result.get(0).isVisible());
        verify(brands, never()).save(org.mockito.ArgumentMatchers.any(Brand.class));
    }

    private Brand brand(String id, String name) {
        Brand brand = new Brand();
        brand.setId(id);
        brand.setName(name);
        brand.setSlug(name.toLowerCase());
        brand.setVisible(true);
        brand.setSortOrder(1);
        return brand;
    }

    private Product product(String id, String brandName) {
        Product product = new Product();
        product.setId(id);
        product.setName("Accessory");
        product.setSlug("accessory-" + id);
        product.setStatus("Active");
        Map<String, String> specifications = new HashMap<>();
        specifications.put("Brand", brandName);
        specifications.put("Port", "USB-C");
        product.setSpecifications(specifications);
        return product;
    }
}
