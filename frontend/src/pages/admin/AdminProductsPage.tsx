import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { useToast } from '../../context/ToastContext';
import { useLanguage } from '../../context/LanguageContext';
import { Category, Product } from '../../types';
import { Icons } from '../../utilities/icons';
import { formatCurrency, formatNumber } from '../../utilities/currency';
import { Modal } from '../../components/Modal';
import { getProductBrand, productService } from '../../services/productService';
import { settingsService } from '../../services/settingsService';

type StatusFilter = 'ALL' | 'Active' | 'Hidden';
type CsvProduct = Partial<Product> & Pick<Product, 'name' | 'price' | 'stock' | 'categoryId'>;
type CsvProductRow = { rowNumber: number; product: CsvProduct };
type PaginationItem = number | 'ellipsis';

const PAGE_SIZE = 8;
const MAX_CSV_SIZE = 5 * 1024 * 1024;

function parseCsvRows(content: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = '';
  let inQuotes = false;

  for (let index = 0; index < content.length; index += 1) {
    const character = content[index];

    if (character === '"') {
      if (inQuotes && content[index + 1] === '"') {
        field += '"';
        index += 1;
      } else if (inQuotes) {
        inQuotes = false;
      } else if (field.length === 0) {
        inQuotes = true;
      } else {
        throw new Error('CSV contains a quote in an unquoted field.');
      }
    } else if (character === ',' && !inQuotes) {
      row.push(field);
      field = '';
    } else if ((character === '\n' || character === '\r') && !inQuotes) {
      row.push(field);
      if (row.some((cell) => cell.trim())) rows.push(row);
      row = [];
      field = '';
      if (character === '\r' && content[index + 1] === '\n') index += 1;
    } else {
      field += character;
    }
  }

  if (inQuotes) throw new Error('CSV contains an unclosed quoted field.');
  if (field.length > 0 || row.length > 0) {
    row.push(field);
    if (row.some((cell) => cell.trim())) rows.push(row);
  }

  return rows;
}

function parseProductCsv(content: string, categories: Category[]): CsvProductRow[] {
  const rows = parseCsvRows(content);
  if (rows.length < 2) throw new Error('CSV must include a header row and at least one product.');

  const normalizeHeader = (header: string) => header.trim().toLowerCase().replace(/[\s_-]+/g, '');
  const headers = rows[0].map(normalizeHeader);
  if (headers.some((header) => !header)) throw new Error('CSV contains an empty column name.');
  if (new Set(headers).size !== headers.length) throw new Error('CSV contains duplicate column names.');

  const indexFor = (...names: string[]) => headers.findIndex((header) => names.includes(header));
  const nameIndex = indexFor('name');
  const categoryIndex = indexFor('category', 'categoryid', 'categoryname');
  const priceIndex = indexFor('price');
  const stockIndex = indexFor('stock');
  if ([nameIndex, categoryIndex, priceIndex, stockIndex].some((index) => index < 0)) {
    throw new Error('CSV requires name, category, price, and stock columns.');
  }

  const cell = (cells: string[], ...names: string[]) => {
    const index = indexFor(...names);
    return index < 0 ? '' : (cells[index] || '').trim();
  };

  return rows.slice(1).map((cells, index) => {
    const rowNumber = index + 2;
    if (cells.length > headers.length) {
      throw new Error(`CSV row ${rowNumber} has more values than the header.`);
    }

    const name = cell(cells, 'name');
    const categoryValue = cell(cells, 'category', 'categoryid', 'categoryname');
    const priceValue = cell(cells, 'price');
    const stockValue = cell(cells, 'stock');
    if (!name || !categoryValue || !priceValue || !stockValue) {
      throw new Error(`CSV row ${rowNumber} is missing a required value.`);
    }

    const category = categories.find((item) =>
      item.id.toLowerCase() === categoryValue.toLowerCase()
      || item.nameEn.toLowerCase() === categoryValue.toLowerCase()
    );
    if (!category) throw new Error(`CSV row ${rowNumber} has an unknown category "${categoryValue}".`);

    const price = Number(priceValue);
    const stock = Number(stockValue);
    if (!Number.isFinite(price) || price < 0) {
      throw new Error(`CSV row ${rowNumber} has an invalid price.`);
    }
    if (!Number.isInteger(stock) || stock < 0) {
      throw new Error(`CSV row ${rowNumber} has an invalid stock quantity.`);
    }

    const rawStatus = cell(cells, 'status').toLowerCase();
    if (rawStatus && !['active', 'hidden', 'draft'].includes(rawStatus)) {
      throw new Error(`CSV row ${rowNumber} has an invalid status. Use Active or Draft.`);
    }

    const brand = cell(cells, 'brand');
    const sku = cell(cells, 'sku');
    const image = cell(cells, 'image', 'imageurl');
    const nameBn = cell(cells, 'namebn');
    const description = cell(cells, 'description');
    const descriptionBn = cell(cells, 'descriptionbn');
    const specifications: Record<string, string> = {};
    if (brand) specifications.brand = brand;

    return {
      rowNumber,
      product: {
        name,
        nameBn: nameBn || name,
        sku: sku || undefined,
        categoryId: category.id,
        price,
        stock,
        status: rawStatus === 'hidden' || rawStatus === 'draft' ? 'Hidden' : 'Active',
        images: image ? [image] : [],
        description,
        descriptionBn: descriptionBn || description,
        specifications,
      },
    };
  });
}

