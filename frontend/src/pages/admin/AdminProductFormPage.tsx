import React, { useState, useEffect, useRef } from 'react';
import { useParams, useNavigate, Link } from 'react-router-dom';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { productService } from '../../services/productService';
import { categoryService } from '../../services/categoryService';
import { useToast } from '../../context/ToastContext';
import { Product, ProductVariant, Category } from '../../types';
import { Icons } from '../../utilities/icons';
import { compressImageFile, isValidImageFile } from '../../utilities/imageUtils';
import { settingsService } from '../../services/settingsService';
import { AdminSwitch } from '../../components/AdminSwitch';

interface AdminProductFormPageProps {
  isEdit?: boolean;
}

export const AdminProductFormPage: React.FC<AdminProductFormPageProps> = ({ isEdit = false }) => {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { showToast } = useToast();

  const [categories, setCategories] = useState<Category[]>(() => categoryService.getAdminCategories());
  const [loading, setLoading] = useState(isEdit);

  useEffect(() => {
    const handleCategoriesUpdated = () => setCategories(categoryService.getAdminCategories());
    window.addEventListener('quantum_categories_updated', handleCategoriesUpdated);
    return () => window.removeEventListener('quantum_categories_updated', handleCategoriesUpdated);
  }, []);

  // Form Fields
  const [name, setName] = useState('');
  const [nameBn, setNameBn] = useState('');
  const [sku, setSku] = useState('');
  const [categoryId, setCategoryId] = useState('cat-chargers');
  const [brand, setBrand] = useState('');
  const [warranty, setWarranty] = useState('6 Months Replacement Warranty');
  const [shipsWithin, setShipsWithin] = useState('');
  const [price, setPrice] = useState<number | string>(1200);
  const [oldPrice, setOldPrice] = useState<number | string>('');
  const [stock, setStock] = useState<number | string>(15);
  const manualStockBeforeVariantsRef = useRef<number | string | null>(null);
  const [tagsInput, setTagsInput] = useState('Fast Charging, USB-C');
  const [status, setStatus] = useState<'Active' | 'Hidden'>('Active');
  const [isFeatured, setIsFeatured] = useState(false);
  const [isNew, setIsNew] = useState(true);

  // Descriptions
  const [description, setDescription] = useState('');
  const [descriptionBn, setDescriptionBn] = useState('');

  // Images (Up to 6)
  const [images, setImages] = useState<string[]>([
    'https://images.unsplash.com/photo-1583863788434-e58a36330cf0?auto=format&fit=crop&w=800&q=80'
  ]);
  const [newImageUrl, setNewImageUrl] = useState('');
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [isUploadingGallery, setIsUploadingGallery] = useState(false);
  const [isDragging, setIsDragging] = useState(false);
  const [uploadingVariantIdx, setUploadingVariantIdx] = useState<number | null>(null);

  // Specifications (Key-Value)
  const [specList, setSpecList] = useState<Array<{ key: string; value: string }>>([
    { key: 'Output Power', value: '20W Fast Charging' },
    { key: 'Port Type', value: 'USB Type-C Power Delivery' },
  ]);

  // Variants
  const [variants, setVariants] = useState<ProductVariant[]>([]);

  // Automatically derive total stock from variants
  const hasVariants = variants.length > 0;
  const variantTotalStock = variants.reduce(
    (sum, v) => sum + Math.max(0, Math.floor(Number(v.stock) || 0)),
    0
  );

  // Synchronize stock state whenever variants change
  useEffect(() => {
    if (hasVariants) {
      setStock(variantTotalStock);
    }
  }, [hasVariants, variantTotalStock]);

  // Errors state
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  const lowStockThreshold = settingsService.getSettings().lowStockThreshold;

  // Load product data if editing
  useEffect(() => {
    if (isEdit && id) {
      const existing = productService.getProductById(id);
      if (existing) {
        setName(existing.name);
        setNameBn(existing.nameBn);
        setSku(existing.sku || '');
        setCategoryId(existing.categoryId);
        setPrice(existing.price);
        setOldPrice(existing.oldPrice || '');
        const loadedVariants = existing.variants || [];
        setVariants(loadedVariants);
        // If product has variants, calculate total stock automatically; otherwise use stored stock
        if (loadedVariants.length > 0) {
          setStock(productService.calculateTotalStock(loadedVariants));
        } else {
          setStock(existing.stock);
        }
        setTagsInput((existing.tags || []).join(', '));
        setStatus(existing.status === 'Hidden' ? 'Hidden' : 'Active');
        setIsFeatured(!!existing.isFeatured);
        setIsNew(!!existing.isNew);
        setDescription(existing.description || '');
        setDescriptionBn(existing.descriptionBn || '');
        setImages(existing.images && existing.images.length > 0 ? existing.images : [
          'https://images.unsplash.com/photo-1583863788434-e58a36330cf0?auto=format&fit=crop&w=800&q=80'
        ]);

        const specificationEntries = Object.entries(existing.specifications || {});
        const brandEntry = specificationEntries.find(([key]) => /brand|manufacturer/i.test(key));
        const warrantyEntry = specificationEntries.find(([key]) => /^warranty$/i.test(key));
        const shippingEntry = specificationEntries.find(([key]) => /^(ships?\s+within|shipping time|delivery time|dispatch time)$/i.test(key));
        setBrand(brandEntry?.[1] || '');
        setWarranty(warrantyEntry?.[1] || '');
        setShipsWithin(shippingEntry?.[1] || '');
        const specs = specificationEntries
          .filter(([key]) => key !== brandEntry?.[0] && key !== warrantyEntry?.[0] && key !== shippingEntry?.[0])
          .map(([key, value]) => ({
            key,
            value,
          }));
        setSpecList(specs.length > 0 ? specs : [{ key: 'Power Output', value: '20W' }]);
      } else {
        showToast('Product not found or has been deleted.', 'error');
        navigate('/admin/products');
      }
      setLoading(false);
    }
  }, [isEdit, id, navigate, showToast]);

  // Handle Image Add via URL
  const handleAddImage = () => {
    if (!newImageUrl.trim()) return;
    if (images.length >= 6) {
      showToast('Maximum of 6 images allowed per product.', 'error');
      return;
    }
    const cleanUrl = newImageUrl.trim();
    if (!cleanUrl.startsWith('http://') && !cleanUrl.startsWith('https://')) {
      showToast('Image URL must start with http:// or https://', 'error');
      return;
    }
    setImages([...images, cleanUrl]);
    setNewImageUrl('');
  };

  const handlePreview = () => {
    const savedProduct = id ? productService.getProductById(id) : undefined;
    if (!savedProduct || savedProduct.status !== 'Active') {
      showToast('Save and publish this product before previewing it in the storefront.', 'info');
      return;
    }
    window.open(`/product/${savedProduct.slug}`, '_blank', 'noopener,noreferrer');
  };

  const handleDeleteProduct = async () => {
    if (!id || !window.confirm('Delete this product? It will be removed from the catalog.')) return;
    setIsDeleting(true);
    try {
      await productService.softDeleteProduct(id);
      showToast('Product deleted from the catalog.', 'success');
      navigate('/admin/products');
    } catch (error) {
      showToast(error instanceof Error ? error.message : 'Failed to delete product.', 'error');
    } finally {
      setIsDeleting(false);
    }
  };

  // Handle file uploads for product gallery (with canvas compression)
  const handleGalleryFiles = async (files: FileList | File[]) => {
    const fileArray = Array.from(files);
    if (fileArray.length === 0) return;

    const availableSlots = 6 - images.length;
    if (availableSlots <= 0) {
      showToast('Maximum of 6 images allowed per product.', 'error');
      return;
    }

    const toProcess = fileArray.slice(0, availableSlots);
    if (fileArray.length > availableSlots) {
      showToast(`Only ${availableSlots} more image(s) can be added (max 6).`, 'warning');
    }

    setIsUploadingGallery(true);
    let addedCount = 0;
    const newCompressedImages: string[] = [];

    for (const file of toProcess) {
      if (!isValidImageFile(file)) {
        showToast(`"${file.name}" is not a supported image format (use JPG, PNG, WEBP).`, 'error');
        continue;
      }
      try {
        const dataUrl = await compressImageFile(file, 1200, 1200, 0.85);
        newCompressedImages.push(dataUrl);
        addedCount++;
      } catch (err: any) {
        showToast(`Failed to process "${file.name}": ${err.message || 'Error'}`, 'error');
      }
    }

    if (newCompressedImages.length > 0) {
      setImages((prev) => [...prev, ...newCompressedImages]);
      showToast(`${addedCount} image${addedCount > 1 ? 's' : ''} uploaded successfully!`, 'success');
    }
    setIsUploadingGallery(false);
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  };

  // Handle file upload for a specific variant (with canvas compression)
  const handleVariantImageUpload = async (variantIndex: number, file: File) => {
    if (!isValidImageFile(file)) {
      showToast('Please select a valid image file (JPG, PNG, WEBP).', 'error');
      return;
    }

    setUploadingVariantIdx(variantIndex);
    try {
      const dataUrl = await compressImageFile(file, 1000, 1000, 0.85);
      handleUpdateVariant(variantIndex, 'image', dataUrl);

      // Also add to product gallery if gallery has room and does not already contain it
      if (images.length < 6 && !images.includes(dataUrl)) {
        setImages((prev) => [...prev, dataUrl]);
      }
      showToast('Variant image uploaded successfully!', 'success');
    } catch (err: any) {
      showToast(`Failed to upload variant image: ${err.message || 'Error'}`, 'error');
    } finally {
      setUploadingVariantIdx(null);
    }
  };

  const handleRemoveImage = (index: number) => {
    if (images.length === 1) {
      showToast('At least 1 product image is required.', 'error');
      return;
    }
    setImages(images.filter((_, i) => i !== index));
  };

  const handleMakeCoverImage = (index: number) => {
    const selected = images[index];
    const rest = images.filter((_, i) => i !== index);
    setImages([selected, ...rest]);
    showToast('Cover image updated.', 'info');
  };

  // Preset Curated Image selection for easy testing
  const addCuratedPreset = (url: string) => {
    if (images.length >= 6) {
      showToast('Maximum 6 images reached.', 'warning');
      return;
    }
    setImages([...images, url]);
    showToast('Sample image added to gallery.', 'success');
  };

  // Specifications Row Helpers
  const handleAddSpecRow = () => {
    setSpecList([...specList, { key: '', value: '' }]);
  };

  const handleUpdateSpec = (index: number, field: 'key' | 'value', val: string) => {
    const updated = [...specList];
    updated[index][field] = val;
    setSpecList(updated);
  };

  const handleRemoveSpec = (index: number) => {
    setSpecList(specList.filter((_, i) => i !== index));
  };

  // Variants Row Helpers
  const handleAddVariant = () => {
    if (variants.length === 0) manualStockBeforeVariantsRef.current = stock;
    const newVariant: ProductVariant = {
      id: `var-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      productId: id || 'temp',
      attribute: 'colour',
      value: `Variant ${variants.length + 1}`,
      valueBn: `ভেরিয়েন্ট ${variants.length + 1}`,
      price: Number(price) || 1200,
      stock: 2,
      image: images[0] || '',
    };
    const updated = [...variants, newVariant];
    setVariants(updated);
    setStock(updated.reduce((sum, v) => sum + Math.max(0, Math.floor(Number(v.stock) || 0)), 0));
  };

  const handleUpdateVariant = (index: number, field: keyof ProductVariant, val: any) => {
    const updated = [...variants];
    if (field === 'stock') {
      const parsed = typeof val === 'number' ? val : Number(val);
      val = isNaN(parsed) ? 0 : Math.max(0, Math.floor(parsed));
    } else if (field === 'price') {
      const parsed = typeof val === 'number' ? val : Number(val);
      val = isNaN(parsed) ? 0 : Math.max(0, parsed);
    }
    (updated[index] as any)[field] = val;
    setVariants(updated);
    setStock(updated.reduce((sum, v) => sum + Math.max(0, Math.floor(Number(v.stock) || 0)), 0));
  };

  const handleRemoveVariant = (index: number) => {
    const updated = variants.filter((_, i) => i !== index);
    setVariants(updated);
    if (updated.length > 0) {
      setStock(updated.reduce((sum, v) => sum + Math.max(0, Math.floor(Number(v.stock) || 0)), 0));
    } else if (manualStockBeforeVariantsRef.current !== null) {
      setStock(manualStockBeforeVariantsRef.current);
      manualStockBeforeVariantsRef.current = null;
    }
  };

  // Validation & Submit
  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const newErrors: Record<string, string> = {};

    if (!name.trim()) newErrors.name = 'English product name is required';
    if (!nameBn.trim()) newErrors.nameBn = 'Bangla product name is required';

    const numPrice = Number(price);
    if (isNaN(numPrice) || numPrice <= 0) {
      newErrors.price = 'Price must be greater than zero (0 BDT)';
    }

    const calculatedTotalStock = hasVariants
      ? variants.reduce((sum, v) => sum + Math.max(0, Math.floor(Number(v.stock) || 0)), 0)
      : Math.max(0, Math.floor(Number(stock) || 0));

    if (!hasVariants) {
      const numStock = Number(stock);
      if (isNaN(numStock) || numStock < 0) {
        newErrors.stock = 'Stock cannot be negative';
      }
    }

    if (oldPrice) {
      const numOld = Number(oldPrice);
      if (!isNaN(numOld) && numOld > 0 && numOld < numPrice) {
        newErrors.oldPrice = 'Previous price must be equal or higher than the current price';
      }
    }

    if (!description.trim()) newErrors.description = 'English description is required';
    if (!descriptionBn.trim()) newErrors.descriptionBn = 'Bangla description is required';

    if (images.length === 0) {
      newErrors.images = 'At least 1 product image is required';
    } else if (images.length > 6) {
      newErrors.images = 'A maximum of 6 images are supported';
    }

    if (Object.keys(newErrors).length > 0) {
      setErrors(newErrors);
      showToast('Please fix the validation errors before saving.', 'error');
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }

    setIsSubmitting(true);

    // Convert spec array back to Record
    const specRecord: Record<string, string> = {};
    specList.forEach(s => {
      if (s.key.trim() && s.value.trim()) {
        specRecord[s.key.trim()] = s.value.trim();
      }
    });
    if (brand.trim()) specRecord.Brand = brand.trim();
    if (warranty.trim()) specRecord.Warranty = warranty.trim();
    if (shipsWithin.trim()) specRecord['Ships within'] = shipsWithin.trim();

    // Parse tags
    const parsedTags = tagsInput
      .split(',')
      .map(t => t.trim())
      .filter(Boolean);

    const productPayload: Partial<Product> & { name: string; price: number; stock: number; categoryId: string } = {
      ...(isEdit && id ? { id } : {}),
      name: name.trim(),
      nameBn: nameBn.trim(),
      sku: sku.trim() || undefined,
      categoryId,
      price: numPrice,
      oldPrice: oldPrice ? Number(oldPrice) : undefined,
      stock: calculatedTotalStock,
      tags: parsedTags,
      status,
      isFeatured,
      isNew,
      description: description.trim(),
      descriptionBn: descriptionBn.trim(),
      images,
      specifications: specRecord,
      variants: variants.map(v => ({
        ...v,
        stock: Math.max(0, Math.floor(Number(v.stock) || 0)),
        price: Math.max(0, Number(v.price) || 0),
      })),
    };

    try {
      const saved = await productService.saveProduct(productPayload);
      showToast(
        isEdit ? `Product "${saved.name}" updated successfully!` : `New product "${saved.name}" added to catalog!`,
        'success'
      );
      navigate('/admin/products');
    } catch (error) {
      showToast(error instanceof Error ? error.message : 'Failed to save product to the backend.', 'error');
    } finally {
      setIsSubmitting(false);
    }
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center p-16">
        <FontAwesomeIcon icon={Icons.spinner} className="h-8 w-8 text-quantum animate-spin" />
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-border">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <Link to="/admin/products" className="caption-3 text-muted hover:text-quantum flex items-center gap-1">
              <FontAwesomeIcon icon={Icons.chevronLeft} className="h-2.5 w-2.5" />
              <span>Back to Products</span>
            </Link>
          </div>
          <h1 className="heading-5 sm:heading-4 font-bold text-ink">
            {isEdit ? 'Edit Product' : 'Add New Product'}
          </h1>
          <p className="caption-2 text-muted mt-0.5">
            {isEdit
              ? 'Manage product details, pricing, inventory, and storefront visibility.'
              : 'Create a product listing for the QuantumTech catalog.'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 lg:flex-nowrap">
          <Link
            to="/admin/products"
            className="btn-base bg-surface border border-border text-ink hover:bg-surface-muted button-md"
          >
            Discard
          </Link>
          <button
            type="button"
            onClick={handlePreview}
            className="btn-base bg-surface border border-border text-ink hover:bg-surface-muted button-md"
          >
            <FontAwesomeIcon icon={Icons.external} className="h-3.5 w-3.5" />
            <span>Preview</span>
          </button>
          <button
            type="button"
            onClick={handleSubmit}
            disabled={isSubmitting}
            className="btn-base bg-quantum text-white hover:bg-quantum-hover button-md shadow-sm font-semibold"
          >
            {isSubmitting ? (
              <>
                <FontAwesomeIcon icon={Icons.spinner} className="h-4 w-4 animate-spin" />
                <span>Saving...</span>
              </>
            ) : (
              <>
                <FontAwesomeIcon icon={Icons.check} className="h-4 w-4" />
                <span>{isEdit ? 'Save Changes' : 'Save Product'}</span>
              </>
            )}
          </button>
        </div>
      </div>

      <form
        id="product-editor-form"
        onSubmit={handleSubmit}
        noValidate
        className="grid grid-cols-1 xl:grid-cols-[minmax(0,1.8fr)_minmax(280px,1fr)] gap-6 items-start"
      >
        {/* Left Column: Core Fields (8 cols) */}
        <div className="min-w-0 flex flex-col gap-6">
          <div className="bg-surface rounded-2xl border border-border p-6 shadow-xs">
              <h2 className="title-2 font-bold text-ink mb-1 flex items-center gap-2">
              <FontAwesomeIcon icon={Icons.tag} className="h-4 w-4 text-quantum" />
                <span>General</span>
            </h2>
              <p className="caption-4 text-muted mb-4">Product name, SKU, and catalog details.</p>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {/* English Name */}
              <div>
                <label className="caption-3 font-semibold text-ink block mb-1">
                  Product Name (English) <span className="text-error">*</span>
                </label>
                <input
                  type="text"
                  value={name}
                  onChange={(e) => {
                    setName(e.target.value);
                    if (errors.name) setErrors(prev => ({ ...prev, name: '' }));
                  }}
                  placeholder="e.g. Quantum GaN 65W Fast Charger"
                  required
                  className={`w-full rounded-xl border p-2.5 text-sm text-ink focus:outline-none focus:ring-2 ${
                    errors.name ? 'border-error bg-error-soft/20 focus:ring-error-soft' : 'border-border focus:border-quantum focus:ring-quantum-soft'
                  }`}
                />
                {errors.name && <p className="caption-5 text-error mt-1">{errors.name}</p>}
              </div>

              {/* Bangla Name */}
              <div>
                <label className="caption-3 font-semibold text-ink block mb-1">
                  Product Name (Bangla) <span className="text-error">*</span>
                </label>
                <input
                  type="text"
                  value={nameBn}
                  onChange={(e) => {
                    setNameBn(e.target.value);
                    if (errors.nameBn) setErrors(prev => ({ ...prev, nameBn: '' }));
                  }}
                  placeholder="e.g. কোয়ান্টাম গ্যান ৬৫ ওয়াট ফাস্ট চার্জার"
                  required
                  className={`w-full rounded-xl border p-2.5 text-sm text-ink focus:outline-none focus:ring-2 ${
                    errors.nameBn ? 'border-error bg-error-soft/20 focus:ring-error-soft' : 'border-border focus:border-quantum focus:ring-quantum-soft'
                  }`}
                />
                {errors.nameBn && <p className="caption-5 text-error mt-1">{errors.nameBn}</p>}
              </div>

              {/* SKU */}
              <div>
                <label htmlFor="product-sku" className="caption-3 font-semibold text-ink block mb-1">
                  SKU <span className="font-normal text-muted">(optional)</span>
                </label>
                <input
                  id="product-sku"
                  type="text"
                  value={sku}
                  onChange={(e) => setSku(e.target.value)}
                  placeholder="e.g. QT-CHG-001"
                  className="w-full rounded-xl border border-border p-2.5 text-sm text-ink focus:outline-none focus:border-quantum focus:ring-2 focus:ring-quantum-soft"
                />
              </div>
            </div>
          </div>

          {/* Card: Pricing & Inventory */}
          <div className="bg-surface rounded-2xl border border-border p-6 shadow-xs">
            <h2 className="title-2 font-bold text-ink mb-4 flex items-center gap-2">
              <FontAwesomeIcon icon={Icons.money} className="h-4 w-4 text-quantum" />
              <span>Pricing &amp; Inventory</span>
            </h2>

            <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-4">
              {/* Price */}
              <div>
                <label className="caption-3 font-semibold text-ink block mb-1">
                  Current Price (BDT) <span className="text-error">*</span>
                </label>
                <div className="relative">
                  <input
                    type="number"
                    min="1"
                    step="1"
                    value={price}
                    onChange={(e) => {
                      setPrice(e.target.value);
                      if (errors.price) setErrors(prev => ({ ...prev, price: '' }));
                    }}
                    placeholder="1200"
                    required
                    className={`w-full rounded-xl border p-2.5 text-sm text-ink focus:outline-none focus:ring-2 ${
                      errors.price ? 'border-error bg-error-soft/20 focus:ring-error-soft' : 'border-border focus:border-quantum focus:ring-quantum-soft'
                    }`}
                  />
                  <span className="absolute right-3 top-2.5 text-xs text-muted font-bold">৳</span>
                </div>
                {errors.price && <p className="caption-5 text-error mt-1">{errors.price}</p>}
              </div>

              {/* Old Price */}
              <div>
                <label className="caption-3 font-semibold text-ink block mb-1">
                  Old Price (BDT, Optional)
                </label>
                <div className="relative">
                  <input
                    type="number"
                    min="0"
                    step="1"
                    value={oldPrice}
                    onChange={(e) => {
                      setOldPrice(e.target.value);
                      if (errors.oldPrice) setErrors(prev => ({ ...prev, oldPrice: '' }));
                    }}
                    placeholder="e.g. 1500"
                    className={`w-full rounded-xl border p-2.5 text-sm text-ink focus:outline-none focus:ring-2 ${
                      errors.oldPrice ? 'border-error bg-error-soft/20 focus:ring-error-soft' : 'border-border focus:border-quantum focus:ring-quantum-soft'
                    }`}
                  />
                  <span className="absolute right-3 top-2.5 text-xs text-muted font-bold">৳</span>
                </div>
                {errors.oldPrice && <p className="caption-5 text-error mt-1">{errors.oldPrice}</p>}
              </div>

              {/* Stock */}
              <div>
                <div className="flex items-center justify-between mb-1 gap-2 flex-wrap">
                  <label htmlFor="main-product-stock" className="caption-3 font-semibold text-ink block">
                    Total Stock Quantity <span className="text-error">*</span>
                  </label>
                  {hasVariants && (
                    <span
                      data-testid="variants-stock-badge"
                      className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-quantum-soft text-quantum border border-quantum/20"
                    >
                      <FontAwesomeIcon icon={Icons.refresh} className="h-3 w-3 text-quantum" />
                      <span>Total Stock (Automatically calculated from variants)</span>
                    </span>
                  )}
                </div>

                <div className="relative">
                  <input
                    id="main-product-stock"
                    data-testid="main-product-stock-input"
                    type="number"
                    min="0"
                    step="1"
                    value={hasVariants ? variantTotalStock : stock}
                    disabled={hasVariants}
                    readOnly={hasVariants}
                    onChange={(e) => {
                      if (!hasVariants) {
                        setStock(e.target.value);
                        if (errors.stock) setErrors(prev => ({ ...prev, stock: '' }));
                      }
                    }}
                    placeholder="10"
                    required
                    className={`w-full rounded-xl border p-2.5 text-sm text-ink transition-all ${
                      hasVariants
                        ? 'bg-slate-100/80 text-slate-800 cursor-not-allowed border-slate-300 font-bold select-none pr-10'
                        : errors.stock
                        ? 'border-error bg-error-soft/20 focus:ring-error-soft focus:outline-none focus:ring-2'
                        : 'border-border focus:border-quantum focus:ring-quantum-soft focus:outline-none focus:ring-2 bg-surface'
                    }`}
                  />
                  {hasVariants && (
                    <div className="absolute right-3.5 top-1/2 -translate-y-1/2 flex items-center text-slate-400 pointer-events-none select-none" title="Auto-calculated from variants">
                      <FontAwesomeIcon icon={Icons.lock} className="h-3.5 w-3.5" />
                    </div>
                  )}
                </div>

                {/* Status Helpers & Stock Alerts */}
                {hasVariants ? (
                  <div className="mt-1.5">
                    {variantTotalStock === 0 ? (
                      <span className="caption-5 text-error font-semibold flex items-center gap-1.5">
                        <FontAwesomeIcon icon={Icons.error} className="h-3 w-3 flex-shrink-0" />
                        <span>All variants are at 0 stock. Product is Out of Stock.</span>
                      </span>
                    ) : variantTotalStock <= lowStockThreshold ? (
                      <span className="caption-5 text-amber-700 font-semibold flex items-center gap-1.5">
                        <FontAwesomeIcon icon={Icons.warning} className="h-3 w-3 flex-shrink-0" />
                        <span>Low stock: {variantTotalStock} remaining (alert at {lowStockThreshold} or fewer).</span>
                      </span>
                    ) : null}
                  </div>
                ) : (
                  <div className="mt-1.5">
                    {errors.stock && <p className="caption-5 text-error">{errors.stock}</p>}
                    {Number(stock) <= lowStockThreshold && Number(stock) > 0 && (
                      <span className="caption-5 text-amber-600 block mt-1 font-semibold flex items-center gap-1.5">
                        <FontAwesomeIcon icon={Icons.warning} className="h-3 w-3 flex-shrink-0" />
                        <span>Low stock alert at {lowStockThreshold} units or fewer.</span>
                      </span>
                    )}
                    {Number(stock) === 0 && (
                      <span className="caption-5 text-error block mt-1 font-semibold flex items-center gap-1.5">
                        <FontAwesomeIcon icon={Icons.error} className="h-3 w-3 flex-shrink-0" />
                        <span>Note: Product will show as Out of Stock.</span>
                      </span>
                    )}
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* Card 3: Descriptions */}
          <div className="bg-surface rounded-2xl border border-border p-6 shadow-xs flex flex-col gap-4">
            <h2 className="title-2 font-bold text-ink flex items-center gap-2">
              <FontAwesomeIcon icon={Icons.comment} className="h-4 w-4 text-quantum" />
              <span>Product Descriptions</span>
            </h2>

            <div>
              <label className="caption-3 font-semibold text-ink block mb-1">
                English Description <span className="text-error">*</span>
              </label>
              <textarea
                rows={4}
                value={description}
                onChange={(e) => {
                  setDescription(e.target.value);
                  if (errors.description) setErrors(prev => ({ ...prev, description: '' }));
                }}
                placeholder="Detailed technical features, build quality, and verified output specifications..."
                className={`w-full rounded-xl border p-3 text-sm text-ink focus:outline-none focus:ring-2 ${
                  errors.description ? 'border-error bg-error-soft/20 focus:ring-error-soft' : 'border-border focus:border-quantum focus:ring-quantum-soft'
                }`}
              />
              {errors.description && <p className="caption-5 text-error mt-1">{errors.description}</p>}
            </div>

            <div>
              <label className="caption-3 font-semibold text-ink block mb-1">
                Bangla Description <span className="text-error">*</span>
              </label>
              <textarea
                rows={4}
                value={descriptionBn}
                onChange={(e) => {
                  setDescriptionBn(e.target.value);
                  if (errors.descriptionBn) setErrors(prev => ({ ...prev, descriptionBn: '' }));
                }}
                placeholder="পণ্যের বিস্তারিত বিবরণ, সুবিধা এবং ওয়ারেন্টি সংক্রান্ত তথ্য বাংলায় লিখুন..."
                className={`w-full rounded-xl border p-3 text-sm text-ink focus:outline-none focus:ring-2 ${
                  errors.descriptionBn ? 'border-error bg-error-soft/20 focus:ring-error-soft' : 'border-border focus:border-quantum focus:ring-quantum-soft'
                }`}
              />
              {errors.descriptionBn && <p className="caption-5 text-error mt-1">{errors.descriptionBn}</p>}
            </div>
          </div>

          {/* Card 4: Technical Specifications */}
          <div className="bg-surface rounded-2xl border border-border p-6 shadow-xs">
            <div className="flex items-center justify-between mb-4">
              <div>
                <h2 className="title-2 font-bold text-ink flex items-center gap-2">
                  <FontAwesomeIcon icon={Icons.sliders} className="h-4 w-4 text-quantum" />
                  <span>Technical Specifications</span>
                </h2>
                <p className="caption-4 text-muted">Key-value hardware parameters shown on product details</p>
              </div>
              <button
                type="button"
                onClick={handleAddSpecRow}
                className="btn-base bg-surface border border-border text-ink hover:bg-surface-muted button-xsm font-semibold"
              >
                <FontAwesomeIcon icon={Icons.plus} className="h-3 w-3" />
                <span>Add Spec</span>
              </button>
            </div>

            <div className="flex flex-col gap-2">
              {specList.map((spec, idx) => (
                <div key={idx} className="flex items-center gap-2">
                  <input
                    type="text"
                    value={spec.key}
                    onChange={(e) => handleUpdateSpec(idx, 'key', e.target.value)}
                    placeholder="e.g. Power Output"
                    className="w-1/3 rounded-xl border border-border p-2 text-xs text-ink focus:outline-none focus:border-quantum"
                  />
                  <input
                    type="text"
                    value={spec.value}
                    onChange={(e) => handleUpdateSpec(idx, 'value', e.target.value)}
                    placeholder="e.g. 65W Max Fast Charge"
                    className="flex-1 rounded-xl border border-border p-2 text-xs text-ink focus:outline-none focus:border-quantum"
                  />
                  <button
                    type="button"
                    onClick={() => handleRemoveSpec(idx)}
                    className="p-2 text-muted hover:text-error transition-colors"
                    title="Remove specification"
                  >
                    <FontAwesomeIcon icon={Icons.close} className="h-3.5 w-3.5" />
                  </button>
                </div>
              ))}
            </div>
          </div>

          {/* Card 5: Variants (Color, Model, Size) */}
          <div className="bg-surface rounded-2xl border border-border p-6 shadow-xs">
            <div className="flex items-center justify-between mb-4">
              <div>
                <h2 className="title-2 font-bold text-ink flex items-center gap-2">
                  <FontAwesomeIcon icon={Icons.category} className="h-4 w-4 text-quantum" />
                  <span>Product Variants (Color / Model / Size)</span>
                </h2>
                <p className="caption-4 text-muted">Variants update price, stock, and imagery dynamically</p>
              </div>
              <button
                type="button"
                onClick={handleAddVariant}
                data-testid="add-variant-btn"
                className="btn-base bg-surface border border-border text-ink hover:bg-surface-muted button-xsm font-semibold"
              >
                <FontAwesomeIcon icon={Icons.plus} className="h-3 w-3" />
                <span>Add Variant</span>
              </button>
            </div>

            {variants.length === 0 ? (
              <p className="caption-3 text-muted italic bg-surface-alt p-4 rounded-xl text-center">
                No variants configured. Product will be sold as a single standard unit.
              </p>
            ) : (
              <div className="flex flex-col gap-3">
                {variants.map((v, idx) => (
                  <div
                    key={v.id || idx}
                    data-testid={`variant-row-${idx}`}
                    className={`p-3.5 rounded-xl border flex flex-wrap items-center gap-3 transition-colors ${
                      v.stock === 0 ? 'bg-error-soft/10 border-error/30' : 'bg-surface-alt border-border'
                    }`}
                  >
                    <select
                      value={v.attribute}
                      data-testid={`variant-attribute-select-${idx}`}
                      onChange={(e) => handleUpdateVariant(idx, 'attribute', e.target.value)}
                      className="rounded-lg border border-border p-1.5 text-xs text-ink bg-surface"
                    >
                      <option value="colour">Color</option>
                      <option value="model">Model</option>
                      <option value="size">Size</option>
                    </select>

                    <input
                      type="text"
                      data-testid={`variant-name-input-${idx}`}
                      value={v.value}
                      onChange={(e) => handleUpdateVariant(idx, 'value', e.target.value)}
                      placeholder="Variant (e.g. Midnight Black)"
                      className="rounded-lg border border-border p-1.5 text-xs text-ink flex-1 min-w-[120px] bg-surface"
                    />

                    <input
                      type="text"
                      data-testid={`variant-namebn-input-${idx}`}
                      value={v.valueBn || ''}
                      onChange={(e) => handleUpdateVariant(idx, 'valueBn', e.target.value)}
                      placeholder="বাংলা নাম"
                      className="rounded-lg border border-border p-1.5 text-xs text-ink w-24 bg-surface"
                    />

                    <div className="flex items-center gap-1">
                      <span className="caption-5 text-muted font-medium">Price:</span>
                      <input
                        type="number"
                        min="0"
                        data-testid={`variant-price-input-${idx}`}
                        value={v.price}
                        onChange={(e) => handleUpdateVariant(idx, 'price', Number(e.target.value))}
                        className="rounded-lg border border-border p-1.5 text-xs text-ink w-20 font-bold bg-surface"
                      />
                    </div>

                    <div className="flex items-center gap-1.5">
                      <span className="caption-5 text-muted font-medium">Stock:</span>
                      <input
                        type="number"
                        min="0"
                        step="1"
                        data-testid={`variant-stock-input-${idx}`}
                        value={v.stock}
                        onChange={(e) => {
                          const val = e.target.value === '' ? 0 : Math.max(0, parseInt(e.target.value, 10) || 0);
                          handleUpdateVariant(idx, 'stock', val);
                        }}
                        className={`rounded-lg border p-1.5 text-xs text-ink w-16 font-semibold bg-surface ${
                          v.stock === 0 ? 'border-error text-error bg-error-soft/30' : 'border-border'
                        }`}
                      />
                      {v.stock === 0 ? (
                        <span className="caption-5 px-1.5 py-0.5 rounded bg-error-soft text-error font-bold text-[10px] whitespace-nowrap">
                          Out
                        </span>
                      ) : (
                        <span className="caption-5 px-1.5 py-0.5 rounded bg-emerald-50 text-emerald-700 font-bold text-[10px] whitespace-nowrap">
                          In
                        </span>
                      )}
                    </div>

                    {/* Variant Image & Upload / Selector */}
                    <div className="flex items-center gap-2 bg-surface p-1.5 rounded-lg border border-border/80">
                      {v.image ? (
                        <div className="relative group/varimg h-9 w-9 rounded-md overflow-hidden border border-border bg-slate-100 flex-shrink-0">
                          <img
                            src={v.image}
                            alt={v.value || 'Variant'}
                            className="h-full w-full object-cover"
                          />
                          <div className="absolute inset-0 bg-ink/70 opacity-0 group-hover/varimg:opacity-100 transition-opacity flex items-center justify-center">
                            <button
                              type="button"
                              onClick={() => handleUpdateVariant(idx, 'image', '')}
                              className="h-5 w-5 rounded bg-error text-white text-[9px] flex items-center justify-center hover:bg-error-dark"
                              title="Remove variant photo"
                            >
                              <FontAwesomeIcon icon={Icons.trash} className="h-2.5 w-2.5" />
                            </button>
                          </div>
                        </div>
                      ) : (
                        <div className="h-9 w-9 rounded-md border border-dashed border-border flex items-center justify-center text-muted bg-surface-alt flex-shrink-0">
                          <FontAwesomeIcon icon={Icons.image} className="h-3.5 w-3.5 opacity-40" />
                        </div>
                      )}

                      {/* Upload Photo Button */}
                      <label
                        className={`px-2 py-1.5 rounded-md text-xs font-semibold cursor-pointer flex items-center gap-1.5 transition-colors ${
                          uploadingVariantIdx === idx
                            ? 'bg-quantum-soft text-quantum'
                            : 'bg-surface-alt hover:bg-slate-200 text-ink'
                        }`}
                        title="Upload a photo for this variant"
                      >
                        {uploadingVariantIdx === idx ? (
                          <FontAwesomeIcon icon={Icons.spinner} className="h-3 w-3 animate-spin text-quantum" />
                        ) : (
                          <FontAwesomeIcon icon={Icons.camera} className="h-3 w-3 text-quantum" />
                        )}
                        <span className="text-[11px]">
                          {uploadingVariantIdx === idx ? 'Processing...' : v.image ? 'Change' : 'Upload'}
                        </span>
                        <input
                          type="file"
                          accept="image/*"
                          data-testid={`variant-image-upload-${idx}`}
                          disabled={uploadingVariantIdx === idx}
                          onChange={(e) => {
                            if (e.target.files && e.target.files[0]) {
                              handleVariantImageUpload(idx, e.target.files[0]);
                            }
                            e.target.value = '';
                          }}
                          className="hidden"
                        />
                      </label>

                      {/* Quick Select from Product Gallery (if gallery has images) */}
                      {images.length > 0 && (
                        <select
                          value={images.includes(v.image || '') ? v.image : ''}
                          data-testid={`variant-gallery-select-${idx}`}
                          onChange={(e) => handleUpdateVariant(idx, 'image', e.target.value)}
                          className="rounded-md border border-border py-1 px-1.5 text-[11px] text-ink bg-surface max-w-[105px] truncate"
                          title="Pick an image from the product gallery"
                          aria-label="Pick an image from the product gallery"
                        >
                          <option value="">{v.image && !images.includes(v.image) ? 'Custom Image' : 'From Gallery...'}</option>
                          {images.map((imgUrl, imgI) => (
                            <option key={imgI} value={imgUrl}>
                              {imgI === 0 ? 'Cover Photo' : `Gallery #${imgI + 1}`}
                            </option>
                          ))}
                        </select>
                      )}
                    </div>

                    <button
                      type="button"
                      data-testid={`remove-variant-btn-${idx}`}
                      onClick={() => handleRemoveVariant(idx)}
                      className="p-1.5 text-muted hover:text-error transition-colors"
                      title="Remove variant"
                    >
                      <FontAwesomeIcon icon={Icons.trash} className="h-3.5 w-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="bg-surface rounded-2xl border border-border p-6 shadow-xs flex flex-col gap-4">
            <div className="flex items-center justify-between gap-3">
              <div>
                <h2 className="title-2 font-bold text-ink">Media</h2>
                <p className="caption-4 text-muted">Upload up to 6 product images.</p>
              </div>
              <span className={`caption-4 px-2.5 py-1 rounded-full font-bold ${
                images.length >= 6 ? 'bg-amber-100 text-amber-800' : 'bg-slate-100 text-slate-700'
              }`}>
                {images.length} / 6
              </span>
            </div>

            {errors.images && (
              <div className="p-2.5 rounded-xl bg-error-soft/30 border border-error/30 text-error caption-4 flex items-center gap-2">
                <FontAwesomeIcon icon={Icons.warning} className="h-3.5 w-3.5 flex-shrink-0" />
                <span>{errors.images}</span>
              </div>
            )}

            {images.length < 6 && (
              <div
                onDragOver={(event) => {
                  event.preventDefault();
                  setIsDragging(true);
                }}
                onDragLeave={() => setIsDragging(false)}
                onDrop={(event) => {
                  event.preventDefault();
                  setIsDragging(false);
                  if (event.dataTransfer.files) handleGalleryFiles(event.dataTransfer.files);
                }}
                onClick={() => fileInputRef.current?.click()}
                className={`min-h-36 border-2 border-dashed rounded-2xl p-5 text-center cursor-pointer transition-all flex flex-col items-center justify-center gap-2.5 ${
                  isDragging
                    ? 'border-quantum bg-quantum-soft/40'
                    : 'border-border hover:border-quantum/70 hover:bg-surface-alt/60'
                }`}
              >
                <input
                  ref={fileInputRef}
                  type="file"
                  multiple
                  accept="image/*"
                  data-testid="product-image-file-input"
                  onChange={(event) => {
                    if (event.target.files) handleGalleryFiles(event.target.files);
                  }}
                  className="hidden"
                />
                {isUploadingGallery ? (
                  <div className="flex flex-col items-center gap-2 py-3">
                    <FontAwesomeIcon icon={Icons.spinner} className="h-6 w-6 text-quantum animate-spin" />
                    <span className="caption-3 font-bold text-quantum">Processing images...</span>
                  </div>
                ) : (
                  <>
                    <div className="h-11 w-11 rounded-2xl bg-quantum-soft text-quantum flex items-center justify-center">
                      <FontAwesomeIcon icon={Icons.upload} className="h-5 w-5" />
                    </div>
                    <span className="caption-3 font-bold text-ink">Click to upload or drag images here</span>
                    <span className="caption-5 text-muted">JPG, PNG, or WEBP · {6 - images.length} slots available</span>
                    <button
                      type="button"
                      onClick={(event) => {
                        event.stopPropagation();
                        fileInputRef.current?.click();
                      }}
                      className="btn-base bg-quantum text-white hover:bg-quantum-hover button-xsm font-semibold"
                    >
                      <FontAwesomeIcon icon={Icons.camera} className="h-3 w-3" />
                      <span>Choose images</span>
                    </button>
                  </>
                )}
              </div>
            )}

            {images.length > 0 && (
              <div className="grid grid-cols-3 sm:grid-cols-4 gap-2.5">
                {images.map((image, index) => (
                  <div
                    key={`${index}-${image.slice(0, 24)}`}
                    className="relative group rounded-xl overflow-hidden border border-border aspect-square bg-surface-alt"
                  >
                    <img src={image} alt={`Product image ${index + 1}`} className="h-full w-full object-cover" />
                    {index === 0 && (
                      <span className="absolute top-1.5 left-1.5 caption-5 px-2 py-0.5 rounded-full bg-quantum text-white font-bold">
                        Cover
                      </span>
                    )}
                    <div className="absolute inset-0 bg-ink/70 opacity-0 group-hover:opacity-100 focus-within:opacity-100 transition-opacity flex items-center justify-center gap-2">
                      {index !== 0 && (
                        <button
                          type="button"
                          onClick={() => handleMakeCoverImage(index)}
                          aria-label={`Set image ${index + 1} as cover`}
                          className="h-8 w-8 rounded-lg bg-white text-ink hover:bg-quantum hover:text-white flex items-center justify-center"
                        >
                          <FontAwesomeIcon icon={Icons.star} className="h-3 w-3" />
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => handleRemoveImage(index)}
                        aria-label={`Remove image ${index + 1}`}
                        className="h-8 w-8 rounded-lg bg-error text-white hover:bg-error-dark flex items-center justify-center"
                      >
                        <FontAwesomeIcon icon={Icons.trash} className="h-3 w-3" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}

            {images.length < 6 && (
              <div className="pt-3 border-t border-border flex flex-col gap-3">
                <div>
                  <label htmlFor="product-image-url" className="caption-5 font-semibold text-slate-600 block mb-1">
                    Add image by URL
                  </label>
                  <div className="flex items-center gap-2">
                    <input
                      id="product-image-url"
                      type="url"
                      value={newImageUrl}
                      onChange={(event) => setNewImageUrl(event.target.value)}
                      placeholder="https://..."
                      className="min-w-0 flex-1 rounded-xl border border-border p-2 text-xs text-ink focus:outline-none focus:border-quantum bg-surface"
                    />
                    <button
                      type="button"
                      onClick={handleAddImage}
                      className="btn-base bg-quantum text-white hover:bg-quantum-hover button-xsm font-semibold"
                    >
                      Add
                    </button>
                  </div>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  <span className="caption-5 text-muted w-full font-semibold">Quick presets:</span>
                  <button
                    type="button"
                    onClick={() => addCuratedPreset('https://images.unsplash.com/photo-1583863788434-e58a36330cf0?auto=format&fit=crop&w=800&q=80')}
                    className="caption-5 px-2 py-1 rounded bg-slate-100 text-slate-700 hover:bg-quantum hover:text-white"
                  >
                    + Charger
                  </button>
                  <button
                    type="button"
                    onClick={() => addCuratedPreset('https://images.unsplash.com/photo-1590658268037-6bf12165a8df?auto=format&fit=crop&w=800&q=80')}
                    className="caption-5 px-2 py-1 rounded bg-slate-100 text-slate-700 hover:bg-quantum hover:text-white"
                  >
                    + Earbuds
                  </button>
                  <button
                    type="button"
                    onClick={() => addCuratedPreset('https://images.unsplash.com/photo-1546868871-7041f2a55e12?auto=format&fit=crop&w=800&q=80')}
                    className="caption-5 px-2 py-1 rounded bg-slate-100 text-slate-700 hover:bg-quantum hover:text-white"
                  >
                    + Smartwatch
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>

        <div className="min-w-0 flex flex-col gap-6">
          <div className="bg-surface rounded-2xl border border-border p-5 shadow-xs flex flex-col gap-4">
            <h2 className="title-3 font-bold text-ink">Status</h2>

            <div className="flex items-center justify-between gap-3">
              <div>
                <p className="caption-3 font-semibold text-ink">Visible in store</p>
                <p className="caption-5 text-muted">Control whether customers can find this product.</p>
              </div>
              <AdminSwitch
                label="Visible in store"
                checked={status === 'Active'}
                onChange={() => setStatus((current) => current === 'Active' ? 'Hidden' : 'Active')}
              />
            </div>

            <div>
              <label htmlFor="product-status" className="caption-4 font-semibold text-slate-700 block mb-1">
                Catalog status
              </label>
              <select
                id="product-status"
                value={status}
                onChange={(e) => setStatus(e.target.value === 'Hidden' ? 'Hidden' : 'Active')}
                className="w-full rounded-xl border border-border p-2.5 text-xs text-ink bg-surface focus:outline-none focus:border-quantum font-semibold"
              >
                <option value="Active">Active</option>
                <option value="Hidden">Draft</option>
              </select>
            </div>

            <p className="caption-5 text-muted border-t border-border pt-3">
              Stock alert threshold: {lowStockThreshold} units.
            </p>
          </div>

          <div className="bg-surface rounded-2xl border border-border p-5 shadow-xs flex flex-col gap-4">
            <h2 className="title-3 font-bold text-ink">Organization</h2>

            <div>
              <label htmlFor="product-category" className="caption-4 font-semibold text-slate-700 block mb-1">
                Category <span className="text-error">*</span>
              </label>
              <select
                id="product-category"
                value={categoryId}
                onChange={(e) => setCategoryId(e.target.value)}
                className="w-full rounded-xl border border-border p-2.5 text-sm text-ink focus:outline-none focus:border-quantum focus:ring-2 focus:ring-quantum-soft bg-surface"
              >
                {categories.map((category) => (
                  <option key={category.id} value={category.id}>
                    {category.nameEn} ({category.nameBn})
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="product-brand" className="caption-4 font-semibold text-slate-700 block mb-1">
                Brand
              </label>
              <input
                id="product-brand"
                type="text"
                value={brand}
                onChange={(e) => setBrand(e.target.value)}
                placeholder="e.g. Anker"
                className="w-full rounded-xl border border-border p-2.5 text-sm text-ink focus:outline-none focus:border-quantum"
              />
            </div>

            <div>
              <label htmlFor="product-tags" className="caption-4 font-semibold text-slate-700 block mb-1">
                Tags
              </label>
              <input
                id="product-tags"
                type="text"
                value={tagsInput}
                onChange={(e) => setTagsInput(e.target.value)}
                placeholder="Fast Charging, GaN, USB-C"
                className="w-full rounded-xl border border-border p-2.5 text-sm text-ink focus:outline-none focus:border-quantum"
              />
              <p className="caption-5 text-muted mt-1">Separate tags with commas.</p>
            </div>
          </div>

          <div className="bg-surface rounded-2xl border border-border p-5 shadow-xs flex flex-col gap-3">
            <h2 className="title-3 font-bold text-ink">Badges</h2>
            <label className="flex items-center gap-2 text-sm text-slate-700 cursor-pointer">
              <input
                type="checkbox"
                checked={isFeatured}
                onChange={(e) => setIsFeatured(e.target.checked)}
                className="rounded text-quantum focus:ring-quantum h-4 w-4"
              />
              <span className="font-medium">Featured on homepage</span>
            </label>
            <label className="flex items-center gap-2 text-sm text-slate-700 cursor-pointer">
              <input
                type="checkbox"
                checked={isNew}
                onChange={(e) => setIsNew(e.target.checked)}
                className="rounded text-quantum focus:ring-quantum h-4 w-4"
              />
              <span className="font-medium">New arrival</span>
            </label>
          </div>

          <div className="bg-surface rounded-2xl border border-border p-5 shadow-xs flex flex-col gap-4">
            <h2 className="title-3 font-bold text-ink">Delivery &amp; warranty</h2>
            <div>
              <label htmlFor="product-warranty" className="caption-4 font-semibold text-slate-700 block mb-1">
                Warranty
              </label>
              <input
                id="product-warranty"
                type="text"
                value={warranty}
                onChange={(e) => setWarranty(e.target.value)}
                placeholder="e.g. 6 months"
                className="w-full rounded-xl border border-border p-2.5 text-sm text-ink focus:outline-none focus:border-quantum"
              />
            </div>
            <div>
              <label htmlFor="product-shipping" className="caption-4 font-semibold text-slate-700 block mb-1">
                Ships within
              </label>
              <input
                id="product-shipping"
                type="text"
                value={shipsWithin}
                onChange={(e) => setShipsWithin(e.target.value)}
                placeholder="e.g. 1–3 business days"
                className="w-full rounded-xl border border-border p-2.5 text-sm text-ink focus:outline-none focus:border-quantum"
              />
            </div>
            <p className="caption-5 text-muted">
              These details appear with the product specifications. Delivery charges and payment methods are managed in Store Settings.
            </p>
          </div>

          <div className="rounded-2xl border border-error/30 bg-error-soft/10 p-5 shadow-xs">
            <h2 className="title-3 font-bold text-error">Danger zone</h2>
            <p className="caption-4 text-muted mt-1">
              {isEdit ? 'Archive this listing or remove it from the catalog.' : 'Save the product before it can be deleted.'}
            </p>
            <div className="mt-4 flex flex-wrap gap-2">
              <button
                type="button"
                disabled={status === 'Hidden'}
                onClick={() => {
                  setStatus('Hidden');
                  showToast('Product set to draft. Save changes to apply.', 'info');
                }}
                className="btn-base border border-border bg-surface text-ink hover:bg-surface-muted button-xsm disabled:opacity-50"
              >
                Archive as draft
              </button>
              {isEdit && (
                <button
                  type="button"
                  disabled={isDeleting || isSubmitting}
                  onClick={() => void handleDeleteProduct()}
                  className="btn-base bg-error text-white hover:bg-error-dark button-xsm disabled:opacity-50"
                >
                  {isDeleting ? 'Deleting…' : 'Delete product'}
                </button>
              )}
            </div>
          </div>

        </div>
      </form>
    </div>
  );
};
