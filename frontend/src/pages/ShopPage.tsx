import React, { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { ProductGrid } from '../components/ProductGrid';
import { FilterPanel, FilterState } from '../components/FilterPanel';
import { Breadcrumb } from '../components/Breadcrumb';
import { Pagination } from '../components/Pagination';
import { getProductBrand, productService } from '../services/productService';
import { useLanguage } from '../context/LanguageContext';
import { Icons } from '../utilities/icons';
import { formatNumber } from '../utilities/currency';
import { Product } from '../types';

const ITEMS_PER_PAGE = 9;

export const ShopPage: React.FC = () => {
  const [searchParams, setSearchParams] = useSearchParams();
  const { language, t } = useLanguage();
  const [mobileFilterOpen, setMobileFilterOpen] = useState(false);
  const [currentPage, setCurrentPage] = useState(1);
  const [useLoadMoreMode, setUseLoadMoreMode] = useState(false);
  const [loadedCount, setLoadedCount] = useState(ITEMS_PER_PAGE);
  const initialCat = searchParams.get('category') || undefined;
  const initialQuery = searchParams.get('q') || '';
  const [filters, setFilters] = useState<FilterState>({
    categorySlug: initialCat,
    inStockOnly: false,
    sortBy: 'popular',
  });
  const categories = productService.getCategories();
  const [allProducts, setAllProducts] = useState<Product[]>(() => productService.getProducts());

  useEffect(() => {
    const handleSync = () => setAllProducts(productService.getProducts());
    window.addEventListener('quantum_products_updated', handleSync);
    return () => window.removeEventListener('quantum_products_updated', handleSync);
  }, []);

  useEffect(() => {
    const categorySlug = searchParams.get('category') || undefined;
    setFilters((current) => (
      current.categorySlug === categorySlug ? current : { ...current, categorySlug }
    ));
    setCurrentPage(1);
    setLoadedCount(ITEMS_PER_PAGE);
  }, [searchParams]);

  const filteredProducts = useMemo(() => {
    let result = initialQuery.trim()
      ? [...productService.searchProducts(initialQuery, language)]
      : [...allProducts];

    if (filters.categorySlug) {
      const category = categories.find(
        (item) => item.slug === filters.categorySlug || item.id === filters.categorySlug
      );
      if (category) result = result.filter((product) => product.categoryId === category.id);
    }

    if (filters.inStockOnly || filters.outOfStockOnly) {
      result = result.filter((product) => (
        (filters.inStockOnly && product.stock > 0) ||
        (filters.outOfStockOnly && product.stock <= 0)
      ));
    }
    const minPrice = filters.minPrice;
    if (minPrice !== undefined) {
      result = result.filter((product) => product.price >= minPrice);
    }
    const maxPrice = filters.maxPrice;
    if (maxPrice !== undefined) {
      result = result.filter((product) => product.price <= maxPrice);
    }
    if (filters.brands?.length) {
      const selectedBrands = new Set(filters.brands.map((brand) => brand.toLocaleLowerCase()));
      result = result.filter((product) => {
        const brand = getProductBrand(product);
        return brand ? selectedBrands.has(brand.toLocaleLowerCase()) : false;
      });
    }
    const minimumRating = filters.minimumRating;
    if (minimumRating !== undefined) {
      result = result.filter((product) => product.rating >= minimumRating);
    }

    switch (filters.sortBy) {
      case 'popular':
        result.sort((a, b) => b.reviewsCount - a.reviewsCount || b.rating - a.rating);
        break;
      case 'price-asc':
        result.sort((a, b) => a.price - b.price);
        break;
      case 'price-desc':
        result.sort((a, b) => b.price - a.price);
        break;
      case 'rating':
        result.sort((a, b) => b.rating - a.rating || b.reviewsCount - a.reviewsCount);
        break;
      case 'newest':
      default:
        result.sort((a, b) => Number(b.isNew) - Number(a.isNew));
        break;
    }

    return result;
  }, [allProducts, categories, filters, initialQuery, language]);

  const handleResetFilters = () => {
    setFilters({
      categorySlug: undefined,
      inStockOnly: false,
      sortBy: 'popular',
    });
    setSearchParams({});
    setCurrentPage(1);
    setLoadedCount(ITEMS_PER_PAGE);
  };

  const handleCategorySelect = (slug?: string) => {
    setFilters((current) => ({ ...current, categorySlug: slug }));
    setCurrentPage(1);
    setLoadedCount(ITEMS_PER_PAGE);
    setSearchParams(slug ? { category: slug } : {});
  };

  const handleFilterChange = (updatedFilters: FilterState) => {
    setFilters(updatedFilters);
    setCurrentPage(1);
    setLoadedCount(ITEMS_PER_PAGE);
  };

  const currentCategory = categories.find(
    (category) => category.slug === filters.categorySlug || category.id === filters.categorySlug
  );
  const currentCategoryName = currentCategory
    ? language === 'bn' ? currentCategory.nameBn : currentCategory.nameEn
    : language === 'bn' ? t.catalog.allProducts : 'Shop all products';
  const totalPages = Math.ceil(filteredProducts.length / ITEMS_PER_PAGE);
  const displayProducts = useMemo(() => {
    if (useLoadMoreMode) return filteredProducts.slice(0, loadedCount);
    const start = (currentPage - 1) * ITEMS_PER_PAGE;
    return filteredProducts.slice(start, start + ITEMS_PER_PAGE);
  }, [currentPage, filteredProducts, loadedCount, useLoadMoreMode]);
  const firstItem = filteredProducts.length
    ? useLoadMoreMode ? 1 : (currentPage - 1) * ITEMS_PER_PAGE + 1
    : 0;
  const lastItem = useLoadMoreMode
    ? displayProducts.length
    : Math.min(currentPage * ITEMS_PER_PAGE, filteredProducts.length);

  const sortOptions: Array<{ value: FilterState['sortBy']; label: string }> = [
    { value: 'popular', label: language === 'bn' ? 'সবচেয়ে জনপ্রিয়' : 'Most popular' },
    { value: 'newest', label: t.catalog.sortNewest },
    { value: 'price-asc', label: t.catalog.sortPriceAsc },
    { value: 'price-desc', label: t.catalog.sortPriceDesc },
    { value: 'rating', label: t.catalog.sortRating },
  ];

  return (
    <div className="min-h-full bg-surface-alt">
      <div className="mx-auto max-w-7xl px-4 py-5 sm:px-6 sm:py-7 lg:px-8">
        <Breadcrumb
          items={[
            ...(currentCategory
              ? [
                  { label: language === 'bn' ? 'শপ' : 'Shop', href: '/shop' },
                  { label: currentCategoryName },
                ]
              : [{ label: language === 'bn' ? 'শপ' : 'Shop' }]),
          ]}
        />

        <header className="mb-5 mt-4">
          <div className="flex items-start justify-between gap-4">
            <div>
              <h1 className="text-2xl font-bold tracking-tight text-ink sm:text-3xl">
                {initialQuery
                  ? language === 'bn' ? 'অনুসন্ধানের ফলাফল' : 'Search results'
                  : currentCategoryName}
              </h1>
              <p className="mt-1 text-sm text-muted">
                {language === 'bn'
                  ? 'প্রতিদিনের ব্যবহারের জন্য মান যাচাইকৃত প্রযুক্তি পণ্য।'
                  : 'Quality-checked tech accessories for everyday use.'}
              </p>
            </div>
            <button
              type="button"
              onClick={() => setMobileFilterOpen(true)}
              className="inline-flex min-h-10 shrink-0 items-center gap-2 rounded-lg border border-border bg-surface px-3 text-sm font-semibold text-ink shadow-sm md:hidden"
            >
              <FontAwesomeIcon icon={Icons.filter} className="h-3.5 w-3.5 text-quantum" />
              {t.catalog.filters}
            </button>
          </div>
        </header>

        <div className="grid grid-cols-1 items-start gap-5 md:grid-cols-12 lg:gap-6">
          <aside className="sticky top-24 hidden min-w-0 md:col-span-4 md:block lg:col-span-3">
            <FilterPanel
              categories={categories}
              products={allProducts}
              filters={filters}
              onChange={handleFilterChange}
              onReset={handleResetFilters}
            />
          </aside>

          <section aria-label={currentCategoryName} className="min-w-0 md:col-span-8 lg:col-span-9">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
              <p className="text-xs text-muted sm:text-sm" aria-live="polite">
                {t.catalog.showing} {formatNumber(firstItem, language)}–{formatNumber(lastItem, language)}{' '}
                {t.catalog.of} {formatNumber(filteredProducts.length, language)} {t.catalog.resultsCount}
                {initialQuery && <span className="ml-1">“{initialQuery}”</span>}
              </p>
              <label className="flex items-center gap-2 text-xs text-muted">
                <span>{t.catalog.sortBy}</span>
                <select
                  value={filters.sortBy}
                  onChange={(event) => {
                    const selected = sortOptions.find((option) => option.value === event.target.value);
                    if (selected) handleFilterChange({ ...filters, sortBy: selected.value });
                  }}
                  className="h-9 min-w-36 rounded-lg border border-border bg-surface px-2.5 text-xs font-medium text-ink focus:border-quantum focus:outline-none focus:ring-1 focus:ring-quantum"
                >
                  {sortOptions.map((option) => (
                    <option key={option.value} value={option.value}>{option.label}</option>
                  ))}
                </select>
              </label>
            </div>

            <ProductGrid
              products={displayProducts}
              onClearFilters={handleResetFilters}
              emptyTitle={allProducts.length === 0
                ? language === 'bn' ? 'এখন কোনো পণ্য নেই' : 'No products available yet'
                : undefined}
              emptyDescription={allProducts.length === 0
                ? language === 'bn'
                  ? 'নতুন পণ্য যোগ হলে এখানে দেখা যাবে।'
                  : 'Products will appear here when available.'
                : undefined}
              className="!grid-cols-2 md:!grid-cols-2 lg:!grid-cols-3 xl:!grid-cols-3"
            />

            {filteredProducts.length > ITEMS_PER_PAGE && (
              <div className="mt-5 flex flex-col items-center gap-2 border-t border-border pt-3">
                {useLoadMoreMode ? (
                  loadedCount < filteredProducts.length && (
                    <button
                      type="button"
                      onClick={() => setLoadedCount((count) => Math.min(count + ITEMS_PER_PAGE, filteredProducts.length))}
                      className="btn-base rounded-lg border border-border bg-surface px-5 text-sm font-semibold text-ink hover:border-quantum hover:text-quantum"
                    >
                      <FontAwesomeIcon icon={Icons.refresh} className="h-3.5 w-3.5" />
                      {t.catalog.loadMore}
                    </button>
                  )
                ) : (
                  <Pagination
                    currentPage={currentPage}
                    totalPages={totalPages}
                    onPageChange={(page) => {
                      setCurrentPage(page);
                      window.scrollTo({ top: 200, behavior: 'smooth' });
                    }}
                    className="py-1"
                  />
                )}
                <div className="flex items-center gap-2 text-xs text-muted">
                  <span>{language === 'bn' ? 'প্রদর্শন:' : 'View:'}</span>
                  <button
                    type="button"
                    onClick={() => setUseLoadMoreMode(false)}
                    className={`hover:underline ${!useLoadMoreMode ? 'font-semibold text-quantum' : ''}`}
                  >
                    {language === 'bn' ? 'পৃষ্ঠা' : 'Pages'}
                  </button>
                  <span aria-hidden="true">/</span>
                  <button
                    type="button"
                    onClick={() => {
                      setUseLoadMoreMode(true);
                      setLoadedCount(ITEMS_PER_PAGE);
                    }}
                    className={`hover:underline ${useLoadMoreMode ? 'font-semibold text-quantum' : ''}`}
                  >
                    {language === 'bn' ? 'আরও দেখুন' : 'Load more'}
                  </button>
                </div>
              </div>
            )}
          </section>
        </div>
      </div>

      {mobileFilterOpen && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-ink/60 p-0 backdrop-blur-sm sm:items-center sm:p-4 md:hidden"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) setMobileFilterOpen(false);
          }}
        >
          <div className="max-h-[85vh] w-full overflow-y-auto rounded-t-2xl bg-surface p-4 shadow-float sm:rounded-2xl">
            <FilterPanel
              categories={categories}
              products={allProducts}
              filters={filters}
              onChange={handleFilterChange}
              onReset={handleResetFilters}
              isMobileModal
              onCloseMobile={() => setMobileFilterOpen(false)}
            />
          </div>
        </div>
      )}
    </div>
  );
};
