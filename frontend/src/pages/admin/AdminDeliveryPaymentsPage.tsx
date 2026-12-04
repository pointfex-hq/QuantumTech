import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { Coupon, StoreSettings } from '../../types';
import { promotionService } from '../../services/promotionService';
import { settingsService } from '../../services/settingsService';
import { useToast } from '../../context/ToastContext';
import { Icons } from '../../utilities/icons';
import { AdminSwitch } from '../../components/AdminSwitch';

type ToggleRowProps = {
  label: string;
  description?: string;
  checked: boolean;
  disabled?: boolean;
  onChange: () => void;
};

const ToggleRow: React.FC<ToggleRowProps> = ({ label, description, checked, disabled, onChange }) => (
  <div className="flex items-center justify-between gap-4 py-2.5">
    <span className="min-w-0">
      <span className="block text-sm font-semibold text-ink">{label}</span>
      {description && <span className="mt-0.5 block text-xs text-muted">{description}</span>}
    </span>
    <AdminSwitch label={label} checked={checked} disabled={disabled} onChange={onChange} />
  </div>
);

const getCouponStatus = (coupon: Coupon, now: number): 'Active' | 'Scheduled' | 'Expired' | 'Paused' => {
  if (!coupon.isActive) return 'Paused';
  const startsAt = new Date(coupon.startDate).getTime();
  const endsAt = new Date(coupon.endDate).getTime();
  if (!Number.isFinite(endsAt) || endsAt < now) return 'Expired';
  if (Number.isFinite(startsAt) && startsAt > now) return 'Scheduled';
  return 'Active';
};

