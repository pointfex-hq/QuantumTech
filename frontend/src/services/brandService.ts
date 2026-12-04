import { Brand, Product } from '../types';
import { getItem, setItem, STORAGE_KEYS } from '../utilities/storage';
import { productService } from './productService';
import { syncBrand } from './backend';

function extractBrand(product: Product): string | undefined {
  const entry = Object.entries(product.specifications || {}).find(
    ([key, value]) => /brand|manufacturer/i.test(key) && typeof value === 'string' && value.trim()
  );
  return entry?.[1]?.trim() || undefined;
}

function productsForBrand(name: string, products: Product[]): number {
  return products.filter((product) => extractBrand(product)?.toLocaleLowerCase() === name.toLocaleLowerCase()).length;
}

function deriveBrands(): Brand[] {
  const products = productService.getAllProductsAdmin();
  const brands = new Map<string, Brand>();
  products.forEach((product) => {
    const name = extractBrand(product);
    if (!name) return;
    const key = name.toLocaleLowerCase();
    const existing = brands.get(key);
    if (existing) {
      existing.productCount += 1;
    } else {
      brands.set(key, {
        id: `derived-${key}`,
        name,
        slug: name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, ''),
        visible: true,
        sortOrder: brands.size + 1,
        productCount: 1,
      });
    }
  });
  return [...brands.values()];
}

function publishBrands(brands: Brand[]): void {
  setItem(STORAGE_KEYS.BRANDS, brands);
  window.dispatchEvent(new Event('quantum_brands_updated'));
}

export const brandService = {
  getBrands(): Brand[] {
    const stored = getItem<Brand[]>(STORAGE_KEYS.BRANDS, []);
    const products = productService.getProducts();
    if (stored.length === 0) return deriveBrands();
    return stored
      .map((brand) => ({ ...brand, productCount: productsForBrand(brand.name, products) }))
      .sort((a, b) => a.sortOrder - b.sortOrder || a.name.localeCompare(b.name));
  },

  getAdminBrands(): Brand[] {
    const stored = getItem<Brand[]>(STORAGE_KEYS.BRANDS, []);
    const products = productService.getAllProductsAdmin();
    const brands = new Map(stored.map((brand) => [brand.name.toLocaleLowerCase(), brand]));
    deriveBrands().forEach((derived) => {
      const key = derived.name.toLocaleLowerCase();
      const existing = brands.get(key);
      brands.set(key, existing
        ? { ...existing, productCount: productsForBrand(existing.name, products) }
        : derived);
    });
    return [...brands.values()]
      .sort((a, b) => a.sortOrder - b.sortOrder || a.name.localeCompare(b.name));
  },

  async save(brand: Brand): Promise<Brand> {
    const stored = getItem<Brand[]>(STORAGE_KEYS.BRANDS, []);
    const create = brand.id.startsWith('derived-') || !stored.some((entry) => entry.id === brand.id);
    const saved = await syncBrand(brand, false, create);
    const persisted = saved || brand;
    const next = stored.filter((entry) => entry.id !== brand.id
      && entry.name.toLocaleLowerCase() !== brand.name.toLocaleLowerCase());
    next.push(persisted);
    publishBrands(next);
    return persisted;
  },

  async delete(brand: Brand): Promise<void> {
    await syncBrand(brand, true);
    publishBrands(getItem<Brand[]>(STORAGE_KEYS.BRANDS, []).filter((entry) => entry.id !== brand.id));
  },
};