function errorMessage(error: unknown, fallback: string): string {
  return error instanceof Error ? error.message : fallback;
}

export const AdminProductsPage: React.FC = () => {
  const { language, t } = useLanguage();
  const [products, setProducts] = useState<Product[]>(() => productService.getAllProductsAdmin());
  const [categories, setCategories] = useState<Category[]>(() => productService.getCategories());
  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('ALL');
  const [brandFilter, setBrandFilter] = useState('ALL');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('ALL');
  const [page, setPage] = useState(1);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [viewProduct, setViewProduct] = useState<Product | null>(null);
  const importInputRef = useRef<HTMLInputElement>(null);
  const { showToast } = useToast();
  const lowStockThreshold = settingsService.getSettings().lowStockThreshold;

  useEffect(() => {
    const refreshCatalog = () => {
      setProducts(productService.getAllProductsAdmin());
      setCategories(productService.getCategories());
    };
    window.addEventListener('quantum_products_updated', refreshCatalog);
    window.addEventListener('quantum_categories_updated', refreshCatalog);
    return () => {
      window.removeEventListener('quantum_products_updated', refreshCatalog);
      window.removeEventListener('quantum_categories_updated', refreshCatalog);
    };
  }, []);

  const brands = useMemo(
    () => [...new Set(products.map(getProductBrand).filter((brand): brand is string => !!brand))]
      .sort((a, b) => a.localeCompare(b)),
    [products]
  );

  const filteredProducts = useMemo(() => {
    const query = search.trim().toLocaleLowerCase();
    return products.filter((product) => {
      if (categoryFilter !== 'ALL' && product.categoryId !== categoryFilter) return false;
      if (brandFilter !== 'ALL' && getProductBrand(product) !== brandFilter) return false;
      if (statusFilter !== 'ALL' && product.status !== statusFilter) return false;
      if (!query) return true;

      const searchableText = [
        product.name,
        product.nameBn,
        product.id,
        product.sku || '',
        product.categoryName,
        getProductBrand(product) || '',
        ...(product.tags || []),
      ].join(' ').toLocaleLowerCase();
      return searchableText.includes(query);
    });
  }, [products, search, categoryFilter, brandFilter, statusFilter]);

  const pageCount = Math.max(1, Math.ceil(filteredProducts.length / PAGE_SIZE));
  const currentPage = Math.min(page, pageCount);
  const pageProducts = filteredProducts.slice((currentPage - 1) * PAGE_SIZE, currentPage * PAGE_SIZE);
  const lowStockCount = products.filter(
    (product) => product.stock > 0 && product.stock <= lowStockThreshold
  ).length;
  const allPageSelected = pageProducts.length > 0
    && pageProducts.every((product) => selectedIds.includes(product.id));
  const paginationItems: PaginationItem[] = pageCount <= 5
    ? Array.from({ length: pageCount }, (_, index) => index + 1)
    : currentPage <= 3
      ? [1, 2, 3, 'ellipsis', pageCount]
      : currentPage >= pageCount - 2
        ? [1, 'ellipsis', pageCount - 2, pageCount - 1, pageCount]
        : [1, 'ellipsis', currentPage, currentPage + 1, 'ellipsis', pageCount];

  useEffect(() => {
    setPage((current) => Math.min(current, pageCount));
  }, [pageCount]);

  const resetSelectionAndPage = () => {
    setPage(1);
    setSelectedIds([]);
  };

  const refreshProducts = () => setProducts(productService.getAllProductsAdmin());

  const handleToggleHide = async (product: Product) => {
    const updatedStatus = product.status === 'Hidden' ? 'Active' : 'Hidden';
    try {
      await productService.saveProduct({ ...product, status: updatedStatus });
      refreshProducts();
      showToast(
        updatedStatus === 'Active'
          ? `"${product.name}" published to customer catalog.`
          : `"${product.name}" is now hidden from storefront.`,
        'info'
      );
    } catch (error) {
      showToast(errorMessage(error, 'Failed to update product.'), 'error');
    }
  };

  const handleDelete = async (product: Product) => {
    if (!window.confirm(`Are you sure you want to delete "${product.name}"? It will be soft-deleted to preserve order history.`)) {
      return;
    }
    try {
      await productService.softDeleteProduct(product.id);
      refreshProducts();
      setSelectedIds((ids) => ids.filter((id) => id !== product.id));
      showToast(`Product "${product.name}" soft-deleted.`, 'success');
    } catch (error) {
      showToast(errorMessage(error, 'Failed to delete product.'), 'error');
    }
  };

  const handleBulkStatus = async (status: 'Active' | 'Hidden') => {
    const selected = products.filter((product) => selectedIds.includes(product.id));
    const results = await Promise.allSettled(
      selected.map((product) => productService.saveProduct({ ...product, status }))
    );
    const succeeded = results.filter((result) => result.status === 'fulfilled').length;
    const failed = results.filter((result) => result.status === 'rejected');
    refreshProducts();
    setSelectedIds([]);
    if (failed.length > 0) {
      const firstError = failed[0].status === 'rejected'
        ? errorMessage(failed[0].reason, 'Unknown error.')
        : '';
      showToast(`${succeeded} updated; ${failed.length} failed. ${firstError}`, 'error');
    } else {
      showToast(`${succeeded} products ${status === 'Active' ? 'published' : 'set to draft'}.`, 'success');
    }
  };

  const handleBulkDelete = async () => {
    const selected = products.filter((product) => selectedIds.includes(product.id));
    if (selected.length === 0) return;
    if (!window.confirm(`Soft-delete ${selected.length} selected product${selected.length === 1 ? '' : 's'}?`)) {
      return;
    }

    const results = await Promise.allSettled(
      selected.map((product) => productService.softDeleteProduct(product.id))
    );
    const succeeded = results.filter((result) => result.status === 'fulfilled').length;
    const failed = results.filter((result) => result.status === 'rejected');
    refreshProducts();
    setSelectedIds([]);
    if (failed.length > 0) {
      const firstError = failed[0].status === 'rejected'
        ? errorMessage(failed[0].reason, 'Unknown error.')
        : '';
      showToast(`${succeeded} deleted; ${failed.length} failed. ${firstError}`, 'error');
    } else {
      showToast(`${succeeded} products soft-deleted.`, 'success');
    }
  };

  const handleImportCsv = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const input = event.currentTarget;
    const file = input.files?.[0];
    if (!file) return;

    try {
      if (file.size > MAX_CSV_SIZE) throw new Error('CSV file must be 5 MB or smaller.');
      const importedRows = parseProductCsv(await file.text(), categories);
      let importedCount = 0;
      const failures: string[] = [];

      for (const { rowNumber, product } of importedRows) {
        try {
          await productService.saveProduct(product);
          importedCount += 1;
        } catch (error) {
          failures.push(`Row ${rowNumber}: ${errorMessage(error, 'Import failed.')}`);
        }
      }

      refreshProducts();
      resetSelectionAndPage();
      if (failures.length > 0) {
        showToast(
          `${importedCount} imported; ${failures.length} failed. ${failures[0]}`,
          'error'
        );
      } else {
        showToast(`${importedCount} products imported.`, 'success');
      }
    } catch (error) {
      showToast(errorMessage(error, 'CSV import failed.'), 'error');
    } finally {
      input.value = '';
    }
  };

  const togglePageSelection = (checked: boolean) => {
    const visibleIds = new Set(pageProducts.map((product) => product.id));
    setSelectedIds((current) => checked
      ? [...new Set([...current, ...visibleIds])]
      : current.filter((id) => !visibleIds.has(id))
    );
  };

  const startItem = filteredProducts.length === 0 ? 0 : (currentPage - 1) * PAGE_SIZE + 1;
  const endItem = Math.min(currentPage * PAGE_SIZE, filteredProducts.length);

  return (
    <div className="flex flex-col gap-5">
      <header className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="heading-4 sm:heading-3 font-bold text-ink">{t.admin.products.title}</h1>
          <p className="caption-2 text-muted mt-1">
            {formatNumber(products.length, language)} products · {formatNumber(lowStockCount, language)} low on stock
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <input
            ref={importInputRef}
            type="file"
            accept=".csv,text/csv"
            className="sr-only"
            aria-label="Import products from CSV"
            aria-describedby="product-csv-format"
            onChange={handleImportCsv}
          />
          <p id="product-csv-format" className="sr-only">
            CSV columns: name, category, price, stock. Optional columns: sku, status, brand, image, nameBn, description, descriptionBn.
          </p>
          <button
            type="button"
            onClick={() => importInputRef.current?.click()}
            title="CSV columns: name, category, price, stock; optional: sku, status, brand, image, nameBn, description"
            className="btn-base bg-surface border border-border text-ink hover:bg-surface-alt button-sm font-semibold"
          >
            <FontAwesomeIcon icon={Icons.upload} className="h-3.5 w-3.5" />
            <span>Import CSV</span>
          </button>
          <Link
            to="/admin/products/new"
            className="btn-base bg-quantum text-white hover:bg-quantum-hover button-sm shadow-sm font-semibold"
          >
            <FontAwesomeIcon icon={Icons.plus} className="h-3.5 w-3.5" />
            <span>{t.admin.products.addProduct}</span>
          </Link>
        </div>
      </header>

      <section
        aria-label="Product filters"
        className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-[minmax(180px,1fr)_repeat(3,minmax(110px,auto))]"
      >
        <div className="relative">
          <input
            type="search"
            value={search}
            onChange={(event) => {
              setSearch(event.target.value);
              resetSelectionAndPage();
            }}
            placeholder="Search by name, SKU, or ID"
            aria-label="Search products by name, SKU, or ID"
            className="h-10 w-full rounded-xl border border-border bg-surface py-2 pl-9 pr-9 text-sm text-ink placeholder:text-muted focus:border-quantum focus:outline-none focus:ring-1 focus:ring-quantum"
          />
          <FontAwesomeIcon
            icon={Icons.search}
            className="absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted"
          />
          {search && (
            <button
              type="button"
              onClick={() => {
                setSearch('');
                resetSelectionAndPage();
              }}
              aria-label="Clear product search"
              className="absolute right-3 top-1/2 -translate-y-1/2 text-muted hover:text-ink"
            >
              <FontAwesomeIcon icon={Icons.close} className="h-3.5 w-3.5" />
            </button>
          )}
        </div>
        <select
          value={categoryFilter}
          onChange={(event) => {
            setCategoryFilter(event.target.value);
            resetSelectionAndPage();
          }}
          aria-label="Filter by category"
          className="h-10 rounded-xl border border-border bg-surface px-3 text-sm text-ink focus:border-quantum focus:outline-none"
        >
          <option value="ALL">All categories</option>
          {categories.map((category) => (
            <option key={category.id} value={category.id}>{category.nameEn}</option>
          ))}
        </select>
        <select
          value={brandFilter}
          onChange={(event) => {
            setBrandFilter(event.target.value);
            resetSelectionAndPage();
          }}
          aria-label="Filter by brand"
          className="h-10 rounded-xl border border-border bg-surface px-3 text-sm text-ink focus:border-quantum focus:outline-none"
        >
          <option value="ALL">All brands</option>
          {brands.map((brand) => <option key={brand} value={brand}>{brand}</option>)}
        </select>
        <select
          value={statusFilter}
          onChange={(event) => {
            setStatusFilter(event.target.value as StatusFilter);
            resetSelectionAndPage();
          }}
          aria-label="Filter by status"
          className="h-10 rounded-xl border border-border bg-surface px-3 text-sm text-ink focus:border-quantum focus:outline-none"
        >
          <option value="ALL">Any status</option>
          <option value="Active">Active</option>
          <option value="Hidden">Draft</option>
        </select>
      </section>

      {selectedIds.length > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-quantum/20 bg-quantum-soft px-4 py-3">
          <span className="text-sm font-semibold text-ink">
            {formatNumber(selectedIds.length, language)} selected
          </span>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => void handleBulkStatus('Active')}
              className="btn-base bg-surface border border-border text-ink hover:bg-surface-alt button-xsm font-semibold"
            >
              Publish
            </button>
            <button
              type="button"
              onClick={() => void handleBulkStatus('Hidden')}
              className="btn-base bg-surface border border-border text-ink hover:bg-surface-alt button-xsm font-semibold"
            >
              Set draft
            </button>
            <button
              type="button"
              onClick={() => void handleBulkDelete()}
              className="btn-base bg-error-soft text-error hover:bg-error hover:text-white button-xsm font-semibold"
            >
              Delete selected
            </button>
            <button
              type="button"
              onClick={() => setSelectedIds([])}
              className="px-2 py-1 text-xs font-semibold text-muted hover:text-ink"
            >
              Clear
            </button>
          </div>
        </div>
      )}

      <section className="overflow-hidden rounded-2xl border border-border bg-surface shadow-xs">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[700px] text-left text-sm">
            <thead className="border-b border-border bg-surface-alt">
              <tr className="caption-4 font-semibold uppercase tracking-wide text-muted">
                <th scope="col" className="w-10 py-3 pl-4 pr-1">
                  <input
                    type="checkbox"
                    checked={allPageSelected}
                    onChange={(event) => togglePageSelection(event.target.checked)}
                    aria-label="Select all products on this page"
                    className="h-4 w-4 rounded border-border accent-quantum"
                  />
                </th>
                <th scope="col" className="py-3 px-3">Product</th>
                <th scope="col" className="py-3 px-3">Category</th>
                <th scope="col" className="py-3 px-3">Price</th>
                <th scope="col" className="py-3 px-3">Stock</th>
                <th scope="col" className="py-3 px-3">Status</th>
                <th scope="col" className="py-3 pl-3 pr-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {pageProducts.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-4 py-14 text-center">
                    <FontAwesomeIcon icon={Icons.package} className="mb-3 h-8 w-8 text-slate-300" />
                    <p className="font-semibold text-ink">No products found</p>
                    <p className="caption-3 mt-1 text-muted">Try another search or adjust the filters.</p>
                  </td>
                </tr>
              ) : pageProducts.map((product) => {
                const isLowStock = product.stock > 0 && product.stock <= lowStockThreshold;
                const isOutOfStock = product.stock === 0;
                return (
                  <tr key={product.id} className="transition-colors hover:bg-surface-alt/70">
                    <td className="py-3 pl-4 pr-1">
                      <input
                        type="checkbox"
                        checked={selectedIds.includes(product.id)}
                        onChange={(event) => {
                          setSelectedIds((current) => event.target.checked
                            ? [...new Set([...current, product.id])]
                            : current.filter((id) => id !== product.id)
                          );
                        }}
                        aria-label={`Select ${product.name}`}
                        className="h-4 w-4 rounded border-border accent-quantum"
                      />
                    </td>
                    <td className="py-2.5 px-3">
                      <div className="flex min-w-0 items-center gap-2.5">
                        <div className="relative flex h-9 w-9 flex-shrink-0 items-center justify-center overflow-hidden rounded-lg border border-border bg-surface-alt text-quantum">
                          <FontAwesomeIcon icon={Icons.package} className="h-4 w-4" />
                          {product.images[0] && (
                            <img
                              src={product.images[0]}
                              alt=""
                              loading="lazy"
                              onError={(event) => {
                                event.currentTarget.style.display = 'none';
                              }}
                              className="absolute inset-0 h-full w-full object-cover"
                            />
                          )}
                        </div>
                        <div className="min-w-0">
                          <span className="block truncate font-semibold leading-snug text-ink">{product.name}</span>
                          <span className="caption-5 block truncate text-muted">
                            {product.sku ? `SKU: ${product.sku}` : `ID: ${product.id}`}
                          </span>
                        </div>
                      </div>
                    </td>
                    <td className="py-2.5 px-3 text-sm text-slate-600">{product.categoryName}</td>
                    <td className="py-2.5 px-3 whitespace-nowrap font-medium text-ink">
                      {formatCurrency(product.price, language)}
                    </td>
                    <td className="py-2.5 px-3 whitespace-nowrap">
                      <span className={`inline-flex rounded-full px-2.5 py-1 caption-5 font-semibold ${
                        isOutOfStock
                          ? 'bg-rose-50 text-rose-700'
                          : isLowStock
                            ? 'bg-amber-50 text-amber-700'
                            : 'bg-emerald-50 text-emerald-700'
                      }`}>
                        {isOutOfStock ? 'Out of stock' : isLowStock ? `${product.stock} left` : `${formatNumber(product.stock, language)} in stock`}
                      </span>
                    </td>
                    <td className="py-2.5 px-3 whitespace-nowrap">
                      <span className={`inline-flex rounded-full px-2.5 py-1 caption-5 font-semibold ${
                        product.status === 'Active'
                          ? 'bg-emerald-50 text-emerald-700'
                          : 'bg-amber-50 text-amber-700'
                      }`}>
                        {product.status === 'Active' ? 'Active' : 'Draft'}
                      </span>
                    </td>
                    <td className="py-2.5 pl-3 pr-4">
                      <div className="flex items-center justify-end gap-1">
                        <button
                          type="button"
                          onClick={() => setViewProduct(product)}
                          aria-label={`View ${product.name}`}
                          title="Quick view"
                          className="flex h-8 w-8 items-center justify-center rounded-lg text-slate-500 hover:bg-surface-alt hover:text-ink"
                        >
                          <FontAwesomeIcon icon={Icons.eye} className="h-3.5 w-3.5" />
                        </button>
                        <Link
                          to={`/admin/products/${product.id}/edit`}
                          aria-label={`Edit ${product.name}`}
                          title="Edit product"
                          className="flex h-8 w-8 items-center justify-center rounded-lg text-slate-500 hover:bg-surface-alt hover:text-ink"
                        >
                          <FontAwesomeIcon icon={Icons.edit} className="h-3.5 w-3.5" />
                        </Link>
                        <details className="group relative">
                          <summary
                            aria-label={`More actions for ${product.name}`}
                            title="More actions"
                            className="flex h-8 w-8 cursor-pointer list-none items-center justify-center rounded-lg text-slate-500 hover:bg-surface-alt hover:text-ink [&::-webkit-details-marker]:hidden"
                          >
                            <FontAwesomeIcon icon={Icons.more} className="h-3.5 w-3.5" />
                          </summary>
                          <div className="absolute right-0 top-full z-20 mt-1 w-40 rounded-xl border border-border bg-surface p-1.5 shadow-lg">
                            <button
                              type="button"
                              onClick={(event) => {
                                event.currentTarget.closest('details')?.removeAttribute('open');
                                void handleToggleHide(product);
                              }}
                              className="block w-full rounded-lg px-3 py-2 text-left text-xs text-ink hover:bg-surface-alt"
                            >
                              {product.status === 'Active' ? 'Set as draft' : 'Publish'}
                            </button>
                            <button
                              type="button"
                              onClick={(event) => {
                                event.currentTarget.closest('details')?.removeAttribute('open');
                                void handleDelete(product);
                              }}
                              className="block w-full rounded-lg px-3 py-2 text-left text-xs text-error hover:bg-error-soft"
                            >
                              Delete product
                            </button>
                          </div>
                        </details>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        <footer className="flex flex-col gap-3 border-t border-border px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
          <p className="caption-3 text-muted">
            Showing {formatNumber(startItem, language)}-{formatNumber(endItem, language)} of {formatNumber(filteredProducts.length, language)}
          </p>
          {filteredProducts.length > 0 && (
            <nav aria-label="Product pages" className="flex items-center justify-end gap-1">
            <button
              type="button"
              onClick={() => setPage((current) => Math.max(1, current - 1))}
              disabled={currentPage === 1}
              aria-label="Previous page"
              className="flex h-8 w-8 items-center justify-center rounded-lg border border-border text-muted hover:bg-surface-alt disabled:cursor-not-allowed disabled:opacity-40"
            >
              <FontAwesomeIcon icon={Icons.chevronLeft} className="h-3 w-3" />
            </button>
            {paginationItems.map((item, index) => item === 'ellipsis' ? (
              <span key={`ellipsis-${index}`} aria-hidden="true" className="px-1 text-muted">...</span>
            ) : (
              <button
                key={item}
                type="button"
                onClick={() => setPage(item)}
                aria-label={`Page ${item}`}
                aria-current={currentPage === item ? 'page' : undefined}
                className={`flex h-8 min-w-8 items-center justify-center rounded-lg border px-2 text-xs font-semibold ${
                  currentPage === item
                    ? 'border-quantum bg-quantum text-white'
                    : 'border-border text-ink hover:bg-surface-alt'
                }`}
              >
                {formatNumber(item, language)}
              </button>
            ))}
            <button
              type="button"
              onClick={() => setPage((current) => Math.min(pageCount, current + 1))}
              disabled={currentPage === pageCount}
              aria-label="Next page"
              className="flex h-8 w-8 items-center justify-center rounded-lg border border-border text-muted hover:bg-surface-alt disabled:cursor-not-allowed disabled:opacity-40"
            >
              <FontAwesomeIcon icon={Icons.chevronRight} className="h-3 w-3" />
            </button>
            </nav>
          )}
        </footer>
      </section>

      {viewProduct && (
        <Modal
          isOpen={!!viewProduct}
          onClose={() => setViewProduct(null)}
          title={viewProduct.name}
          maxWidth="lg"
        >
          <div className="flex flex-col gap-6 text-sm">
            <div className="flex flex-col items-start gap-5 sm:flex-row">
              {viewProduct.images[0] && (
                <img
                  src={viewProduct.images[0]}
                  alt={viewProduct.name}
                  className="h-32 w-32 flex-shrink-0 rounded-2xl border border-border object-cover"
                />
              )}
              <div className="flex-1">
                <span className="caption-3 mb-1 inline-block rounded bg-quantum-soft px-2 py-0.5 font-bold uppercase text-quantum">
                  {viewProduct.categoryName}
                </span>
                <h3 className="heading-6 font-bold text-ink">{viewProduct.name}</h3>
                <p className="caption-3 mb-2 text-muted">{viewProduct.nameBn}</p>
                <p className="caption-4 mb-2 text-muted">Product ID: {viewProduct.id}</p>
                <div className="flex flex-wrap items-center gap-3">
                  <span className="title-2 font-bold text-ink">{formatCurrency(viewProduct.price, language)}</span>
                  <span className="caption-4 rounded-full bg-slate-100 px-2 py-0.5 font-bold text-slate-700">
                    Stock: {formatNumber(viewProduct.stock, language)}
                  </span>
                  <span className={`caption-4 rounded-full px-2 py-0.5 font-bold ${
                    viewProduct.status === 'Active' ? 'bg-success-soft text-success' : 'bg-slate-200 text-slate-700'
                  }`}>
                    {viewProduct.status === 'Active' ? 'Active' : 'Draft'}
                  </span>
                </div>
              </div>
            </div>

            {viewProduct.images.length > 1 && (
              <div>
                <span className="caption-4 mb-2 block font-semibold text-muted">
                  Gallery images ({viewProduct.images.length}):
                </span>
                <div className="flex flex-wrap gap-2">
                  {viewProduct.images.map((image, index) => (
                    <img
                      key={`${image}-${index}`}
                      src={image}
                      alt={`Gallery image ${index + 1}`}
                      className="h-14 w-14 rounded-lg border border-border object-cover"
                    />
                  ))}
                </div>
              </div>
            )}

            {viewProduct.description && (
              <div className="rounded-xl border border-border bg-surface-alt p-3.5">
                <span className="caption-4 mb-1 block font-semibold text-slate-700">Description:</span>
                <p className="caption-3 leading-relaxed text-slate-600">{viewProduct.description}</p>
              </div>
            )}

            {Object.keys(viewProduct.specifications || {}).length > 0 && (
              <div>
                <span className="caption-4 mb-2 block font-semibold text-muted">Specifications:</span>
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  {Object.entries(viewProduct.specifications).map(([key, value]) => (
                    <div key={key} className="flex justify-between gap-3 rounded-lg border border-border bg-surface p-2 text-xs">
                      <span className="font-medium text-muted">{key}:</span>
                      <span className="text-right font-semibold text-ink">{value}</span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {viewProduct.variants && viewProduct.variants.length > 0 && (
              <div>
                <span className="caption-4 mb-2 block font-semibold text-muted">Configured variants:</span>
                <div className="flex flex-wrap gap-2">
                  {viewProduct.variants.map((variant) => (
                    <span key={variant.id} className="caption-3 rounded-lg border border-border bg-surface px-2.5 py-1 font-medium text-ink">
                      {variant.value} · {formatCurrency(variant.price, language)} · Stock: {formatNumber(variant.stock, language)}
                    </span>
                  ))}
                </div>
              </div>
            )}

            <div className="flex items-center justify-between border-t border-border pt-4">
              <Link
                to={`/product/${viewProduct.slug}`}
                target="_blank"
                rel="noopener noreferrer"
                className="btn-base bg-surface border border-border text-ink hover:bg-surface-muted button-sm"
              >
                <FontAwesomeIcon icon={Icons.external} className="h-3 w-3 text-quantum" />
                <span>View on storefront</span>
              </Link>
              <Link
                to={`/admin/products/${viewProduct.id}/edit`}
                className="btn-base bg-quantum text-white hover:bg-quantum-hover button-sm font-semibold"
              >
                Edit product
              </Link>
            </div>
          </div>
        </Modal>
      )}
    </div>
  );
};