export const AdminDeliveryPaymentsPage: React.FC = () => {
  const { showToast } = useToast();
  const [settings, setSettings] = useState<StoreSettings>(() => settingsService.getSettings());
  const [coupons, setCoupons] = useState<Coupon[]>(() => promotionService.getCoupons());
  const [isSaving, setIsSaving] = useState(false);

  useEffect(() => {
    const updateCoupons = () => setCoupons(promotionService.getCoupons());
    window.addEventListener('quantum_coupons_updated', updateCoupons);
    return () => window.removeEventListener('quantum_coupons_updated', updateCoupons);
  }, []);

  const updateSetting = <K extends keyof StoreSettings>(key: K, value: StoreSettings[K]) => {
    setSettings((current) => ({ ...current, [key]: value }));
  };

  const handleSave = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const numericSettings = [
      settings.deliveryChargeInsideDhaka,
      settings.deliveryChargeOutsideDhaka,
      settings.freeDeliveryMinimum,
    ];
    if (numericSettings.some((value) => !Number.isFinite(value) || value < 0)) {
      showToast('Delivery fees and minimum order must be zero or more.', 'error');
      return;
    }
    if (settings.freeDeliveryEnabled && settings.freeDeliveryMinimum <= 0) {
      showToast('Set a minimum order greater than zero for free delivery.', 'error');
      return;
    }
    if (!settings.cashOnDeliveryEnabled && !settings.bkashEnabled && !settings.nagadEnabled) {
      showToast('Enable at least one payment method.', 'error');
      return;
    }
    if (settings.bkashEnabled && !settings.bKashNumber.trim()) {
      showToast('Add a bKash account number or disable bKash payments.', 'error');
      return;
    }
    if (settings.nagadEnabled && !settings.nagadNumber.trim()) {
      showToast('Add a Nagad account number or disable Nagad payments.', 'error');
      return;
    }
    if (!settings.insideDhakaDeliveryTime.trim() || !settings.outsideDhakaDeliveryTime.trim()) {
      showToast('Enter an estimated delivery time for both delivery zones.', 'error');
      return;
    }

    setIsSaving(true);
    try {
      const saved = await settingsService.saveSettings(settings);
      setSettings(saved);
      showToast('Delivery and payment settings saved.', 'success');
    } catch (error) {
      showToast(error instanceof Error ? error.message : 'Failed to save delivery and payment settings.', 'error');
    } finally {
      setIsSaving(false);
    }
  };

  const couponStatusStyles: Record<ReturnType<typeof getCouponStatus>, string> = {
    Active: 'bg-emerald-50 text-emerald-700',
    Scheduled: 'bg-blue-50 text-blue-700',
    Expired: 'bg-rose-50 text-rose-700',
    Paused: 'bg-slate-100 text-slate-600',
  };
  const now = Date.now();
  const recentCoupons = [...coupons]
    .sort((a, b) => new Date(b.endDate).getTime() - new Date(a.endDate).getTime())
    .slice(0, 3);

  const inputClassName = 'w-full min-w-0 rounded-lg border border-border bg-surface px-3 py-2 text-sm text-ink outline-none transition focus:border-quantum focus:ring-2 focus:ring-quantum/15';
  const cardClassName = 'rounded-2xl border border-border bg-surface p-4 shadow-xs sm:p-5';

  return (
    <form onSubmit={handleSave} className="flex flex-col gap-5">
      <header className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-ink">Delivery &amp; payments</h1>
          <p className="mt-1 text-sm text-muted">Configure delivery rates, checkout methods and store contact details.</p>
        </div>
        <button
          type="submit"
          disabled={isSaving}
          className="btn-base w-full rounded-lg bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-blue-700 disabled:cursor-wait disabled:opacity-60 sm:w-auto"
        >
          {isSaving ? 'Saving…' : 'Save changes'}
        </button>
      </header>

      <div className="grid min-w-0 gap-4 lg:grid-cols-[minmax(0,1.35fr)_minmax(17rem,0.75fr)] lg:items-start">
        <section className={cardClassName} aria-labelledby="delivery-zones-heading">
          <h2 id="delivery-zones-heading" className="mb-4 text-base font-bold text-ink">Delivery zones</h2>
          <div className="grid grid-cols-[minmax(5rem,1fr)_minmax(6rem,1fr)_minmax(4.5rem,0.7fr)] gap-2 px-1 pb-2 text-[11px] font-semibold text-muted sm:gap-3">
            <span>Zone</span>
            <span>Delivery time</span>
            <span>Fee (৳)</span>
          </div>
          <div className="grid grid-cols-[minmax(5rem,1fr)_minmax(6rem,1fr)_minmax(4.5rem,0.7fr)] items-center gap-2 sm:gap-3">
            <label htmlFor="inside-dhaka-label" className="sr-only">Inside Dhaka zone</label>
            <input id="inside-dhaka-label" value="Inside Dhaka" readOnly className={`${inputClassName} bg-surface-alt text-xs`} />
            <label htmlFor="inside-dhaka-time" className="sr-only">Inside Dhaka delivery time</label>
            <input
              id="inside-dhaka-time"
              value={settings.insideDhakaDeliveryTime}
              onChange={(event) => updateSetting('insideDhakaDeliveryTime', event.target.value)}
              className={`${inputClassName} px-2 text-xs`}
              required
            />
            <label htmlFor="inside-dhaka-fee" className="sr-only">Inside Dhaka delivery fee</label>
            <input
              id="inside-dhaka-fee"
              type="number"
              min="0"
              value={settings.deliveryChargeInsideDhaka}
              onChange={(event) => updateSetting('deliveryChargeInsideDhaka', Number(event.target.value))}
              className={`${inputClassName} px-2 text-xs`}
              required
            />
          </div>
          <div className="mt-2 grid grid-cols-[minmax(5rem,1fr)_minmax(6rem,1fr)_minmax(4.5rem,0.7fr)] items-center gap-2 sm:gap-3">
            <label htmlFor="outside-dhaka-label" className="sr-only">Outside Dhaka zone</label>
            <input id="outside-dhaka-label" value="Outside Dhaka" readOnly className={`${inputClassName} bg-surface-alt text-xs`} />
            <label htmlFor="outside-dhaka-time" className="sr-only">Outside Dhaka delivery time</label>
            <input
              id="outside-dhaka-time"
              value={settings.outsideDhakaDeliveryTime}
              onChange={(event) => updateSetting('outsideDhakaDeliveryTime', event.target.value)}
              className={`${inputClassName} px-2 text-xs`}
              required
            />
            <label htmlFor="outside-dhaka-fee" className="sr-only">Outside Dhaka delivery fee</label>
            <input
              id="outside-dhaka-fee"
              type="number"
              min="0"
              value={settings.deliveryChargeOutsideDhaka}
              onChange={(event) => updateSetting('deliveryChargeOutsideDhaka', Number(event.target.value))}
              className={`${inputClassName} px-2 text-xs`}
              required
            />
          </div>
          <div className="mt-4 border-t border-border pt-3">
            <ToggleRow
              label="Free delivery on minimum order"
              checked={settings.freeDeliveryEnabled}
              onChange={() => updateSetting('freeDeliveryEnabled', !settings.freeDeliveryEnabled)}
            />
            <label htmlFor="free-delivery-minimum" className="mb-1 mt-2 block text-xs font-medium text-muted">
              Minimum order for free delivery (৳)
            </label>
            <input
              id="free-delivery-minimum"
              type="number"
              min="0"
              value={settings.freeDeliveryMinimum}
              onChange={(event) => updateSetting('freeDeliveryMinimum', Number(event.target.value))}
              disabled={!settings.freeDeliveryEnabled}
              className={`${inputClassName} disabled:bg-surface-alt disabled:text-muted`}
            />
          </div>
        </section>

        <section className={cardClassName} aria-labelledby="promo-codes-heading">
          <div className="mb-3 flex items-center justify-between gap-2">
            <h2 id="promo-codes-heading" className="text-base font-bold text-ink">Promo codes</h2>
            <span className="rounded-full bg-emerald-50 px-2 py-1 text-[10px] font-semibold text-emerald-700">
              {coupons.filter((coupon) => getCouponStatus(coupon, now) === 'Active').length} Active
            </span>
          </div>
          <div className="divide-y divide-border">
            {recentCoupons.length ? recentCoupons.map((coupon) => {
              const status = getCouponStatus(coupon, now);
              return (
                <div key={coupon.id} className="flex min-w-0 items-center justify-between gap-3 py-3 first:pt-1">
                  <div className="min-w-0">
                    <p className="truncate text-xs font-bold uppercase text-ink">{coupon.code}</p>
                    <p className="mt-0.5 truncate text-[10px] text-muted">
                      {coupon.discountType === 'percentage' ? `${coupon.discountValue}% off` : `৳${coupon.discountValue} off`}
                      {coupon.endDate && ` · Ends ${new Date(coupon.endDate).toLocaleDateString()}`}
                    </p>
                  </div>
                  <span className={`shrink-0 rounded-full px-2 py-1 text-[9px] font-semibold ${couponStatusStyles[status]}`}>
                    {status}
                  </span>
                </div>
              );
            }) : (
              <p className="py-4 text-xs text-muted">No promo codes yet.</p>
            )}
          </div>
          <Link
            to="/admin/coupons?new=1"
            className="mt-3 flex w-full items-center justify-center gap-2 rounded-lg border border-border px-3 py-2 text-xs font-semibold text-ink transition hover:bg-surface-alt"
          >
            <FontAwesomeIcon icon={Icons.plus} className="h-3 w-3" />
            Add promo code
          </Link>
        </section>

        <section className={cardClassName} aria-labelledby="payment-methods-heading">
          <div className="mb-2 flex items-center justify-between gap-3">
            <h2 id="payment-methods-heading" className="text-base font-bold text-ink">Payment methods</h2>
            <Link to="/admin/settings?tab=payment" className="text-[10px] font-semibold text-blue-600 hover:underline">
              Manage wallet numbers
            </Link>
          </div>
          <div className="divide-y divide-border">
            <ToggleRow
              label="Cash on Delivery"
              description="Pay when the order arrives"
              checked={settings.cashOnDeliveryEnabled}
              onChange={() => updateSetting('cashOnDeliveryEnabled', !settings.cashOnDeliveryEnabled)}
            />
            <ToggleRow
              label="bKash"
              description="Personal account · Send Money"
              checked={settings.bkashEnabled}
              onChange={() => updateSetting('bkashEnabled', !settings.bkashEnabled)}
            />
            <ToggleRow
              label="Nagad"
              description="Personal account · Send Money"
              checked={settings.nagadEnabled}
              onChange={() => updateSetting('nagadEnabled', !settings.nagadEnabled)}
            />
            <ToggleRow
              label="Card (Visa / Mastercard)"
              description="Card payments are not available yet"
              checked={false}
              disabled
              onChange={() => undefined}
            />
          </div>
        </section>

        <section className={cardClassName} aria-labelledby="store-contact-heading">
          <h2 id="store-contact-heading" className="mb-4 text-base font-bold text-ink">Store contact</h2>
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label htmlFor="store-phone" className="mb-1 block text-xs font-medium text-muted">Phone</label>
              <input
                id="store-phone"
                value={settings.phone}
                onChange={(event) => updateSetting('phone', event.target.value)}
                className={inputClassName}
              />
            </div>
            <div>
              <label htmlFor="store-whatsapp" className="mb-1 block text-xs font-medium text-muted">WhatsApp</label>
              <input
                id="store-whatsapp"
                value={settings.whatsappNumber}
                onChange={(event) => updateSetting('whatsappNumber', event.target.value)}
                className={inputClassName}
              />
            </div>
            <div className="sm:col-span-2">
              <label htmlFor="store-messenger" className="mb-1 block text-xs font-medium text-muted">Messenger link</label>
              <input
                id="store-messenger"
                value={settings.messengerUrl}
                onChange={(event) => updateSetting('messengerUrl', event.target.value)}
                className={inputClassName}
              />
            </div>
            <div className="sm:col-span-2">
              <label htmlFor="store-hours" className="mb-1 block text-xs font-medium text-muted">Opening hours</label>
              <input
                id="store-hours"
                value={settings.businessHours}
                onChange={(event) => updateSetting('businessHours', event.target.value)}
                className={inputClassName}
              />
            </div>
          </div>
        </section>
      </div>
    </form>
  );
};
