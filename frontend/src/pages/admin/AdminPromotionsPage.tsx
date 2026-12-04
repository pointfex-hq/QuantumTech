import React, { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { Campaign, CampaignAnalyticsEvent, Coupon, ProductDiscount, PromotionalPopup } from '../../types';
import { promotionService } from '../../services/promotionService';
import { useToast } from '../../context/ToastContext';
import { Icons } from '../../utilities/icons';
import { AdminSwitch } from '../../components/AdminSwitch';

const localDateTimeValue = (value: string): string => {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  return new Date(date.getTime() - date.getTimezoneOffset() * 60_000).toISOString().slice(0, 16);
};

const formatCurrency = (value: number): string =>
  new Intl.NumberFormat('en-BD', { style: 'currency', currency: 'BDT', maximumFractionDigits: 0 }).format(value);

const findFlashCampaign = (campaigns: Campaign[]): Campaign | undefined =>
  campaigns.find((campaign) => /flash/i.test(`${campaign.name} ${campaign.occasion}`));

export const AdminPromotionsPage: React.FC = () => {
  const { showToast } = useToast();
  const [campaigns, setCampaigns] = useState<Campaign[]>(() => promotionService.getCampaigns());
  const [coupons, setCoupons] = useState<Coupon[]>(() => promotionService.getCoupons());
  const [popups, setPopups] = useState<PromotionalPopup[]>(() => promotionService.getPopups());
  const [discounts, setDiscounts] = useState<ProductDiscount[]>(() => promotionService.getDiscounts());
  const [events, setEvents] = useState<CampaignAnalyticsEvent[]>(() => promotionService.getAnalyticsEvents());
  const [now, setNow] = useState(Date.now());
  const [flashEndDraft, setFlashEndDraft] = useState('');
  const [isSavingFlash, setIsSavingFlash] = useState(false);
  const [popupHeading, setPopupHeading] = useState('');
  const [popupDescription, setPopupDescription] = useState('');
  const [popupButtonText, setPopupButtonText] = useState('');
  const [popupButtonLink, setPopupButtonLink] = useState('');
  const [popupEnabled, setPopupEnabled] = useState(false);
  const [popupShowDontShowAgain, setPopupShowDontShowAgain] = useState(false);
  const [isSavingPopup, setIsSavingPopup] = useState(false);

  const flashCampaign = findFlashCampaign(campaigns);
  const flashDiscount = flashCampaign
    ? discounts.find((discount) => discount.campaignId === flashCampaign.id)
      || discounts.find((discount) => /flash/i.test(discount.name))
    : discounts.find((discount) => /flash/i.test(discount.name));
  const entryPopup = popups.find((popup) => /entry/i.test(popup.internalName)) || popups[0];
  const campaignBanners = campaigns
    .filter((campaign) => campaign.bannerPosition !== 'none')
    .slice(0, 3);
  const recentEvents = useMemo(() => {
    const thirtyDaysAgo = now - 30 * 24 * 60 * 60 * 1000;
    return events.filter((event) => {
      const timestamp = new Date(event.timestamp).getTime();
      return Number.isFinite(timestamp) && timestamp >= thirtyDaysAgo && timestamp <= now;
    });
  }, [events, now]);
  const recentCouponUses = recentEvents.filter((event) => event.eventType === 'coupon_applied').length;
  const offerRevenue = recentEvents
    .filter((event) => event.eventType === 'order_completed' && (event.campaignId || event.couponCode))
    .reduce((total, event) => total + (Number(event.revenue) || 0), 0);
  const activeCampaignCount = campaigns.filter((campaign) => campaign.status === 'Active').length;

  useEffect(() => {
    const refresh = () => {
      setCampaigns(promotionService.getCampaigns());
      setCoupons(promotionService.getCoupons());
      setPopups(promotionService.getPopups());
      setDiscounts(promotionService.getDiscounts());
      setEvents(promotionService.getAnalyticsEvents());
    };
    window.addEventListener('quantum_campaigns_updated', refresh);
    window.addEventListener('quantum_coupons_updated', refresh);
    window.addEventListener('quantum_popups_updated', refresh);
    window.addEventListener('quantum_discounts_updated', refresh);
    window.addEventListener('quantum_analytics_updated', refresh);
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => {
      window.removeEventListener('quantum_campaigns_updated', refresh);
      window.removeEventListener('quantum_coupons_updated', refresh);
      window.removeEventListener('quantum_popups_updated', refresh);
      window.removeEventListener('quantum_discounts_updated', refresh);
      window.removeEventListener('quantum_analytics_updated', refresh);
      window.clearInterval(timer);
    };
  }, []);

  useEffect(() => {
    if (flashCampaign) setFlashEndDraft(localDateTimeValue(flashCampaign.endDate));
  }, [flashCampaign?.id]);

  useEffect(() => {
    if (!entryPopup) return;
    setPopupHeading(entryPopup.heading);
    setPopupDescription(entryPopup.description);
    setPopupButtonText(entryPopup.buttonText);
    setPopupButtonLink(entryPopup.buttonLink);
    setPopupEnabled(entryPopup.isEnabled);
    setPopupShowDontShowAgain(Boolean(entryPopup.showDontShowAgain));
  }, [entryPopup?.id]);

  const toggleFlashDeal = async (enabled: boolean) => {
    if (!flashCampaign) return;
    const end = new Date(flashCampaign.endDate).getTime();
    if (enabled && end <= Date.now()) {
      showToast('Update the flash deal end date before turning it on.', 'error');
      return;
    }
    const start = new Date(flashCampaign.startDate).getTime();
    const status: Campaign['status'] = enabled
      ? start > Date.now() ? 'Scheduled' : 'Active'
      : 'Paused';
    setIsSavingFlash(true);
    try {
      await promotionService.updateCampaign(flashCampaign.id, { status });
      showToast(`Flash deal ${enabled ? 'enabled' : 'paused'}.`, 'success');
    } catch (error) {
      showToast(error instanceof Error ? error.message : 'Failed to update the flash deal.', 'error');
    } finally {
      setIsSavingFlash(false);
    }
  };

  const saveFlashEndDate = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!flashCampaign || !flashEndDraft) return;
    const endDate = new Date(flashEndDraft);
    const startDate = new Date(flashCampaign.startDate);
    if (Number.isNaN(endDate.getTime()) || endDate <= startDate) {
      showToast('The end date must be later than the campaign start date.', 'error');
      return;
    }
    const status: Campaign['status'] = flashCampaign.status === 'Paused'
      ? 'Paused'
      : startDate.getTime() > Date.now() ? 'Scheduled' : 'Active';
    setIsSavingFlash(true);
    try {
      await promotionService.updateCampaign(flashCampaign.id, { endDate: endDate.toISOString(), status });
      showToast('Flash deal schedule saved.', 'success');
    } catch (error) {
      showToast(error instanceof Error ? error.message : 'Failed to save the flash deal schedule.', 'error');
    } finally {
      setIsSavingFlash(false);
    }
  };

  const savePopup = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!entryPopup) return;
    if (!popupHeading.trim() || !popupButtonText.trim() || !popupButtonLink.trim()) {
      showToast('Enter a heading, button label, and destination link.', 'error');
      return;
    }
    setIsSavingPopup(true);
    try {
      await promotionService.updatePopup(entryPopup.id, {
        heading: popupHeading.trim(),
        description: popupDescription.trim(),
        buttonText: popupButtonText.trim(),
        buttonLink: popupButtonLink.trim(),
        isEnabled: popupEnabled,
        showDontShowAgain: popupShowDontShowAgain,
      });
      showToast('Entry pop-up settings saved.', 'success');
    } catch (error) {
      showToast(error instanceof Error ? error.message : 'Failed to save pop-up settings.', 'error');
    } finally {
      setIsSavingPopup(false);
    }
  };

  const countdown = useMemo(() => {
    const remaining = Math.max(0, (new Date(flashCampaign?.endDate || '').getTime() - now) || 0);
    const totalSeconds = Math.floor(remaining / 1000);
    return [
      { value: Math.floor(totalSeconds / 86_400), label: 'Days' },
      { value: Math.floor((totalSeconds % 86_400) / 3_600), label: 'Hrs' },
      { value: Math.floor((totalSeconds % 3_600) / 60), label: 'Min' },
      { value: totalSeconds % 60, label: 'Sec' },
    ];
  }, [flashCampaign?.endDate, now]);

  const latestCoupons = [...coupons].sort((a, b) => b.createdAt.localeCompare(a.createdAt)).slice(0, 4);

  return (
    <div className="mx-auto flex max-w-7xl flex-col gap-5 p-4 sm:p-6">
      <header className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold text-ink">Promotions</h1>
          <p className="mt-1 text-sm text-muted">Flash deals, campaign banners, promo codes and entry pop-ups.</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link to="/admin/coupons?new=1" className="btn-base rounded-xl border border-border bg-surface px-3 py-2 text-sm font-semibold text-ink hover:bg-surface-muted">
            <FontAwesomeIcon icon={Icons.tag} className="mr-2 h-3.5 w-3.5" />
            New promo code
          </Link>
          <Link to="/admin/campaigns?new=1" className="btn-base rounded-xl bg-quantum px-3 py-2 text-sm font-semibold text-white hover:bg-quantum-hover">
            <FontAwesomeIcon icon={Icons.plus} className="mr-2 h-3.5 w-3.5" />
            Create campaign
          </Link>
        </div>
      </header>

      <section className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <MetricCard label="Active campaigns" value={activeCampaignCount.toLocaleString()} icon={Icons.campaign} />
        <MetricCard label="Promo code uses (30 days)" value={recentCouponUses.toLocaleString()} icon={Icons.tag} />
        <MetricCard label="Offer revenue (30 days)" value={formatCurrency(offerRevenue)} icon={Icons.chart} />
      </section>

      <div className="grid grid-cols-1 items-start gap-5 xl:grid-cols-[minmax(0,1fr)_320px]">
        <main className="flex min-w-0 flex-col gap-5">
          <section className="overflow-hidden rounded-2xl border border-border bg-surface shadow-xs">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border px-4 py-3">
              <h2 className="font-bold text-ink">Promo codes</h2>
              <Link to="/admin/campaign-analytics" className="text-xs font-semibold text-quantum hover:underline">View usage report</Link>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[560px] text-left text-xs">
                <thead className="bg-surface-alt text-[10px] uppercase tracking-wide text-muted">
                  <tr>
                    <th className="px-4 py-2.5 font-semibold">Code</th>
                    <th className="px-4 py-2.5 font-semibold">Discount</th>
                    <th className="px-4 py-2.5 font-semibold">Used / limit</th>
                    <th className="px-4 py-2.5 font-semibold">Status</th>
                    <th className="px-4 py-2.5 text-right font-semibold">Edit</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {latestCoupons.length ? latestCoupons.map((coupon) => (
                    <tr key={coupon.id} className="hover:bg-surface-alt/60">
                      <td className="px-4 py-3 font-mono font-bold text-ink">{coupon.code}</td>
                      <td className="px-4 py-3 text-ink">{coupon.discountType === 'percentage' ? `${coupon.discountValue}% off` : `${formatCurrency(coupon.discountValue)} off`}</td>
                      <td className="px-4 py-3 text-muted">{coupon.usedCount.toLocaleString()} / {coupon.usageLimit.toLocaleString()}</td>
                      <td className="px-4 py-3">
                        <span className={`rounded-full px-2 py-1 text-[10px] font-semibold ${coupon.isActive ? 'bg-emerald-50 text-emerald-700' : 'bg-slate-100 text-slate-600'}`}>
                          {coupon.isActive ? 'Active' : 'Paused'}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-right">
                        <Link to={`/admin/coupons?edit=${encodeURIComponent(coupon.id)}`} aria-label={`Edit ${coupon.code}`} className="inline-flex rounded-lg p-1.5 text-muted hover:bg-surface-alt hover:text-ink">
                          <FontAwesomeIcon icon={Icons.edit} className="h-3 w-3" />
                        </Link>
                      </td>
                    </tr>
                  )) : (
                    <tr><td colSpan={5} className="px-4 py-8 text-center text-muted">No promo codes yet. Create one to start an offer.</td></tr>
                  )}
                </tbody>
              </table>
            </div>
            <div className="border-t border-border px-4 py-3">
              <Link to="/admin/coupons" className="text-xs font-semibold text-quantum hover:underline">Manage all promo codes <span aria-hidden="true">→</span></Link>
            </div>
          </section>

          <section className="rounded-2xl border border-border bg-surface p-4 shadow-xs">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <h2 className="font-bold text-ink">Campaign banners</h2>
              <Link to="/admin/campaigns" className="text-xs font-semibold text-quantum hover:underline">Manage campaigns</Link>
            </div>
            {campaignBanners.length ? (
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 2xl:grid-cols-3">
                {campaignBanners.map((campaign) => (
                  <article key={campaign.id} className="overflow-hidden rounded-xl border border-border">
                    <div className="relative h-28 bg-surface-alt">
                      {campaign.desktopBanner || campaign.campaignImage ? (
                        <img src={campaign.desktopBanner || campaign.campaignImage} alt="" className="h-full w-full object-cover" />
                      ) : (
                        <div className="flex h-full items-center justify-center text-muted"><FontAwesomeIcon icon={Icons.image} /></div>
                      )}
                      <span className={`absolute left-2 top-2 rounded-full px-2 py-1 text-[10px] font-semibold ${campaign.status === 'Active' ? 'bg-emerald-50 text-emerald-700' : 'bg-surface text-slate-600'}`}>
                        {campaign.status}
                      </span>
                    </div>
                    <div className="p-3">
                      <h3 className="truncate text-sm font-bold text-ink">{campaign.name}</h3>
                      <p className="mt-1 truncate text-xs text-muted">{campaign.occasion} · {campaign.bannerPosition}</p>
                      <Link to={`/admin/campaigns?edit=${encodeURIComponent(campaign.id)}`} className="mt-3 inline-flex items-center gap-1 text-xs font-semibold text-quantum hover:underline">
                        <FontAwesomeIcon icon={Icons.edit} className="h-3 w-3" /> Edit offer
                      </Link>
                    </div>
                  </article>
                ))}
              </div>
            ) : (
              <div className="rounded-xl border border-dashed border-border px-4 py-8 text-center">
                <p className="text-sm font-semibold text-ink">No campaign banners yet</p>
                <p className="mt-1 text-xs text-muted">Create a campaign to publish a banner or offer page.</p>
                <Link to="/admin/campaigns?new=1" className="mt-3 inline-flex text-xs font-semibold text-quantum hover:underline">Create campaign</Link>
              </div>
            )}
          </section>
        </main>

        <aside className="flex flex-col gap-5">
          <section className="rounded-2xl border border-border bg-surface p-4 shadow-xs">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 className="font-bold text-ink">Flash deal</h2>
                <p className="mt-1 text-xs text-muted">Show the flash campaign on your homepage.</p>
              </div>
              <AdminSwitch
                label="Show flash deal on homepage"
                checked={flashCampaign?.status === 'Active' || flashCampaign?.status === 'Scheduled'}
                disabled={!flashCampaign || isSavingFlash}
                onChange={(checked) => void toggleFlashDeal(checked)}
              />
            </div>
            {flashCampaign ? (
              <>
                <p className="mt-3 truncate text-xs font-semibold text-ink">{flashCampaign.name}</p>
                {flashDiscount && (
                  <p className="mt-1 text-xs text-muted">
                    {flashDiscount.productItems.length} product{flashDiscount.productItems.length === 1 ? '' : 's'}
                    {' · '}
                    {flashDiscount.discountType === 'percentage' ? `${flashDiscount.discountValue}% off` : `${formatCurrency(flashDiscount.discountValue)} off`}
                  </p>
                )}
                <form onSubmit={saveFlashEndDate} className="mt-4">
                  <label htmlFor="flash-deal-end" className="mb-1 block text-xs font-semibold text-ink">Ends on</label>
                  <input
                    id="flash-deal-end"
                    type="datetime-local"
                    value={flashEndDraft}
                    onChange={(event) => setFlashEndDraft(event.target.value)}
                    className="w-full rounded-lg border border-border bg-surface px-2.5 py-2 text-xs text-ink focus:border-quantum focus:outline-none"
                  />
                  <div className="mt-3 grid grid-cols-4 gap-1.5" aria-label="Flash deal countdown">
                    {countdown.map(({ value, label }) => (
                      <div key={label} className="rounded-lg bg-[#0b1c3a] px-1 py-2 text-center text-white">
                        <span className="block font-mono text-sm font-bold">{String(value).padStart(2, '0')}</span>
                        <span className="block text-[9px] text-slate-300">{label}</span>
                      </div>
                    ))}
                  </div>
                  <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
                    <Link to={flashDiscount ? `/admin/discounts?edit=${encodeURIComponent(flashDiscount.id)}` : '/admin/discounts'} className="text-xs font-semibold text-quantum hover:underline">
                      Edit products
                    </Link>
                    <button type="submit" disabled={isSavingFlash || !flashEndDraft} className="btn-base rounded-lg bg-quantum px-3 py-2 text-xs font-semibold text-white disabled:opacity-50">
                      Save schedule
                    </button>
                  </div>
                </form>
              </>
            ) : (
              <div className="mt-4 rounded-xl border border-dashed border-border p-3 text-center">
                <p className="text-xs text-muted">No campaign is marked as a flash deal.</p>
                <Link to="/admin/campaigns?new=flash" className="mt-2 inline-flex text-xs font-semibold text-quantum hover:underline">Create flash deal</Link>
              </div>
            )}
          </section>

          <section className="rounded-2xl border border-border bg-surface p-4 shadow-xs">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 className="font-bold text-ink">Entry pop-up</h2>
                <p className="mt-1 text-xs text-muted">Manage the offer shown to store visitors.</p>
              </div>
              {entryPopup && (
                <AdminSwitch
                  label="Enable entry pop-up"
                  checked={popupEnabled}
                  disabled={isSavingPopup}
                  onChange={setPopupEnabled}
                />
              )}
            </div>
            {entryPopup ? (
              <form onSubmit={savePopup} className="mt-4 flex flex-col gap-3">
                <Field label="Heading" value={popupHeading} onChange={setPopupHeading} required />
                <div>
                  <label htmlFor="entry-popup-description" className="mb-1 block text-xs font-semibold text-ink">Description</label>
                  <textarea id="entry-popup-description" rows={2} value={popupDescription} onChange={(event) => setPopupDescription(event.target.value)} className="w-full resize-y rounded-lg border border-border bg-surface px-2.5 py-2 text-xs text-ink focus:border-quantum focus:outline-none" />
                </div>
                <Field label="Button label" value={popupButtonText} onChange={setPopupButtonText} required />
                <Field label="Link to" value={popupButtonLink} onChange={setPopupButtonLink} required />
                <label className="flex items-center gap-2 text-xs text-slate-700">
                  <input type="checkbox" checked={popupShowDontShowAgain} onChange={(event) => setPopupShowDontShowAgain(event.target.checked)} className="rounded border-border text-quantum focus:ring-quantum" />
                  Show “Don’t show again” option
                </label>
                <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                  <Link to="/admin/popups" className="text-xs font-semibold text-quantum hover:underline">Full pop-up settings</Link>
                  <button type="submit" disabled={isSavingPopup} className="btn-base rounded-lg bg-quantum px-3 py-2 text-xs font-semibold text-white disabled:opacity-50">
                    {isSavingPopup ? 'Saving…' : 'Save pop-up'}
                  </button>
                </div>
              </form>
            ) : (
              <div className="mt-4 rounded-xl border border-dashed border-border p-3 text-center">
                <p className="text-xs text-muted">No entry pop-up has been created.</p>
                <Link to="/admin/popups?new=entry" className="mt-2 inline-flex text-xs font-semibold text-quantum hover:underline">Create entry pop-up</Link>
              </div>
            )}
          </section>
        </aside>
      </div>
    </div>
  );
};

const MetricCard: React.FC<{ label: string; value: string; icon: typeof Icons.campaign }> = ({ label, value, icon }) => (
  <div className="flex items-center justify-between rounded-2xl border border-border bg-surface p-4 shadow-xs">
    <div>
      <p className="text-xs text-muted">{label}</p>
      <p className="mt-1 text-xl font-bold text-ink">{value}</p>
    </div>
    <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-quantum-soft text-quantum">
      <FontAwesomeIcon icon={icon} className="h-4 w-4" />
    </span>
  </div>
);

const Field: React.FC<{
  label: string;
  value: string;
  onChange: (value: string) => void;
  required?: boolean;
}> = ({ label, value, onChange, required }) => (
  <label className="block text-xs font-semibold text-ink">
    {label}
    <input
      type="text"
      value={value}
      required={required}
      onChange={(event) => onChange(event.target.value)}
      className="mt-1 w-full rounded-lg border border-border bg-surface px-2.5 py-2 text-xs font-normal text-ink focus:border-quantum focus:outline-none"
    />
  </label>
);

