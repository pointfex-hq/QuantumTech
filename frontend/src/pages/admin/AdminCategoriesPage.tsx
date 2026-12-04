import React, { useEffect, useMemo, useState } from 'react';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { ImageUploadInput } from '../../components/ImageUploadInput';
import { Modal } from '../../components/Modal';
import { useToast } from '../../context/ToastContext';
import { Brand, Category } from '../../types';
import { Icons } from '../../utilities/icons';
import { brandService } from '../../services/brandService';
import { categoryService } from '../../services/categoryService';
import { AdminSwitch } from '../../components/AdminSwitch';

type PendingDelete = { kind: 'category'; item: Category } | { kind: 'brand'; item: Brand };

const fieldClass = 'mt-1 h-10 w-full rounded-lg border border-border bg-surface px-3 text-sm text-ink focus:border-quantum focus:outline-none';
const labelClass = 'block text-xs font-semibold text-ink';

function slugify(value: string): string {
  return value.toLowerCase().trim().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '');
}

export const AdminCategoriesPage: React.FC = () => {
  const [categories, setCategories] = useState<Category[]>(() => categoryService.getAdminCategories());
  const [brands, setBrands] = useState<Brand[]>(() => brandService.getAdminBrands());
  const [selectedCategory, setSelectedCategory] = useState<Category | null>(
    () => categoryService.getAdminCategories()[0] || null
  );
  const [categorySearch, setCategorySearch] = useState('');
  const [tagDraft, setTagDraft] = useState('');
  const [savingCategory, setSavingCategory] = useState(false);
  const [brandModalOpen, setBrandModalOpen] = useState(false);
  const [editingBrand, setEditingBrand] = useState<Brand | null>(null);
  const [brandName, setBrandName] = useState('');
  const [brandLogo, setBrandLogo] = useState('');
  const [savingBrand, setSavingBrand] = useState(false);
  const [pendingDelete, setPendingDelete] = useState<PendingDelete | null>(null);
  const [deleting, setDeleting] = useState(false);
  const { showToast } = useToast();

  useEffect(() => {
    const refreshCategories = () => {
      const next = categoryService.getAdminCategories();
      setCategories(next);
      setSelectedCategory((current) => current
        ? (next.some((category) => category.id === current.id) ? current : next[0] || null)
        : next[0] || null);
    };
    const refreshBrands = () => setBrands(brandService.getAdminBrands());
    window.addEventListener('quantum_categories_updated', refreshCategories);
    window.addEventListener('quantum_products_updated', refreshCategories);
    window.addEventListener('quantum_brands_updated', refreshBrands);
    window.addEventListener('quantum_products_updated', refreshBrands);
    return () => {
      window.removeEventListener('quantum_categories_updated', refreshCategories);
      window.removeEventListener('quantum_products_updated', refreshCategories);
      window.removeEventListener('quantum_brands_updated', refreshBrands);
      window.removeEventListener('quantum_products_updated', refreshBrands);
    };
  }, []);

  const filteredCategories = useMemo(() => {
    const query = categorySearch.trim().toLocaleLowerCase();
    return categories.filter((category) => !query
      || [category.nameEn, category.nameBn, category.slug, ...(category.tags || [])]
        .some((value) => value.toLocaleLowerCase().includes(query)));
  }, [categories, categorySearch]);

  const startNewCategory = () => {
    setSelectedCategory({
      id: '',
      nameEn: '',
      nameBn: '',
      slug: '',
      sortOrder: categories.length + 1,
      status: 'Visible',
      iconName: 'category',
      parentId: '',
      description: '',
      image: '',
      tags: [],
    });
    setTagDraft('');
  };

  const addTag = () => {
    const tag = tagDraft.trim();
    if (!tag || !selectedCategory) return;
    if ((selectedCategory.tags || []).some((existing) => existing.toLocaleLowerCase() === tag.toLocaleLowerCase())) {
      setTagDraft('');
      return;
    }
    setSelectedCategory({ ...selectedCategory, tags: [...(selectedCategory.tags || []), tag] });
    setTagDraft('');
  };

  const saveCategory = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!selectedCategory) return;
    if (!selectedCategory.nameEn.trim() || !selectedCategory.nameBn.trim()) {
      showToast('Add both English and Bangla category names.', 'error');
      return;
    }
    setSavingCategory(true);
    try {
      const payload = {
        ...selectedCategory,
        nameEn: selectedCategory.nameEn.trim(),
        nameBn: selectedCategory.nameBn.trim(),
        slug: selectedCategory.slug.trim() || slugify(selectedCategory.nameEn),
        parentId: selectedCategory.parentId || undefined,
        description: selectedCategory.description?.trim() || '',
        tags: selectedCategory.tags || [],
      };
      const saved = selectedCategory.id
        ? await categoryService.updateCategory(selectedCategory.id, payload)
        : await categoryService.createCategory(payload);
      if (!saved) throw new Error('Category could not be saved.');
      setSelectedCategory(saved);
      setCategories(categoryService.getAdminCategories());
      showToast(`"${saved.nameEn}" saved.`, 'success');
    } catch (error) {
      showToast(error instanceof Error ? error.message : 'Could not save this category.', 'error');
    } finally {
      setSavingCategory(false);
    }
  };

  const toggleCategoryVisibility = async (category: Category) => {
    const status = category.status === 'Visible' ? 'Hidden' : 'Visible';
    try {
      const updated = await categoryService.updateCategory(category.id, { status });
      if (!updated) throw new Error('Category was not found.');
      setSelectedCategory((current) => current?.id === updated.id ? { ...current, status } : current);
      showToast(`${updated.nameEn} is now ${status.toLowerCase()}.`, 'success');
    } catch (error) {
      showToast(error instanceof Error ? error.message : 'Could not update category visibility.', 'error');
    }
  };

  const reorderCategory = async (index: number, offset: number) => {
    const target = index + offset;
    if (target < 0 || target >= categories.length) return;
    const reordered = [...categories];
    [reordered[index], reordered[target]] = [reordered[target], reordered[index]];
    try {
      await categoryService.reorderCategories(reordered);
      setCategories(categoryService.getAdminCategories());
    } catch (error) {
      showToast(error instanceof Error ? error.message : 'Could not reorder categories.', 'error');
    }
  };

  const openNewBrand = () => {
    setEditingBrand(null);
    setBrandName('');
    setBrandLogo('');
    setBrandModalOpen(true);
  };

  const openEditBrand = (brand: Brand) => {
    setEditingBrand(brand);
    setBrandName(brand.name);
    setBrandLogo(brand.logo || '');
    setBrandModalOpen(true);
  };

  const saveBrand = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!brandName.trim()) {
      showToast('Enter a brand name.', 'error');
      return;
    }
    setSavingBrand(true);
    try {
      const saved = await brandService.save({
        id: editingBrand?.id || '',
        name: brandName.trim(),
        slug: editingBrand?.slug || slugify(brandName),
        logo: brandLogo.trim(),
        visible: editingBrand?.visible ?? true,
        sortOrder: editingBrand?.sortOrder || brands.length + 1,
        productCount: editingBrand?.productCount || 0,
      });
      setBrands(brandService.getAdminBrands());
      setBrandModalOpen(false);
      showToast(`"${saved.name}" saved.`, 'success');
    } catch (error) {
      showToast(error instanceof Error ? error.message : 'Could not save this brand.', 'error');
    } finally {
      setSavingBrand(false);
    }
  };

  const toggleBrandVisibility = async (brand: Brand) => {
    try {
      await brandService.save({ ...brand, visible: !brand.visible });
      setBrands(brandService.getAdminBrands());
      showToast(`${brand.name} ${brand.visible ? 'hidden from' : 'shown in'} the shop.`, 'success');
    } catch (error) {
      showToast(error instanceof Error ? error.message : 'Could not update brand visibility.', 'error');
    }
  };

  const confirmDelete = async () => {
    if (!pendingDelete) return;
    setDeleting(true);
    try {
      if (pendingDelete.kind === 'category') {
        const result = await categoryService.deleteCategory(pendingDelete.item.id);
        if (!result.success) throw new Error(result.error || 'Could not delete category.');
        const nextCategories = categoryService.getAdminCategories();
        setCategories(nextCategories);
        if (selectedCategory?.id === pendingDelete.item.id) setSelectedCategory(nextCategories[0] || null);
      } else {
        await brandService.delete(pendingDelete.item);
        setBrands(brandService.getAdminBrands());
      }
      const deletedName = pendingDelete.kind === 'category'
        ? pendingDelete.item.nameEn
        : pendingDelete.item.name;
      showToast(`${deletedName} deleted.`, 'success');
      setPendingDelete(null);
    } catch (error) {
      showToast(error instanceof Error ? error.message : 'Could not delete this item.', 'error');
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="flex flex-col gap-4">
      <header className="flex flex-col justify-between gap-3 sm:flex-row sm:items-end">
        <div>
          <p className="caption-4 font-semibold uppercase tracking-wider text-quantum">Store taxonomy</p>
          <h1 className="heading-4 font-bold text-ink">Categories &amp; brands</h1>
          <p className="mt-1 text-sm text-muted">
            Organize product navigation, category tags, and the brands shown in your shop.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button type="button" onClick={openNewBrand} className="btn-base border border-border bg-surface text-ink hover:bg-surface-muted button-sm font-semibold">
            <FontAwesomeIcon icon={Icons.plus} className="h-3 w-3" />
            Add brand
          </button>
          <button type="button" onClick={startNewCategory} className="btn-base bg-quantum text-white hover:bg-quantum-hover button-sm font-semibold">
            <FontAwesomeIcon icon={Icons.plus} className="h-3 w-3" />
            Add category
          </button>
        </div>
      </header>

      <div className="grid items-start gap-4 xl:grid-cols-[minmax(0,1fr)_320px]">
        <div className="flex min-w-0 flex-col gap-4">
          <section className="overflow-hidden rounded-2xl border border-border bg-surface shadow-xs">
            <div className="flex flex-col gap-2 border-b border-border p-3 sm:flex-row sm:items-center sm:justify-between sm:px-4">
              <div>
                <h2 className="font-bold text-ink">Categories</h2>
                <p className="caption-4 text-muted">{categories.length} categories · drag-free ordering with arrows</p>
              </div>
              <label className="relative w-full sm:max-w-56">
                <FontAwesomeIcon icon={Icons.search} className="absolute left-3 top-3 h-3 w-3 text-muted" />
                <input
                  type="search"
                  aria-label="Search categories and tags"
                  value={categorySearch}
                  onChange={(event) => setCategorySearch(event.target.value)}
                  placeholder="Search categories or tags"
                  className="h-9 w-full rounded-lg border border-border bg-surface pl-8 pr-3 text-xs text-ink focus:border-quantum focus:outline-none"
                />
              </label>
            </div>
            <div className="divide-y divide-border">
              {filteredCategories.length === 0 ? (
                <p className="p-8 text-center text-sm text-muted">
                  {categories.length ? 'No categories match this search.' : 'No categories yet. Add one to organize your products.'}
                </p>
              ) : filteredCategories.map((category) => {
                const index = categories.findIndex((entry) => entry.id === category.id);
                const isSelected = selectedCategory?.id === category.id;
                return (
                  <div key={category.id} className={`flex items-start gap-2 px-3 py-3 sm:gap-3 sm:px-4 ${isSelected ? 'bg-quantum-soft/30' : 'hover:bg-surface-alt/60'}`}>
                    <div className="flex shrink-0 items-center gap-1 pt-1">
                      <span className="cursor-grab text-muted" aria-hidden="true">
                        <FontAwesomeIcon icon={Icons.menu} className="h-3 w-3" />
                      </span>
                      <span className="w-4 text-center text-[10px] text-muted">{index + 1}</span>
                      <div className="flex flex-col">
                        <button type="button" aria-label={`Move ${category.nameEn} up`} disabled={index === 0} onClick={() => void reorderCategory(index, -1)} className="text-muted hover:text-quantum disabled:opacity-30">
                          <FontAwesomeIcon icon={Icons.chevronUp} className="h-2.5 w-2.5" />
                        </button>
                        <button type="button" aria-label={`Move ${category.nameEn} down`} disabled={index === categories.length - 1} onClick={() => void reorderCategory(index, 1)} className="text-muted hover:text-quantum disabled:opacity-30">
                          <FontAwesomeIcon icon={Icons.chevronDown} className="h-2.5 w-2.5" />
                        </button>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => setSelectedCategory(category)}
                      className="min-w-0 flex-1 text-left"
                      aria-label={`Edit ${category.nameEn}`}
                    >
                      <span className="block truncate text-xs font-bold text-ink">{category.nameEn}</span>
                      <span className="mt-0.5 block truncate text-[10px] text-muted">{category.productCount || 0} products · {category.slug}</span>
                      <span className="mt-1.5 flex flex-wrap gap-1">
                        {(category.tags || []).slice(0, 4).map((tag) => (
                          <span key={tag} className="rounded-full bg-surface-alt px-2 py-0.5 text-[9px] text-muted">{tag}</span>
                        ))}
                        {(category.tags || []).length > 4 && <span className="text-[9px] text-quantum">+{category.tags!.length - 4}</span>}
                      </span>
                    </button>
                    <div className="mt-1">
                      <AdminSwitch
                        label={`${category.status === 'Visible' ? 'Hide' : 'Show'} ${category.nameEn}`}
                        checked={category.status === 'Visible'}
                        onChange={() => void toggleCategoryVisibility(category)}
                      />
                    </div>
                    <button type="button" onClick={() => setSelectedCategory(category)} aria-label={`Edit category ${category.nameEn}`} className="mt-1 flex h-7 w-7 shrink-0 items-center justify-center rounded-md text-muted hover:bg-surface-alt hover:text-quantum">
                      <FontAwesomeIcon icon={Icons.edit} className="h-3 w-3" />
                    </button>
                    <button type="button" onClick={() => setPendingDelete({ kind: 'category', item: category })} aria-label={`Delete category ${category.nameEn}`} disabled={(category.productCount || 0) > 0 || categories.some((entry) => entry.parentId === category.id)} title={(category.productCount || 0) > 0 ? 'Reassign products before deleting' : categories.some((entry) => entry.parentId === category.id) ? 'Move child categories before deleting' : 'Delete category'} className="mt-1 flex h-7 w-7 shrink-0 items-center justify-center rounded-md text-muted hover:bg-rose-50 hover:text-rose-600 disabled:cursor-not-allowed disabled:opacity-30">
                      <FontAwesomeIcon icon={Icons.trash} className="h-3 w-3" />
                    </button>
                  </div>
                );
              })}
            </div>
          </section>

          <section className="overflow-hidden rounded-2xl border border-border bg-surface shadow-xs">
            <div className="flex items-center justify-between border-b border-border px-4 py-3">
              <div>
                <h2 className="font-bold text-ink">Brands</h2>
                <p className="caption-4 text-muted">{brands.length} brands · shown in your shop when enabled</p>
              </div>
              <button type="button" onClick={openNewBrand} aria-label="Add brand" className="flex h-8 w-8 items-center justify-center rounded-lg border border-border text-quantum hover:bg-quantum-soft">
                <FontAwesomeIcon icon={Icons.plus} className="h-3 w-3" />
              </button>
            </div>
            {brands.length === 0 ? (
              <p className="p-8 text-center text-sm text-muted">Brands found in product specifications will appear here. You can also add a brand.</p>
            ) : (
              <div className="divide-y divide-border">
                {brands.map((brand) => (
                  <div key={brand.id} className="flex items-center gap-3 px-4 py-2.5">
                    <div className="flex h-8 w-8 shrink-0 items-center justify-center overflow-hidden rounded-lg border border-border bg-surface-alt text-quantum">
                      {brand.logo
                        ? <img src={brand.logo} alt="" className="h-full w-full object-contain" />
                        : <span className="text-xs font-bold">{brand.name.slice(0, 1).toLocaleUpperCase()}</span>}
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-xs font-bold text-ink">{brand.name}</p>
                      <p className="caption-5 text-muted">{brand.productCount} products</p>
                    </div>
                    <AdminSwitch
                      label={`${brand.visible ? 'Hide' : 'Show'} ${brand.name} in shop`}
                      checked={brand.visible}
                      onChange={() => void toggleBrandVisibility(brand)}
                    />
                    <button type="button" onClick={() => openEditBrand(brand)} aria-label={`Edit brand ${brand.name}`} className="flex h-7 w-7 items-center justify-center rounded-md text-muted hover:bg-surface-alt hover:text-quantum">
                      <FontAwesomeIcon icon={Icons.edit} className="h-3 w-3" />
                    </button>
                    <button type="button" onClick={() => setPendingDelete({ kind: 'brand', item: brand })} aria-label={`Delete brand ${brand.name}`} disabled={brand.productCount > 0} title={brand.productCount > 0 ? 'Remove this brand from products before deleting' : 'Delete brand'} className="flex h-7 w-7 items-center justify-center rounded-md text-muted hover:bg-rose-50 hover:text-rose-600 disabled:cursor-not-allowed disabled:opacity-30">
                      <FontAwesomeIcon icon={Icons.trash} className="h-3 w-3" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>

        <aside className="rounded-2xl border border-border bg-surface p-4 shadow-xs xl:sticky xl:top-4">
          {selectedCategory ? (
            <form onSubmit={(event) => void saveCategory(event)} className="space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="font-bold text-ink">{selectedCategory.id ? 'Edit category' : 'New category'}</h2>
                {selectedCategory.id && (
                  <button type="button" disabled={(selectedCategory.productCount || 0) > 0 || categories.some((entry) => entry.parentId === selectedCategory.id)} onClick={() => setPendingDelete({ kind: 'category', item: selectedCategory })} className="text-muted hover:text-rose-600 disabled:cursor-not-allowed disabled:opacity-30" aria-label="Delete selected category" title={(selectedCategory.productCount || 0) > 0 ? 'Reassign products before deleting' : categories.some((entry) => entry.parentId === selectedCategory.id) ? 'Move child categories before deleting' : 'Delete category'}>
                    <FontAwesomeIcon icon={Icons.trash} className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>
              <label className={labelClass}>
                Name
                <input required value={selectedCategory.nameEn} onChange={(event) => setSelectedCategory({ ...selectedCategory, nameEn: event.target.value, slug: selectedCategory.id ? selectedCategory.slug : slugify(event.target.value) })} className={fieldClass} placeholder="e.g. Headphones" />
              </label>
              <label className={labelClass}>
                Bangla name
                <input required value={selectedCategory.nameBn} onChange={(event) => setSelectedCategory({ ...selectedCategory, nameBn: event.target.value })} className={fieldClass} placeholder="ক্যাটাগরির নাম" />
              </label>
              <label className={labelClass}>
                URL slug
                <input value={selectedCategory.slug} onChange={(event) => setSelectedCategory({ ...selectedCategory, slug: slugify(event.target.value) })} className={fieldClass} placeholder="category-slug" />
              </label>
              <label className={labelClass}>
                Parent
                <select value={selectedCategory.parentId || ''} onChange={(event) => setSelectedCategory({ ...selectedCategory, parentId: event.target.value })} className={fieldClass}>
                  <option value="">None (top level)</option>
                  {categories.filter((category) => category.id && category.id !== selectedCategory.id).map((category) => (
                    <option key={category.id} value={category.id}>{category.nameEn}</option>
                  ))}
                </select>
              </label>
              <label className={labelClass}>
                Description
                <textarea value={selectedCategory.description || ''} onChange={(event) => setSelectedCategory({ ...selectedCategory, description: event.target.value })} className="mt-1 min-h-20 w-full rounded-lg border border-border bg-surface p-3 text-xs text-ink focus:border-quantum focus:outline-none" placeholder="Short description shown in the category page." />
              </label>
              <div>
                <span className={labelClass}>Category image</span>
                <div className="mt-1">
                  <ImageUploadInput value={selectedCategory.image || ''} onChange={(image) => setSelectedCategory({ ...selectedCategory, image })} label="" aspectRatio="video" maxWidth={1200} maxHeight={800} helperText="Upload or paste an image URL." />
                </div>
              </div>
              <div>
                <label htmlFor="category-tags" className={labelClass}>Tags</label>
                <div className="mt-1 flex gap-2">
                  <input id="category-tags" value={tagDraft} onChange={(event) => setTagDraft(event.target.value)} onKeyDown={(event) => { if (event.key === 'Enter') { event.preventDefault(); addTag(); } }} className="h-9 min-w-0 flex-1 rounded-lg border border-border bg-surface px-3 text-xs text-ink focus:border-quantum focus:outline-none" placeholder="Add tag and press Enter" />
                  <button type="button" onClick={addTag} className="rounded-lg border border-border px-3 text-xs font-semibold text-quantum hover:bg-quantum-soft">Add</button>
                </div>
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {(selectedCategory.tags || []).map((tag) => (
                    <span key={tag} className="inline-flex items-center gap-1 rounded-full bg-surface-alt px-2.5 py-1 text-[10px] text-muted">
                      {tag}
                      <button type="button" aria-label={`Remove tag ${tag}`} onClick={() => setSelectedCategory({ ...selectedCategory, tags: (selectedCategory.tags || []).filter((entry) => entry !== tag) })} className="text-muted hover:text-rose-600">
                        <FontAwesomeIcon icon={Icons.close} className="h-2.5 w-2.5" />
                      </button>
                    </span>
                  ))}
                </div>
              </div>
              <div className="flex items-center justify-between gap-3 border-t border-border pt-3 text-xs">
                <span><strong className="block text-ink">Visible in store menu</strong><span className="text-muted">Hide from storefront navigation.</span></span>
                <AdminSwitch
                  label="Visible in store menu"
                  checked={selectedCategory.status === 'Visible'}
                  onChange={(checked) => setSelectedCategory({ ...selectedCategory, status: checked ? 'Visible' : 'Hidden' })}
                />
              </div>
              <button type="submit" disabled={savingCategory} className="btn-base w-full bg-quantum text-white hover:bg-quantum-hover button-sm font-semibold disabled:opacity-60">
                {savingCategory && <FontAwesomeIcon icon={Icons.spinner} className="h-3 w-3 animate-spin" />}
                {savingCategory ? 'Saving…' : 'Save category'}
              </button>
            </form>
          ) : (
            <div className="py-8 text-center">
              <FontAwesomeIcon icon={Icons.category} className="h-6 w-6 text-muted" />
              <p className="mt-3 text-sm font-semibold text-ink">Choose a category to edit</p>
              <p className="mt-1 text-xs text-muted">Or create a category to start organizing your catalog.</p>
              <button type="button" onClick={startNewCategory} className="btn-base mt-4 bg-quantum text-white button-sm">Add category</button>
            </div>
          )}
        </aside>
      </div>

      <Modal isOpen={brandModalOpen} onClose={() => !savingBrand && setBrandModalOpen(false)} title={editingBrand ? 'Edit brand' : 'Add brand'} maxWidth="md">
        <form onSubmit={(event) => void saveBrand(event)} className="space-y-4">
          <label className={labelClass}>
            Brand name
            <input autoFocus required value={brandName} onChange={(event) => setBrandName(event.target.value)} className={fieldClass} placeholder="e.g. Anker" />
          </label>
          <div>
            <span className={labelClass}>Brand logo</span>
            <div className="mt-1">
              <ImageUploadInput value={brandLogo} onChange={setBrandLogo} label="" aspectRatio="square" maxWidth={500} maxHeight={500} helperText="Upload or paste the brand logo URL." />
            </div>
          </div>
          <div className="flex items-center justify-between border-t border-border pt-3 text-sm">
            <span className="font-semibold text-ink">Show in shop</span>
            <AdminSwitch
              label="Show brand in shop"
              checked={editingBrand?.visible ?? true}
              onChange={(checked) => setEditingBrand((current) => current
                ? { ...current, visible: checked }
                : { id: '', name: brandName, slug: slugify(brandName), visible: checked, sortOrder: brands.length + 1, productCount: 0 })}
            />
          </div>
          <div className="flex justify-end gap-2 border-t border-border pt-3">
            <button type="button" onClick={() => setBrandModalOpen(false)} className="btn-base border border-border bg-surface text-ink button-sm">Cancel</button>
            <button type="submit" disabled={savingBrand} className="btn-base bg-quantum text-white hover:bg-quantum-hover button-sm font-semibold disabled:opacity-60">
              {savingBrand ? 'Saving…' : 'Save brand'}
            </button>
          </div>
        </form>
      </Modal>

      <Modal isOpen={pendingDelete !== null} onClose={() => !deleting && setPendingDelete(null)} title={`Delete ${pendingDelete?.kind || 'item'}?`} maxWidth="sm">
        {pendingDelete && (
          <div className="space-y-4">
            <p className="text-sm text-muted">
              Delete <strong className="text-ink">{pendingDelete.kind === 'category' ? pendingDelete.item.nameEn : pendingDelete.item.name}</strong>? This cannot be undone.
            </p>
            <div className="flex justify-end gap-2">
              <button type="button" disabled={deleting} onClick={() => setPendingDelete(null)} className="btn-base border border-border bg-surface text-ink button-sm">Cancel</button>
              <button type="button" disabled={deleting} onClick={() => void confirmDelete()} className="btn-base bg-rose-600 text-white hover:bg-rose-700 button-sm disabled:opacity-60">
                {deleting ? 'Deleting…' : 'Delete'}
              </button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
};
