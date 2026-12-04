import React from 'react';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { Category, Product } from '../types';
import { useLanguage } from '../context/LanguageContext';
import { Icons } from '../utilities/icons';
import { formatCurrency } from '../utilities/currency';
import { getProductBrand } from '../services/productService';

export interface FilterState {
  categorySlug?: string;
  minPrice?: number;
  maxPrice?: number;
  brands?: string[];
  minimumRating?: 3 | 4;
  inStockOnly: boolean;
  outOfStockOnly?: boolean;
  sortBy: 'popular' | 'newest' | 'price-asc' | 'price-desc' | 'rating';
}

interface FilterPanelProps {
  categories: Category[];
  products: Product[];
  filters: FilterState;
  onChange: (updatedFilters: FilterState) => void;
  onReset: () => void;
  isMobileModal?: boolean;
  onCloseMobile?: () => void;
  className?: string;
}

export const FilterPanel: React.FC<FilterPanelProps> = ({
  categories,
  products,
  filters,
  onChange,
  onReset,
  isMobileModal = false,
  onCloseMobile,
  className = '',
}) => {
  const { language, t } = useLanguage();
  const categoryCounts = products.reduce((counts, product) => {
    counts.set(product.categoryId, (counts.get(product.categoryId) || 0) + 1);
    return counts;
  }, new Map<string, number>());
  const brandCounts = products.reduce((counts, product) => {
    const brand = getProductBrand(product);
    if (brand) {
      const key = brand.toLocaleLowerCase();
      const current = counts.get(key);
      counts.set(key, { name: current?.name || brand, count: (current?.count || 0) + 1 });
    }
    return counts;
  }, new Map<string, { name: string; count: number }>());
  const maximumPrice = products.reduce((maximum, product) => Math.max(maximum, product.price), 5000);
  const inStockCount = products.filter((product) => product.stock > 0).length;
  const outOfStockCount = products.length - inStockCount;

  const handleCategorySelect = (slug?: string) => {
    onChange({ ...filters, categorySlug: slug === filters.categorySlug ? undefined : slug });
  };

  const handleBrandToggle = (brand: string) => {
    const selected = filters.brands || [];
    const isSelected = selected.some((item) => item.toLocaleLowerCase() === brand.toLocaleLowerCase());
    onChange({
      ...filters,
      brands: isSelected
        ? selected.filter((item) => item.toLocaleLowerCase() !== brand.toLocaleLowerCase())
        : [...selected, brand],
    });
  };

  const handlePriceChange = (minPrice?: number, maxPrice?: number) => {
    onChange({ ...filters, minPrice, maxPrice });
  };

  const handleAvailabilityToggle = (inStock: boolean) => {
    onChange({
      ...filters,
      inStockOnly: inStock ? !filters.inStockOnly : filters.inStockOnly,
      outOfStockOnly: inStock ? filters.outOfStockOnly : !filters.outOfStockOnly,
    });
  };

  const handleRatingToggle = (rating: 3 | 4) => {
    onChange({ ...filters, minimumRating: filters.minimumRating === rating ? undefined : rating });
  };

  return (
    <div className={`flex flex-col gap-4 rounded-lg border border-border bg-surface p-3 ${className}`}>
      <div className="flex items-center justify-between border-b border-border pb-3">
        <div className="flex items-center gap-2">
          <FontAwesomeIcon icon={Icons.filter} className="h-3.5 w-3.5 text-quantum" />
          <h2 className="text-sm font-bold text-ink">{t.catalog.filters}</h2>
        </div>
        <div className="flex items-center gap-2">
          <button type="button" onClick={onReset} className="text-xs font-semibold text-quantum hover:underline">
            {language === 'bn' ? 'সব মুছুন' : 'Clear all'}
          </button>
          {isMobileModal && onCloseMobile && (
            <button
              type="button"
              onClick={onCloseMobile}
              className="rounded p-1 text-muted hover:text-ink"
              aria-label={language === 'bn' ? 'ফিল্টার বন্ধ করুন' : 'Close filters'}
            >
              <FontAwesomeIcon icon={Icons.close} className="h-4 w-4" />
            </button>
          )}
        </div>
      </div>

      <section>
        <h3 className="mb-2 text-xs font-bold text-ink">{t.catalog.categories}</h3>
        <div className="flex flex-col gap-1">
          <label className="flex cursor-pointer items-center gap-2 py-1 text-xs text-ink">
            <input
              type="checkbox"
              checked={!filters.categorySlug}
              onChange={() => handleCategorySelect(undefined)}
              className="h-3.5 w-3.5 accent-quantum"
            />
            <span className="min-w-0 flex-1">{t.catalog.allProducts}</span>
            <span className="text-[10px] text-muted">{products.length}</span>
          </label>
          {categories.map((category) => {
            const selected = filters.categorySlug === category.slug || filters.categorySlug === category.id;
            return (
              <label key={category.id} className="flex cursor-pointer items-center gap-2 py-1 text-xs text-ink">
                <input
                  type="checkbox"
                  checked={selected}
                  onChange={() => handleCategorySelect(category.slug)}
                  className="h-3.5 w-3.5 accent-quantum"
                />
                <span className="min-w-0 flex-1 truncate">
                  {language === 'bn' ? category.nameBn : category.nameEn}
                </span>
                <span className="text-[10px] text-muted">{categoryCounts.get(category.id) || 0}</span>
              </label>
            );
          })}
        </div>
      </section>

      <section className="border-t border-border pt-3">
        <h3 className="mb-2 text-xs font-bold text-ink">
          {language === 'bn' ? 'দাম (৳)' : 'Price (৳)'}
        </h3>
        <input
          type="range"
          min="0"
          max={maximumPrice}
          step="50"
          value={Math.min(filters.maxPrice ?? maximumPrice, maximumPrice)}
          onChange={(event) => {
            const max = Number(event.target.value);
            handlePriceChange(filters.minPrice !== undefined && filters.minPrice > max ? max : filters.minPrice, max);
          }}
          className="mb-1 h-2 w-full cursor-pointer accent-quantum"
          aria-label={language === 'bn' ? 'সর্বোচ্চ দাম' : 'Maximum price'}
        />
        <div className="mb-2 flex justify-between text-[10px] text-muted">
          <span>{formatCurrency(filters.minPrice ?? 0, language)}</span>
          <span>{formatCurrency(filters.maxPrice ?? maximumPrice, language)}</span>
        </div>
        <div className="grid grid-cols-2 gap-2">
          <label className="text-[10px] text-muted">
            {language === 'bn' ? 'সর্বনিম্ন' : 'Min'}
            <input
              type="number"
              min="0"
              step="100"
              placeholder="0"
              value={filters.minPrice ?? ''}
              onChange={(event) => {
                const min = event.target.value ? Math.max(0, Number(event.target.value)) : undefined;
                handlePriceChange(
                  min,
                  min !== undefined && filters.maxPrice !== undefined && min > filters.maxPrice
                    ? min
                    : filters.maxPrice
                );
              }}
              className="mt-1 w-full rounded-md border border-border bg-surface px-2 py-1.5 text-xs text-ink focus:border-quantum focus:outline-none focus:ring-1 focus:ring-quantum"
            />
          </label>
          <label className="text-[10px] text-muted">
            {language === 'bn' ? 'সর্বোচ্চ' : 'Max'}
            <input
              type="number"
              min="0"
              step="100"
              placeholder={String(maximumPrice)}
              value={filters.maxPrice ?? ''}
              onChange={(event) => {
                const max = event.target.value ? Math.max(0, Number(event.target.value)) : undefined;
                handlePriceChange(
                  filters.minPrice !== undefined && max !== undefined && max < filters.minPrice
                    ? max
                    : filters.minPrice,
                  max
                );
              }}
              className="mt-1 w-full rounded-md border border-border bg-surface px-2 py-1.5 text-xs text-ink focus:border-quantum focus:outline-none focus:ring-1 focus:ring-quantum"
            />
          </label>
        </div>
      </section>

      <section className="border-t border-border pt-3">
        <h3 className="mb-2 text-xs font-bold text-ink">
          {language === 'bn' ? 'স্টক' : 'Availability'}
        </h3>
        <div className="flex flex-col gap-2">
          {[
            { label: language === 'bn' ? 'স্টকে আছে' : 'In stock', count: inStockCount, checked: filters.inStockOnly, inStock: true },
            { label: language === 'bn' ? 'স্টকে নেই' : 'Out of stock', count: outOfStockCount, checked: !!filters.outOfStockOnly, inStock: false },
          ].map((option) => (
            <label key={option.label} className="flex cursor-pointer items-center gap-2 text-xs text-ink">
              <input
                type="checkbox"
                checked={option.checked}
                onChange={() => handleAvailabilityToggle(option.inStock)}
                className="h-3.5 w-3.5 accent-quantum"
              />
              <span className="min-w-0 flex-1">{option.label}</span>
              <span className="text-[10px] text-muted">{option.count}</span>
            </label>
          ))}
        </div>
      </section>

      {brandCounts.size > 0 && (
        <section className="border-t border-border pt-3">
          <h3 className="mb-2 text-xs font-bold text-ink">{language === 'bn' ? 'ব্র্যান্ড' : 'Brand'}</h3>
          <div className="flex flex-col gap-2">
            {[...brandCounts.values()].map(({ name, count }) => {
              const checked = (filters.brands || []).some(
                (brand) => brand.toLocaleLowerCase() === name.toLocaleLowerCase()
              );
              return (
                <label key={name} className="flex cursor-pointer items-center gap-2 text-xs text-ink">
                  <input
                    type="checkbox"
                    checked={checked}
                    onChange={() => handleBrandToggle(name)}
                    className="h-3.5 w-3.5 accent-quantum"
                  />
                  <span className="min-w-0 flex-1 truncate">{name}</span>
                  <span className="text-[10px] text-muted">{count}</span>
                </label>
              );
            })}
          </div>
        </section>
      )}

      <section className="border-t border-border pt-3">
        <h3 className="mb-2 text-xs font-bold text-ink">
          {language === 'bn' ? 'ক্রেতার রেটিং' : 'Customer rating'}
        </h3>
        <div className="flex flex-col gap-2">
          {([4, 3] as const).map((rating) => {
            const checked = filters.minimumRating === rating;
            const count = products.filter((product) => product.rating >= rating).length;
            return (
              <label key={rating} className="flex cursor-pointer items-center gap-2 text-xs">
                <input
                  type="checkbox"
                  checked={checked}
                  onChange={() => handleRatingToggle(rating)}
                  className="h-3.5 w-3.5 accent-quantum"
                />
                <span className="flex flex-1 items-center gap-1 text-ink">
                  {rating} &amp; Up
                  <span className="flex items-center text-amber-500" aria-hidden="true">
                    <FontAwesomeIcon icon={Icons.star} className="h-3 w-3" />
                  </span>
                </span>
                <span className="text-[10px] text-muted">{count}</span>
              </label>
            );
          })}
        </div>
      </section>

      {isMobileModal && onCloseMobile && (
        <button
          type="button"
          onClick={onCloseMobile}
          className="btn-base w-full bg-quantum text-white hover:bg-quantum-hover button-sm"
        >
          {t.catalog.applyFilters}
        </button>
      )}
    </div>
  );
};
