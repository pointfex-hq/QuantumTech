import React, { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { useCart } from '../context/CartContext';
import { useLanguage } from '../context/LanguageContext';
import { customerAuthService } from '../services/customerAuthService';
import { promotionService } from '../services/promotionService';
import { settingsService } from '../services/settingsService';
import { Breadcrumb } from '../components/Breadcrumb';
import { QuantitySelector } from '../components/QuantitySelector';
import { PriceDisplay } from '../components/PriceDisplay';
import { Icons } from '../utilities/icons';
import { formatCurrency } from '../utilities/currency';
import { Coupon, DeliveryArea } from '../types';

export const CartPage: React.FC = () => {
  const {
    items,
    totalCount,
    subtotal,
    updateQuantity,
    removeFromCart,
    clearCart,
  } = useCart();
  const { language, t } = useLanguage();
  const navigate = useNavigate();
  const [storeSettings, setStoreSettings] = useState(() => settingsService.getSettings());
  const [area, setArea] = useState<DeliveryArea>(
    () => customerAuthService.getSession()?.deliveryArea || 'Inside Dhaka'
  );
  const [couponInput, setCouponInput] = useState('');
  const [appliedCoupon, setAppliedCoupon] = useState<Coupon | null>(null);
  const [couponDiscount, setCouponDiscount] = useState(0);
  const [couponError, setCouponError] = useState('');
  const [couponSuccess, setCouponSuccess] = useState('');
  const [validatingCoupon, setValidatingCoupon] = useState(false);

  useEffect(() => {
    const handleSettingsUpdate = () => setStoreSettings(settingsService.getSettings());
    window.addEventListener('quantum_settings_updated', handleSettingsUpdate);
    return () => window.removeEventListener('quantum_settings_updated', handleSettingsUpdate);
  }, []);

  const qualifiesForFreeDelivery =
    storeSettings.freeDeliveryEnabled && subtotal >= storeSettings.freeDeliveryMinimum;
  const deliveryCharge = qualifiesForFreeDelivery
    ? 0
    : area === 'Inside Dhaka'
    ? storeSettings.deliveryChargeInsideDhaka
    : storeSettings.deliveryChargeOutsideDhaka;
  const totalPayable = Math.max(0, subtotal + deliveryCharge - couponDiscount);

  const handleCheckout = () => {
    navigate('/checkout', {
      state: {
        deliveryArea: area,
        coupon: appliedCoupon,
        couponDiscount,
      },
    });
  };

  const handleApplyCoupon = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setCouponError('');
    setCouponSuccess('');

    if (!couponInput.trim()) {
      setCouponError(language === 'bn' ? 'অনুগ্রহ করে কুপন কোড লিখুন।' : 'Please enter a coupon code.');
      return;
    }

    setValidatingCoupon(true);
    try {
      const result = await promotionService.validateCouponLive(
        couponInput.trim(),
        items,
        customerAuthService.getSession()?.phone
      );
      if (!result.valid || !result.coupon) {
        setAppliedCoupon(null);
        setCouponDiscount(0);
        setCouponError(result.error || (language === 'bn' ? 'অকার্যকর কুপন কোড।' : 'Invalid coupon code.'));
        return;
      }

      setAppliedCoupon(result.coupon);
      setCouponDiscount(result.discountAmount);
      setCouponSuccess(language === 'bn' ? 'কুপন সফলভাবে যুক্ত হয়েছে!' : 'Coupon applied successfully!');
    } catch (error) {
      setAppliedCoupon(null);
      setCouponDiscount(0);
      setCouponError(error instanceof Error ? error.message : 'Coupon validation failed.');
    } finally {
      setValidatingCoupon(false);
    }
  };

  const clearCoupon = (message?: string) => {
    setAppliedCoupon(null);
    setCouponDiscount(0);
    setCouponSuccess('');
    if (message) setCouponError(message);
  };

  return (
    <div className={`max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 ${
      items.length === 0
        ? 'flex min-h-[320px] items-center justify-center py-8 sm:min-h-[400px]'
        : 'py-6 pb-28 sm:py-8 md:pb-12'
    }`}>
      {items.length > 0 && (
        <>
          <Breadcrumb
            items={[
              { label: language === 'bn' ? 'শপিং কার্ট' : 'Shopping cart' },
            ]}
          />

          <div className="my-6 flex flex-col justify-between gap-4 border-b border-border pb-4 sm:flex-row sm:items-center">
            <div>
              <h1 className="heading-4 font-bold text-ink sm:heading-3">
                {language === 'bn' ? 'শপিং কার্ট' : 'Shopping cart'}
              </h1>
              <p className="body-4 mt-0.5 text-muted">
                {totalCount} {language === 'bn' ? 'টি আইটেম • চেকআউটের আগে অর্ডার পর্যালোচনা করুন' : 'items • review your order before checkout'}
              </p>
            </div>

            <button
              type="button"
              onClick={clearCart}
              className="text-xs text-muted hover:text-error hover:underline flex items-center gap-1.5 self-start sm:self-auto"
              aria-label="Empty entire cart"
            >
              <FontAwesomeIcon icon={Icons.trash} className="h-3.5 w-3.5" />
              <span>{language === 'bn' ? 'সম্পূর্ণ কার্ট খালি করুন' : 'Clear entire cart'}</span>
            </button>
          </div>
        </>
      )}

      {items.length > 0 && (
        <ol aria-label={language === 'bn' ? 'অর্ডার অগ্রগতি' : 'Order progress'} className="mb-6 flex max-w-xl items-center gap-3">
          {[
            { label: language === 'bn' ? 'কার্ট' : 'Cart', active: true },
            { label: language === 'bn' ? 'চেকআউট' : 'Checkout', active: false },
            { label: language === 'bn' ? 'নিশ্চিতকরণ' : 'Confirmation', active: false },
          ].map((step, index) => (
            <li key={step.label} className="flex min-w-0 flex-1 items-center gap-2">
              <span className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-xs font-bold ${
                step.active ? 'bg-quantum text-white' : 'border border-border bg-surface text-muted'
              }`}>
                {step.active ? <FontAwesomeIcon icon={Icons.cart} className="h-3 w-3" /> : index}
              </span>
              <span className={`caption-3 truncate font-semibold ${step.active ? 'text-quantum' : 'text-muted'}`}>
                {step.label}
              </span>
              {index < 2 && <span className="h-px min-w-3 flex-1 bg-border" aria-hidden="true" />}
            </li>
          ))}
        </ol>
      )}

      {/* Cart Content: Empty State or Cart Items Grid */}
      {items.length === 0 ? (
        <section className="flex w-full flex-col items-center justify-center text-center" aria-labelledby="empty-cart-title">
          <div className="mb-3 flex h-10 w-10 items-center justify-center rounded-full bg-quantum-soft text-quantum">
            <FontAwesomeIcon icon={Icons.cart} className="h-4 w-4" aria-hidden="true" />
          </div>
          <h1 id="empty-cart-title" className="heading-6 mb-1 font-semibold text-ink">
            {t.cart.emptyTitle}
          </h1>
          <p className="body-5 mb-3 max-w-md text-muted">
            {language === 'bn'
              ? 'আপনার কার্টে এখনো কোনো পণ্য নেই। আমাদের জনপ্রিয় পণ্যগুলো দেখুন।'
              : "Looks like you haven't added anything yet. Explore our best sellers."}
          </p>
          <Link
            to="/shop"
            className="btn-base bg-quantum text-white shadow-sm hover:bg-quantum-hover button-sm"
          >
            {language === 'bn' ? 'শপিং শুরু করুন' : 'Start shopping'}
          </Link>
        </section>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          {/* Left Column: Cart Items List */}
          <div className="lg:col-span-8 flex flex-col gap-4">
            <div className="hidden md:grid grid-cols-[minmax(0,1.7fr)_minmax(76px,.65fr)_minmax(120px,1fr)_minmax(90px,.7fr)_40px] gap-3 px-4 caption-4 font-semibold uppercase tracking-wide text-muted">
              <span>{language === 'bn' ? 'পণ্য' : 'Product'}</span>
              <span>{language === 'bn' ? 'মূল্য' : 'Price'}</span>
              <span className="text-center">{language === 'bn' ? 'পরিমাণ' : 'Quantity'}</span>
              <span className="text-right">{language === 'bn' ? 'মোট' : 'Total'}</span>
              <span />
            </div>
            <div className="flex flex-col gap-3">
              {items.map((item) => {
                  const maxStock = item.selectedVariant
                    ? item.selectedVariant.stock
                    : item.product.stock;
                  const itemTitle =
                    language === 'bn' ? item.product.nameBn : item.product.name;
                  const itemCategory =
                    language === 'bn'
                      ? item.product.categoryNameBn
                      : item.product.categoryName;
                  const variantLabel = item.selectedVariant
                    ? language === 'bn'
                      ? item.selectedVariant.valueBn || item.selectedVariant.value
                      : item.selectedVariant.value
                    : null;
                  const itemImage =
                    item.selectedVariant?.image ||
                    item.product.images[0] ||
                    'https://images.unsplash.com/photo-1583863788434-e58a36330cf0?auto=format&fit=crop&w=400&q=80';

                  return (
                    <div
                      key={item.id}
                      className="grid grid-cols-[minmax(0,1fr)_auto] gap-x-3 gap-y-3 rounded-xl border border-border bg-surface p-3 shadow-sm md:grid-cols-[minmax(0,1.7fr)_minmax(76px,.65fr)_minmax(120px,1fr)_minmax(90px,.7fr)_40px] md:items-center md:gap-3 md:px-4 md:py-3"
                    >
                      <div className="col-start-1 row-start-1 flex min-w-0 items-start gap-3 md:col-auto md:row-auto">
                        <Link
                          to={`/product/${item.product.slug}`}
                          className="relative h-16 w-16 shrink-0 overflow-hidden rounded-lg border border-border bg-surface-alt md:h-20 md:w-20"
                          aria-label={`View ${itemTitle}`}
                        >
                          <img
                            src={itemImage}
                            alt={itemTitle}
                            className="h-full w-full object-contain p-1"
                          />
                        </Link>

                        <div className="flex min-w-0 flex-col">
                          <Link
                            to={`/product/${item.product.slug}`}
                            className="title-4 line-clamp-2 font-semibold text-ink transition-colors hover:text-quantum"
                          >
                            {itemTitle}
                          </Link>
                          <span className="caption-5 mt-0.5 truncate text-muted">{itemCategory}</span>

                          {variantLabel && (
                            <span className="caption-5 mt-1 inline-flex items-center gap-1 font-medium text-muted">
                              <span className="h-1.5 w-1.5 rounded-full bg-quantum" />
                              <span>{variantLabel}</span>
                            </span>
                          )}

                          <span className={`mt-1 inline-flex w-fit items-center gap-1 rounded-full px-2 py-0.5 caption-5 font-semibold ${
                            maxStock > 0 ? 'bg-success-soft text-success-dark' : 'bg-error-soft text-error'
                          }`}>
                            <FontAwesomeIcon icon={maxStock > 0 ? Icons.check : Icons.warning} className="h-2.5 w-2.5" />
                            {maxStock > 0
                              ? (language === 'bn' ? 'স্টকে আছে' : 'In stock')
                              : (language === 'bn' ? 'স্টক শেষ' : 'Out of stock')}
                          </span>

                          <div className="mt-1 md:hidden">
                            <PriceDisplay price={item.unitPrice} oldPrice={item.originalPrice} size="sm" />
                          </div>
                        </div>
                      </div>

                      <div className="col-start-1 row-start-2 hidden md:block md:col-auto md:row-auto">
                        <span className="caption-5 block text-muted md:hidden">{language === 'bn' ? 'মূল্য' : 'Price'}</span>
                        <PriceDisplay price={item.unitPrice} oldPrice={item.originalPrice} size="sm" />
                      </div>

                      <div className="col-span-2 col-start-1 row-start-3 flex items-center justify-between md:col-span-1 md:col-auto md:row-auto md:justify-center">
                        <span className="caption-5 text-muted md:hidden">{language === 'bn' ? 'পরিমাণ' : 'Quantity'}</span>
                        <QuantitySelector
                          quantity={item.quantity}
                          max={maxStock}
                          onChange={(newQty) => {
                            updateQuantity(item.id, newQty);
                            if (appliedCoupon) {
                              clearCoupon(language === 'bn' ? 'কার্ট আপডেট হয়েছে—কুপনটি আবার প্রয়োগ করুন।' : 'Cart updated—apply the coupon again.');
                            }
                          }}
                        />
                      </div>

                      <div className="col-start-2 row-start-2 text-right md:col-auto md:row-auto">
                        <span className="caption-5 block text-muted md:hidden">{language === 'bn' ? 'মোট' : 'Total'}</span>
                        <span className="title-4 font-bold text-ink">{formatCurrency(item.lineTotal, language)}</span>
                      </div>

                      <button
                        type="button"
                        onClick={() => {
                          removeFromCart(item.id);
                          if (appliedCoupon) {
                            clearCoupon(language === 'bn' ? 'কার্ট আপডেট হয়েছে—কুপনটি আবার প্রয়োগ করুন।' : 'Cart updated—apply the coupon again.');
                          }
                        }}
                        className="col-start-2 row-start-1 flex h-9 w-9 items-center justify-center justify-self-end rounded-lg text-muted transition-colors hover:bg-error-soft hover:text-error active:scale-90 md:col-auto md:row-auto"
                        title={t.cart.removeItem}
                        aria-label={`Remove ${itemTitle} from cart`}
                      >
                        <FontAwesomeIcon icon={Icons.trash} className="h-4 w-4" />
                      </button>
                    </div>
                  );
                })}
            </div>

            {/* Back to Shop Link */}
            <div className="flex items-center justify-between pt-2">
              <Link
                to="/shop"
                className="text-xs font-semibold text-quantum hover:underline flex items-center gap-1.5"
              >
                <FontAwesomeIcon icon={Icons.chevronLeft} className="h-2.5 w-2.5" />
                <span>{t.cart.continueShopping}</span>
              </Link>
            </div>
          </div>

          {/* Right Column: Cart Summary Sidebar */}
          <div className="lg:col-span-4 sticky top-24 flex flex-col gap-4">
            <div className="rounded-2xl border border-border bg-surface p-4 shadow-sm sm:p-5">
              <h2 className="title-3 mb-4 border-b border-border pb-3 font-bold text-ink">
                {language === 'bn' ? 'অর্ডার সারাংশ' : 'Order Summary'}
              </h2>

              <div className="space-y-3 border-b border-border pb-4">
                <div className="flex items-center justify-between text-sm">
                  <span className="text-muted">{t.cart.subtotal} ({totalCount} {language === 'bn' ? 'টি আইটেম' : 'items'})</span>
                  <span className="font-semibold text-ink">{formatCurrency(subtotal, language)}</span>
                </div>

                <fieldset>
                  <legend className="mb-2 caption-4 font-semibold text-muted">
                    {language === 'bn' ? 'ডেলিভারি এলাকা' : 'Delivery area'}
                  </legend>
                  <div className="space-y-2">
                    {([
                      {
                        value: 'Inside Dhaka' as const,
                        title: language === 'bn' ? 'ঢাকার ভিতরে' : 'Inside Dhaka',
                        estimate: language === 'bn' ? '১-২ কার্যদিবস' : storeSettings.insideDhakaDeliveryTime || '1-2 days',
                        charge: storeSettings.deliveryChargeInsideDhaka,
                      },
                      {
                        value: 'Outside Dhaka' as const,
                        title: language === 'bn' ? 'ঢাকার বাইরে' : 'Outside Dhaka',
                        estimate: language === 'bn' ? '২-৪ কার্যদিবস' : storeSettings.outsideDhakaDeliveryTime || '2-4 days',
                        charge: storeSettings.deliveryChargeOutsideDhaka,
                      },
                    ]).map((option) => (
                      <label
                        key={option.value}
                        className={`flex cursor-pointer items-center justify-between gap-2 rounded-lg border px-3 py-2 transition-colors ${
                          area === option.value
                            ? 'border-quantum bg-quantum-soft/40'
                            : 'border-border hover:border-quantum/50'
                        }`}
                      >
                        <span className="flex min-w-0 items-center gap-2">
                          <input
                            type="radio"
                            name="cart-delivery-area"
                            value={option.value}
                            checked={area === option.value}
                            onChange={() => setArea(option.value)}
                            className="h-4 w-4 accent-quantum"
                          />
                          <span className="min-w-0">
                            <span className="block caption-4 font-semibold text-ink">{option.title}</span>
                            <span className="block caption-5 text-muted">{option.estimate}</span>
                          </span>
                        </span>
                        <span className="caption-3 shrink-0 font-semibold text-ink">{formatCurrency(option.charge, language)}</span>
                      </label>
                    ))}
                  </div>
                </fieldset>
              </div>

              <form onSubmit={(event) => void handleApplyCoupon(event)} className="border-b border-border py-4">
                <label htmlFor="cart-coupon-code" className="mb-2 block caption-4 font-semibold text-ink">
                  {t.cart.promoCode}
                </label>
                {!appliedCoupon ? (
                  <div className="flex gap-2">
                    <input
                      id="cart-coupon-code"
                      type="text"
                      value={couponInput}
                      onChange={(event) => {
                        setCouponInput(event.target.value.toUpperCase());
                        setCouponError('');
                      }}
                      placeholder={language === 'bn' ? 'কুপন কোড লিখুন' : 'Enter code'}
                      className="min-w-0 flex-1 rounded-lg border border-border bg-surface px-3 py-2 text-sm uppercase text-ink placeholder:normal-case placeholder:text-muted focus:border-quantum focus:outline-none focus:ring-2 focus:ring-quantum/20"
                      autoComplete="off"
                    />
                    <button
                      type="submit"
                      disabled={validatingCoupon}
                      className="btn-base rounded-lg bg-ink px-4 py-2 text-sm font-semibold text-white hover:bg-slate-800 disabled:cursor-wait disabled:opacity-60"
                    >
                      {validatingCoupon ? (language === 'bn' ? 'যাচাই হচ্ছে…' : 'Checking…') : t.cart.applyPromo}
                    </button>
                  </div>
                ) : (
                  <div className="flex items-center justify-between rounded-lg border border-quantum/30 bg-quantum-soft/40 px-3 py-2 text-sm">
                    <span className="font-semibold text-ink">
                      {appliedCoupon.code} <span className="text-quantum">-{formatCurrency(couponDiscount, language)}</span>
                    </span>
                    <button type="button" onClick={() => clearCoupon()} className="caption-4 font-semibold text-error hover:underline">
                      {language === 'bn' ? 'বাতিল' : 'Remove'}
                    </button>
                  </div>
                )}
                {couponError && <p role="alert" className="mt-1.5 caption-5 text-error">{couponError}</p>}
                {couponSuccess && !couponError && <p role="status" className="mt-1.5 caption-5 text-success">{couponSuccess}</p>}
              </form>

              <div className="space-y-2 border-b border-border py-4 text-sm">
                <div className="flex justify-between gap-2">
                  <span className="text-muted">{language === 'bn' ? 'ডেলিভারি চার্জ' : 'Delivery charge'}</span>
                  <span className="font-medium text-ink">
                    {deliveryCharge === 0 ? (language === 'bn' ? 'ফ্রি' : 'Free') : formatCurrency(deliveryCharge, language)}
                  </span>
                </div>
                {appliedCoupon && couponDiscount > 0 && (
                  <div className="flex justify-between gap-2 text-quantum">
                    <span>{language === 'bn' ? 'কুপন ছাড়' : 'Coupon discount'}</span>
                    <span>-{formatCurrency(couponDiscount, language)}</span>
                  </div>
                )}
              </div>

              <div className="flex items-center justify-between gap-3 py-4">
                <div>
                  <span className="title-4 block font-bold text-ink">{t.cart.total}</span>
                  <span className="caption-5 text-muted">{language === 'bn' ? 'চূড়ান্ত চার্জ চেকআউটে নিশ্চিত হবে' : 'Final charge confirmed at checkout'}</span>
                </div>
                <span className="title-2 font-bold text-ink">
                  {formatCurrency(totalPayable, language)}
                </span>
              </div>

              <button
                type="button"
                onClick={handleCheckout}
                className="btn-base flex h-12 w-full items-center justify-center gap-2 bg-quantum text-white shadow-sm hover:bg-quantum-hover active:scale-[0.99] button-md font-semibold"
              >
                <FontAwesomeIcon icon={Icons.card} className="h-4 w-4" />
                <span>{t.cart.checkout}</span>
              </button>

              <p className="mt-2 flex items-center justify-center gap-1.5 caption-5 text-muted">
                <FontAwesomeIcon icon={Icons.lock} className="h-3 w-3" />
                {language === 'bn' ? 'নিরাপদ চেকআউট • ক্যাশ অন ডেলিভারি উপলব্ধ' : 'Secure checkout • Cash on Delivery available'}
              </p>

              {/* Trust Badges */}
              <div className="mt-4 flex flex-wrap items-center justify-center gap-x-4 gap-y-2 border-t border-border pt-3 caption-5 text-muted">
                <span className="inline-flex items-center gap-1.5">
                  <FontAwesomeIcon icon={Icons.cod} className="h-3 w-3 text-quantum" />
                  {t.trust.codTitle}
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <FontAwesomeIcon icon={Icons.returns} className="h-3 w-3 text-quantum" />
                  {t.trust.returnsTitle}
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <FontAwesomeIcon icon={Icons.shield} className="h-3 w-3 text-quantum" />
                  {t.trust.verifiedTitle}
                </span>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Mobile Sticky Checkout Bar (Easy one-hand operation) */}
      {items.length > 0 && (
        <div className="sm:hidden fixed bottom-0 left-0 right-0 z-40 bg-surface border-t border-border p-3 shadow-float flex items-center justify-between gap-3">
          <div className="flex flex-col">
            <span className="caption-5 text-muted">{t.cart.total}</span>
            <span className="title-3 font-bold text-ink">
              {formatCurrency(totalPayable, language)}
            </span>
          </div>

          <button
            type="button"
            onClick={handleCheckout}
            className="btn-base flex-1 h-12 bg-quantum text-white hover:bg-quantum-hover active:scale-95 button-md font-semibold shadow-sm flex items-center justify-center gap-2"
          >
            <FontAwesomeIcon icon={Icons.card} className="h-4 w-4" />
            <span>{t.cart.checkout}</span>
          </button>
        </div>
      )}
    </div>
  );
};
