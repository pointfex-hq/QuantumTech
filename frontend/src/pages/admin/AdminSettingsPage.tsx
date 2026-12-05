import React, { useEffect, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { settingsService } from '../../services/settingsService';
import { AdminActiveSession, AdminProfile, StorefrontBanner, StoreSettings } from '../../types';
import { setItem, STORAGE_KEYS } from '../../utilities/storage';
import {
  getAdminProfile,
  getAdminSessions,
  requestAdminEmailChange,
  revokeAdminSession,
  revokeOtherAdminSessions,
  updateAdminPassword,
  updateAdminProfile,
  updateAdminSecurity,
} from '../../services/backend';
import { useToast } from '../../context/ToastContext';
import { useAdminAuth } from '../../context/AdminAuthContext';
import { useLanguage } from '../../context/LanguageContext';
import { Icons } from '../../utilities/icons';
import { ImageUploadInput } from '../../components/ImageUploadInput';
import { AdminSwitch } from '../../components/AdminSwitch';
import heroBannerImg from '../../assets/brand/hero-banner.png';
import { compressImageFile, isValidImageFile } from '../../utilities/imageUtils';

type SettingsTab = 'store' | 'hero' | 'payment' | 'social' | 'profile' | 'notifications';
type StorefrontBannerListKey = 'heroSlides' | 'offerBanners';

const isValidBannerLink = (link: string) =>
  /^\/(?!\/)/.test(link.trim()) || /^https:\/\//i.test(link.trim());

const getSettingsTab = (value: string | null): SettingsTab => {
  switch (value) {
    case 'legal':
    case 'hero':
    case 'payment':
      return 'hero';
    case 'notifications':
      return 'notifications';
    case 'general':
    case 'social':
      return 'store';
    case 'account':
    case 'profile':
      return 'profile';
    default:
      return 'store';
  }
};

export const AdminSettingsPage: React.FC = () => {
  const { adminUser } = useAdminAuth();
  const { language, setLanguage, t } = useLanguage();
  const [settings, setSettings] = useState<StoreSettings>(() => settingsService.getSettings());
  const [searchParams] = useSearchParams();
  const requestedTab = searchParams.get('tab');
  const heroSlidesFileInputRef = useRef<HTMLInputElement>(null);

  // Admin Profile Fields
  const [adminName, setAdminName] = useState(adminUser?.name || 'Irfan Khan Shahil');
  const [profile, setProfile] = useState<AdminProfile | null>(null);
  const [profileImageUrl, setProfileImageUrl] = useState(adminUser?.profileImageUrl || '');
  const [sessions, setSessions] = useState<AdminActiveSession[]>([]);
  const [isProfileLoading, setIsProfileLoading] = useState(false);
  const [isProfileActionPending, setIsProfileActionPending] = useState(false);
  const [newEmail, setNewEmail] = useState('');
  const [emailCurrentPassword, setEmailCurrentPassword] = useState('');
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [securityPassword, setSecurityPassword] = useState('');
  const [twoFactorEnabled, setTwoFactorEnabled] = useState(false);
  const [newDeviceAlertsEnabled, setNewDeviceAlertsEnabled] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [isUploadingHeroSlides, setIsUploadingHeroSlides] = useState(false);
  const [activeTab, setActiveTab] = useState<SettingsTab>(() => getSettingsTab(requestedTab));

  const { showToast } = useToast();

  const handleHeroSlideFiles = async (fileList: FileList | null) => {
    if (!fileList?.length) return;
    setIsUploadingHeroSlides(true);
    const newSlides: StorefrontBanner[] = [];

    try {
      for (const file of Array.from(fileList)) {
        if (!isValidImageFile(file)) {
          showToast(`"${file.name}" is not a supported image format.`, 'error');
          continue;
        }
        try {
          newSlides.push({
            id: `banner-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
            imageUrl: await compressImageFile(file, 1200, 800, 0.85),
            link: '/shop',
            altText: file.name.replace(/\.[^.]+$/, '').replace(/[-_]+/g, ' '),
            enabled: true,
          });
        } catch (error) {
          showToast(
            `Failed to process "${file.name}": ${error instanceof Error ? error.message : 'Unknown error'}`,
            'error'
          );
        }
      }

      if (newSlides.length > 0) {
        setSettings((current) => {
          const heroSlides = [...(current.heroSlides || [])];
          let nextSlideIndex = 0;
          heroSlides.forEach((slide, index) => {
            if (slide.enabled && !slide.imageUrl.trim()) {
              const uploadedSlide = newSlides[nextSlideIndex];
              if (uploadedSlide) {
                heroSlides[index] = {
                  ...slide,
                  imageUrl: uploadedSlide.imageUrl,
                  altText: uploadedSlide.altText,
                };
                nextSlideIndex += 1;
              } else {
                heroSlides[index] = { ...slide, enabled: false };
              }
            }
          });
          return {
            ...current,
            heroSlides: [...heroSlides, ...newSlides.slice(nextSlideIndex)],
          };
        });
        showToast(
          `${newSlides.length} banner slide${newSlides.length === 1 ? '' : 's'} added. Save changes to publish.`,
          'success'
        );
      }
    } finally {
      setIsUploadingHeroSlides(false);
      if (heroSlidesFileInputRef.current) heroSlidesFileInputRef.current.value = '';
    }
  };

  const updateBanner = (
    field: StorefrontBannerListKey,
    bannerId: string,
    changes: Partial<StorefrontBanner>
  ) => {
    setSettings((current) => ({
      ...current,
      [field]: (current[field] || []).map((banner) =>
        banner.id === bannerId ? { ...banner, ...changes } : banner
      ),
    }));
  };

  const addBanner = (field: StorefrontBannerListKey) => {
    setSettings((current) => ({
      ...current,
      [field]: [
        ...(current[field] || []),
        {
          id: `banner-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
          imageUrl: '',
          link: '/shop',
          altText: '',
          enabled: true,
        },
      ],
    }));
  };

  const removeBanner = (field: StorefrontBannerListKey, bannerId: string) => {
    setSettings((current) => ({
      ...current,
      [field]: (current[field] || []).filter((banner) => banner.id !== bannerId),
    }));
  };

  const moveBanner = (field: StorefrontBannerListKey, index: number, direction: -1 | 1) => {
    setSettings((current) => {
      const banners = [...(current[field] || [])];
      const nextIndex = index + direction;
      if (nextIndex < 0 || nextIndex >= banners.length) return current;
      [banners[index], banners[nextIndex]] = [banners[nextIndex], banners[index]];
      return { ...current, [field]: banners };
    });
  };

  const renderBannerEditors = (
    field: StorefrontBannerListKey,
    title: string,
    description: string,
    imageAspect: 'banner' | 'video',
    maxItems?: number
  ) => {
    const banners = settings[field] || [];
    return (
      <section className="rounded-xl border border-border bg-surface-alt/40 p-4 sm:p-5">
        <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
          <div>
            <h3 className="title-3 font-bold text-ink">{title}</h3>
            <p className="caption-4 mt-1 text-muted">{description}</p>
          </div>
          <div className="flex flex-wrap gap-2">
            {field === 'heroSlides' && (
              <>
                <input
                  ref={heroSlidesFileInputRef}
                  type="file"
                  accept="image/*"
                  multiple
                  onChange={(event) => void handleHeroSlideFiles(event.currentTarget.files)}
                  className="hidden"
                />
                <button
                  type="button"
                  onClick={() => heroSlidesFileInputRef.current?.click()}
                  disabled={isUploadingHeroSlides}
                  className="inline-flex min-h-9 items-center gap-2 rounded-lg border border-border bg-surface px-3 py-2 text-xs font-semibold text-ink transition-colors hover:border-quantum disabled:cursor-wait disabled:opacity-60"
                >
                  <FontAwesomeIcon
                    icon={isUploadingHeroSlides ? Icons.spinner : Icons.upload}
                    className={`h-3 w-3 ${isUploadingHeroSlides ? 'animate-spin' : ''}`}
                  />
                  {isUploadingHeroSlides ? 'Processing…' : 'Upload multiple images'}
                </button>
              </>
            )}
            <button
              type="button"
              onClick={() => addBanner(field)}
              disabled={maxItems !== undefined && banners.length >= maxItems}
              className="inline-flex min-h-9 items-center gap-2 rounded-lg bg-quantum px-3 py-2 text-xs font-semibold text-white transition-colors hover:bg-quantum-hover disabled:cursor-not-allowed disabled:opacity-50"
            >
              <FontAwesomeIcon icon={Icons.plus} className="h-3 w-3" />
              Add banner
            </button>
          </div>
        </div>
        {banners.length === 0 ? (
          <p className="rounded-lg border border-dashed border-border px-4 py-6 text-center text-xs text-muted">
            No banners added yet. Add one to customize this part of the storefront.
          </p>
        ) : (
          <div className="flex flex-col gap-4">
            {banners.map((banner, index) => (
              <div key={banner.id} className="rounded-xl border border-border bg-surface p-4">
                <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                  <label className="inline-flex items-center gap-2 text-xs font-semibold text-ink">
                    <input
                      type="checkbox"
                      checked={banner.enabled}
                      onChange={(event) => updateBanner(field, banner.id, { enabled: event.target.checked })}
                      className="h-4 w-4 accent-quantum"
                    />
                    Banner {index + 1} enabled
                  </label>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => moveBanner(field, index, -1)}
                      disabled={index === 0}
                      className="rounded-md border border-border px-2.5 py-1.5 text-xs font-medium text-ink hover:border-quantum disabled:opacity-40"
                    >
                      Move up
                    </button>
                    <button
                      type="button"
                      onClick={() => moveBanner(field, index, 1)}
                      disabled={index === banners.length - 1}
                      className="rounded-md border border-border px-2.5 py-1.5 text-xs font-medium text-ink hover:border-quantum disabled:opacity-40"
                    >
                      Move down
                    </button>
                    <button
                      type="button"
                      onClick={() => removeBanner(field, banner.id)}
                      className="rounded-md border border-rose-200 px-2.5 py-1.5 text-xs font-semibold text-rose-600 hover:bg-rose-50"
                    >
                      Remove
                    </button>
                  </div>
                </div>
                <div className="grid gap-4 lg:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)]">
                  <ImageUploadInput
                    value={banner.imageUrl}
                    onChange={(imageUrl) => updateBanner(field, banner.id, { imageUrl })}
                    label={`Banner ${index + 1} image`}
                    aspectRatio={imageAspect}
                    maxWidth={1200}
                    maxHeight={800}
                    uploadMode="embedded"
                    helperText="Image is compressed in your browser and saved with store settings."
                  />
                  <div className="flex flex-col gap-3">
                    <div>
                      <label className="caption-4 mb-1 block font-semibold text-ink">
                        Click destination
                      </label>
                      <input
                        type="text"
                        value={banner.link}
                        onChange={(event) => updateBanner(field, banner.id, { link: event.target.value })}
                        placeholder="/shop or https://example.com"
                        className="w-full rounded-lg border border-border bg-surface px-3 py-2 text-xs text-ink outline-none focus:border-quantum"
                      />
                    </div>
                    <div>
                      <label className="caption-4 mb-1 block font-semibold text-ink">
                        Image description (accessibility)
                      </label>
                      <input
                        type="text"
                        value={banner.altText}
                        onChange={(event) => updateBanner(field, banner.id, { altText: event.target.value })}
                        placeholder="Describe this offer banner"
                        className="w-full rounded-lg border border-border bg-surface px-3 py-2 text-xs text-ink outline-none focus:border-quantum"
                      />
                    </div>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>
    );
  };

  useEffect(() => {
    setActiveTab(getSettingsTab(requestedTab));
  }, [requestedTab]);

  useEffect(() => {
    if (activeTab !== 'profile' || !adminUser) return;
    let isCurrent = true;
    const loadProfile = () => {
      setIsProfileLoading(true);
      Promise.all([getAdminProfile(), getAdminSessions()])
        .then(([nextProfile, nextSessions]) => {
          if (!isCurrent) return;
          setProfile(nextProfile);
          setAdminName(nextProfile.name);
          setProfileImageUrl(nextProfile.profileImageUrl || '');
          setTwoFactorEnabled(nextProfile.twoFactorEnabled);
          setNewDeviceAlertsEnabled(nextProfile.newDeviceAlertsEnabled);
          setSessions(nextSessions);
        })
        .catch((error: unknown) => {
          if (isCurrent) showToast(error instanceof Error ? error.message : 'Failed to load account security settings.', 'error');
        })
        .finally(() => {
          if (isCurrent) setIsProfileLoading(false);
        });
    };
    loadProfile();
    window.addEventListener('quantum_backend_sync_updated', loadProfile);
    return () => {
      isCurrent = false;
      window.removeEventListener('quantum_backend_sync_updated', loadProfile);
    };
  }, [activeTab, adminUser, showToast]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();

    if (activeTab === 'hero') {
      const incompleteBanner = [...(settings.heroSlides || []), ...(settings.offerBanners || [])]
        .some((banner) =>
          banner.enabled && (!banner.imageUrl.trim() || !isValidBannerLink(banner.link))
        );
      if (incompleteBanner) {
        showToast('Add an image and a valid destination (/path or https:// URL), or disable the banner before saving.', 'error');
        return;
      }
    }

    if ((activeTab === 'hero' || activeTab === 'payment')
      && (settings.deliveryChargeInsideDhaka < 0 || settings.deliveryChargeOutsideDhaka < 0)) {
      showToast('Delivery charges cannot be negative numbers.', 'error');
      return;
    }

    if ((activeTab === 'hero' || activeTab === 'payment') && (!settings.bKashNumber || !settings.nagadNumber)) {
      showToast('bKash and Nagad account numbers are required.', 'error');
      return;
    }

    setIsSaving(true);
    try {
      if (activeTab === 'profile') {
        if (!adminUser) throw new Error('Administrator session is unavailable. Please sign in again.');
        const updated = await updateAdminProfile({ name: adminName.trim(), profileImageUrl });
        setProfile(updated);
        setItem(STORAGE_KEYS.ADMIN_SESSION, {
          ...adminUser,
          name: updated.name,
          email: updated.email,
          profileImageUrl: updated.profileImageUrl || undefined,
          emailVerified: updated.emailVerified,
        });
        window.dispatchEvent(new Event('quantum_auth_updated'));
      } else {
        await settingsService.saveSettings(settings);
        setLanguage(settings.storefrontLanguage);
      }

      showToast(t.admin.settings.saveSuccess, 'success');
    } catch (error) {
      showToast(error instanceof Error ? error.message : 'Failed to save store settings.', 'error');
    } finally {
      setIsSaving(false);
    }
  };

  const handleEmailChangeRequest = async () => {
    if (!newEmail.trim() || !emailCurrentPassword) {
      showToast('Enter the new email address and your current password.', 'error');
      return;
    }
    setIsProfileActionPending(true);
    try {
      await requestAdminEmailChange({ newEmail: newEmail.trim(), currentPassword: emailCurrentPassword });
      setProfile((current) => current ? { ...current, pendingEmail: newEmail.trim() } : current);
      setNewEmail('');
      setEmailCurrentPassword('');
      showToast('Verification link sent. Check the new email address to finish the change.', 'success');
    } catch (error) {
      showToast(error instanceof Error ? error.message : 'Could not request an email change.', 'error');
    } finally {
      setIsProfileActionPending(false);
    }
  };

  const handlePasswordChange = async () => {
    const newPasswordBytes = new TextEncoder().encode(newPassword).length;
    if (!currentPassword || newPasswordBytes < 8 || newPasswordBytes > 72) {
      showToast('Use your current password and choose a new password between 8 and 72 bytes.', 'error');
      return;
    }
    if (newPassword !== confirmPassword) {
      showToast('The new passwords do not match.', 'error');
      return;
    }
    setIsProfileActionPending(true);
    try {
      await updateAdminPassword({ currentPassword, newPassword });
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      showToast('Password updated. Other active sessions have been signed out.', 'success');
      setSessions(await getAdminSessions());
    } catch (error) {
      showToast(error instanceof Error ? error.message : 'Could not update the password.', 'error');
    } finally {
      setIsProfileActionPending(false);
    }
  };

  const handleSecuritySave = async () => {
    if (!securityPassword) {
      showToast('Enter your current password to save security settings.', 'error');
      return;
    }
    setIsProfileActionPending(true);
    try {
      const updated = await updateAdminSecurity({
        currentPassword: securityPassword,
        twoFactorEnabled,
        newDeviceAlertsEnabled,
      });
      setProfile(updated);
      setSecurityPassword('');
      showToast('Security preferences saved.', 'success');
      setSessions(await getAdminSessions());
    } catch (error) {
      showToast(error instanceof Error ? error.message : 'Could not save security preferences.', 'error');
    } finally {
      setIsProfileActionPending(false);
    }
  };

  const handleRevokeSession = async (session: AdminActiveSession) => {
    if (session.current || !window.confirm(`Sign out this session (${session.deviceName})?`)) return;
    setIsProfileActionPending(true);
    try {
      await revokeAdminSession(session.id);
      setSessions(await getAdminSessions());
      showToast('Session revoked.', 'success');
    } catch (error) {
      showToast(error instanceof Error ? error.message : 'Could not revoke this session.', 'error');
    } finally {
      setIsProfileActionPending(false);
    }
  };

  const handleRevokeOtherSessions = async () => {
    if (!window.confirm('Sign out all other active sessions?')) return;
    setIsProfileActionPending(true);
    try {
      await revokeOtherAdminSessions();
      setSessions(await getAdminSessions());
      showToast('All other sessions have been signed out.', 'success');
    } catch (error) {
      showToast(error instanceof Error ? error.message : 'Could not revoke other sessions.', 'error');
    } finally {
      setIsProfileActionPending(false);
    }
  };

  return (
    <div className="max-w-5xl flex flex-col gap-6">
      {/* Top Header */}
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="heading-4 sm:heading-3 font-bold text-ink">Settings</h1>
          <p className="caption-2 text-muted mt-1">
            Store profile, account security, notifications and legal pages
          </p>
        </div>
        <button
          type="submit"
          form="admin-store-settings"
          disabled={isSaving || (activeTab === 'profile' && isProfileLoading)}
          className="btn-base bg-quantum text-white hover:bg-quantum-hover button-md shadow-sm font-semibold px-5 disabled:opacity-60"
        >
          <FontAwesomeIcon icon={isSaving ? Icons.spinner : Icons.check} className={`h-4 w-4 ${isSaving ? 'animate-spin' : ''}`} />
          <span>{isSaving ? 'Saving…' : 'Save changes'}</span>
        </button>
      </div>

      {/* Settings Navigation Tabs */}
      <div className="flex items-center gap-6 overflow-x-auto border-b border-border scrollbar-none">
        <button
          type="button"
          onClick={() => setActiveTab('store')}
          className={`border-b-2 px-1 pb-3 text-xs sm:text-sm font-semibold transition-all whitespace-nowrap ${
            activeTab === 'store'
              ? 'border-quantum text-quantum'
              : 'border-transparent text-muted hover:text-ink'
          }`}
        >
          General
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('profile')}
          className={`border-b-2 px-1 pb-3 text-xs sm:text-sm font-semibold transition-all whitespace-nowrap ${
            activeTab === 'profile'
              ? 'border-quantum text-quantum'
              : 'border-transparent text-muted hover:text-ink'
          }`}
        >
          Account &amp; security
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('notifications')}
          className={`border-b-2 px-1 pb-3 text-xs sm:text-sm font-semibold transition-all whitespace-nowrap ${
            activeTab === 'notifications'
              ? 'border-quantum text-quantum'
              : 'border-transparent text-muted hover:text-ink'
          }`}
        >
          Notifications
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('hero')}
          className={`border-b-2 px-1 pb-3 text-xs sm:text-sm font-semibold transition-all whitespace-nowrap ${
            activeTab === 'hero' || activeTab === 'payment'
              ? 'border-quantum text-quantum'
              : 'border-transparent text-muted hover:text-ink'
          }`}
        >
          Store &amp; legal
        </button>
      </div>

      {/* Settings Form */}
      <form id="admin-store-settings" onSubmit={handleSave} className="flex flex-col gap-6">
        {/* General store settings */}
        {activeTab === 'store' && (
          <div className="grid items-start gap-4 xl:grid-cols-[minmax(0,1.55fr)_minmax(270px,0.95fr)]">
            <div className="flex flex-col gap-4">
              <section className="rounded-2xl border border-border bg-surface p-5 shadow-xs sm:p-6">
                <h2 className="title-3 font-bold text-ink">Store profile</h2>
                <p className="caption-4 mt-1 text-muted">Public details customers see across your storefront.</p>

                <div className="my-4 flex flex-wrap items-center gap-3">
                  <div className="flex h-12 w-12 shrink-0 items-center justify-center overflow-hidden rounded-xl border border-border bg-slate-950 text-white">
                    {settings.storeLogoUrl ? (
                      <img src={settings.storeLogoUrl} alt={`${settings.storeName} logo`} className="h-full w-full object-contain" />
                    ) : (
                      <FontAwesomeIcon icon={Icons.store} className="h-5 w-5" />
                    )}
                  </div>
                  <div className="min-w-[150px] flex-1">
                    <label htmlFor="store-logo-url" className="caption-4 block font-semibold text-ink">Store logo</label>
                    <input
                      id="store-logo-url"
                      type="url"
                      value={settings.storeLogoUrl}
                      onChange={(event) => setSettings({ ...settings, storeLogoUrl: event.target.value })}
                      placeholder="Paste a secure image URL"
                      className="mt-1 w-full rounded-lg border border-border bg-surface px-3 py-2 text-xs text-ink outline-none focus:border-quantum"
                    />
                  </div>
                </div>

                <div className="grid gap-3 sm:grid-cols-2">
                  <div>
                    <label htmlFor="settings-store-name" className="caption-5 mb-1 block font-semibold text-ink">Store name</label>
                    <input
                      id="settings-store-name"
                      type="text"
                      value={settings.storeName}
                      onChange={(event) => setSettings({ ...settings, storeName: event.target.value })}
                      required
                      maxLength={100}
                      className="w-full rounded-lg border border-border bg-surface px-3 py-2 text-xs text-ink outline-none focus:border-quantum"
                    />
                  </div>
                  <div>
                    <label htmlFor="settings-support-email" className="caption-5 mb-1 block font-semibold text-ink">Support email</label>
                    <input
                      id="settings-support-email"
                      type="email"
                      value={settings.email}
                      onChange={(event) => setSettings({ ...settings, email: event.target.value })}
                      required
                      className="w-full rounded-lg border border-border bg-surface px-3 py-2 text-xs text-ink outline-none focus:border-quantum"
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <label htmlFor="settings-tagline" className="caption-5 mb-1 block font-semibold text-ink">Tagline</label>
                    <input
                      id="settings-tagline"
                      type="text"
                      value={settings.tagline}
                      onChange={(event) => setSettings({ ...settings, tagline: event.target.value })}
                      maxLength={180}
                      className="w-full rounded-lg border border-border bg-surface px-3 py-2 text-xs text-ink outline-none focus:border-quantum"
                    />
                  </div>
                  <div>
                    <label htmlFor="settings-phone" className="caption-5 mb-1 block font-semibold text-ink">Phone</label>
                    <input
                      id="settings-phone"
                      type="tel"
                      value={settings.phone}
                      onChange={(event) => setSettings({ ...settings, phone: event.target.value })}
                      className="w-full rounded-lg border border-border bg-surface px-3 py-2 text-xs text-ink outline-none focus:border-quantum"
                    />
                  </div>
                  <div>
                    <label htmlFor="settings-whatsapp" className="caption-5 mb-1 block font-semibold text-ink">WhatsApp</label>
                    <input
                      id="settings-whatsapp"
                      type="tel"
                      value={settings.whatsappNumber}
                      onChange={(event) => setSettings({ ...settings, whatsappNumber: event.target.value })}
                      className="w-full rounded-lg border border-border bg-surface px-3 py-2 text-xs text-ink outline-none focus:border-quantum"
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <label htmlFor="settings-address" className="caption-5 mb-1 block font-semibold text-ink">Address</label>
                    <input
                      id="settings-address"
                      type="text"
                      value={settings.address}
                      onChange={(event) => setSettings({ ...settings, address: event.target.value })}
                      className="w-full rounded-lg border border-border bg-surface px-3 py-2 text-xs text-ink outline-none focus:border-quantum"
                    />
                  </div>
                </div>
              </section>

              <section className="rounded-2xl border border-border bg-surface p-5 shadow-xs sm:p-6">
                <h2 className="title-3 font-bold text-ink">Localization</h2>
                <p className="caption-4 mt-1 text-muted">Regional defaults for the store and order references.</p>
                <div className="mt-4 grid gap-3 sm:grid-cols-2">
                  <div>
                    <label htmlFor="settings-currency" className="caption-5 mb-1 block font-semibold text-ink">Currency</label>
                    <select
                      id="settings-currency"
                      value={settings.currencyCode}
                      onChange={() => setSettings({ ...settings, currencyCode: 'BDT' })}
                      className="w-full rounded-lg border border-border bg-surface px-3 py-2 text-xs text-ink outline-none focus:border-quantum"
                    >
                      <option value="BDT">BDT — Taka</option>
                    </select>
                  </div>
                  <div>
                    <label htmlFor="settings-time-zone" className="caption-5 mb-1 block font-semibold text-ink">Time zone</label>
                    <select
                      id="settings-time-zone"
                      value={settings.timeZone}
                      onChange={(event) => setSettings({ ...settings, timeZone: event.target.value })}
                      className="w-full rounded-lg border border-border bg-surface px-3 py-2 text-xs text-ink outline-none focus:border-quantum"
                    >
                      <option value="Asia/Dhaka">Asia/Dhaka (GMT+6)</option>
                      <option value="UTC">UTC (GMT+0)</option>
                    </select>
                  </div>
                  <div>
                    <label htmlFor="settings-language" className="caption-5 mb-1 block font-semibold text-ink">Language</label>
                    <select
                      id="settings-language"
                      value={settings.storefrontLanguage}
                      onChange={(event) => setSettings({
                        ...settings,
                        storefrontLanguage: event.target.value === 'bn' ? 'bn' : 'en',
                      })}
                      className="w-full rounded-lg border border-border bg-surface px-3 py-2 text-xs text-ink outline-none focus:border-quantum"
                    >
                      <option value="en">English</option>
                      <option value="bn">বাংলা</option>
                    </select>
                  </div>
                  <div>
                    <label htmlFor="settings-order-prefix" className="caption-5 mb-1 block font-semibold text-ink">Order number prefix</label>
                    <input
                      id="settings-order-prefix"
                      type="text"
                      value={settings.orderNumberPrefix}
                      onChange={(event) => setSettings({ ...settings, orderNumberPrefix: event.target.value.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6) })}
                      required
                      maxLength={6}
                      pattern="[A-Za-z0-9]{1,6}"
                      className="w-full rounded-lg border border-border bg-surface px-3 py-2 text-xs text-ink outline-none focus:border-quantum"
                    />
                  </div>
                </div>
              </section>
            </div>

            <div className="flex flex-col gap-4">
              <section className="rounded-2xl border border-border bg-surface p-5 shadow-xs sm:p-6">
                <h2 className="title-3 font-bold text-ink">Store status</h2>
                <p className="caption-4 mt-1 text-muted">Control how customers can access and place orders.</p>
                <div className="mt-4 divide-y divide-border">
                  {([
                    ['storeOpen', 'Store is open', 'Customers can browse and place orders.'],
                    ['maintenanceMode', 'Maintenance mode', 'Temporarily pause checkout while you update the store.'],
                    ['guestCheckoutEnabled', 'Guest checkout allowed', 'Let customers order without creating an account.'],
                  ] as const).map(([key, title, description]) => {
                    const checked = settings[key];
                    return (
                      <div key={key} className="flex items-center justify-between gap-3 py-3 first:pt-0 last:pb-0">
                        <span className="min-w-0">
                          <span className="block text-xs font-semibold text-ink">{title}</span>
                          <span className="caption-5 mt-0.5 block text-muted">{description}</span>
                        </span>
                        <AdminSwitch
                          label={title}
                          checked={checked}
                          onChange={(value) => setSettings({ ...settings, [key]: value })}
                        />
                      </div>
                    );
                  })}
                </div>
              </section>

              <section className="rounded-2xl border border-border bg-surface p-5 shadow-xs sm:p-6">
                <h2 className="title-3 font-bold text-ink">Social links</h2>
                <div className="mt-4 space-y-3">
                  <div>
                    <label htmlFor="settings-facebook" className="caption-5 mb-1 block font-semibold text-ink">Facebook</label>
                    <input
                      id="settings-facebook"
                      type="url"
                      value={settings.facebookUrl}
                      onChange={(event) => setSettings({ ...settings, facebookUrl: event.target.value })}
                      placeholder="facebook.com/yourstore"
                      className="w-full rounded-lg border border-border bg-surface px-3 py-2 text-xs text-ink outline-none focus:border-quantum"
                    />
                  </div>
                  <div>
                    <label htmlFor="settings-instagram" className="caption-5 mb-1 block font-semibold text-ink">Instagram</label>
                    <input
                      id="settings-instagram"
                      type="url"
                      value={settings.instagramUrl}
                      onChange={(event) => setSettings({ ...settings, instagramUrl: event.target.value })}
                      placeholder="instagram.com/yourstore"
                      className="w-full rounded-lg border border-border bg-surface px-3 py-2 text-xs text-ink outline-none focus:border-quantum"
                    />
                  </div>
                  <div>
                    <label htmlFor="settings-messenger" className="caption-5 mb-1 block font-semibold text-ink">Messenger</label>
                    <input
                      id="settings-messenger"
                      type="url"
                      value={settings.messengerUrl}
                      onChange={(event) => setSettings({ ...settings, messengerUrl: event.target.value })}
                      placeholder="m.me/yourstore"
                      className="w-full rounded-lg border border-border bg-surface px-3 py-2 text-xs text-ink outline-none focus:border-quantum"
                    />
                  </div>
                </div>
              </section>
            </div>
          </div>
        )}

        {activeTab === 'notifications' && (
          <div className="grid items-start gap-4 xl:grid-cols-2">
            <section className="rounded-2xl border border-border bg-surface p-5 shadow-xs sm:p-6">
              <h2 className="title-3 font-bold text-ink">Email notifications</h2>
              <p className="caption-4 mt-1 text-muted">Choose where store alerts are sent and which events should be emailed.</p>
              <div className="mt-4 space-y-4">
                <div>
                  <label htmlFor="settings-owner-email" className="caption-5 mb-1 block font-semibold text-ink">Order alert email</label>
                  <input
                    id="settings-owner-email"
                    type="email"
                    value={settings.ownerNotificationEmail}
                    onChange={(event) => setSettings({ ...settings, ownerNotificationEmail: event.target.value })}
                    required
                    className="w-full rounded-lg border border-border bg-surface px-3 py-2 text-xs text-ink outline-none focus:border-quantum"
                  />
                </div>
                <div className="flex items-center justify-between gap-4 rounded-xl border border-border p-4">
                  <span>
                    <span className="block text-xs font-semibold text-ink">New review notifications</span>
                    <span className="caption-5 mt-1 block text-muted">Email the store owner when a customer submits a review.</span>
                  </span>
                  <AdminSwitch
                    label="New review notifications"
                    checked={Boolean(settings.reviewEmailAlerts)}
                    onChange={(checked) => setSettings({ ...settings, reviewEmailAlerts: checked })}
                  />
                </div>
              </div>
            </section>

            <section className="rounded-2xl border border-border bg-surface p-5 shadow-xs sm:p-6">
              <h2 className="title-3 font-bold text-ink">Review &amp; inventory alerts</h2>
              <p className="caption-4 mt-1 text-muted">Set review moderation defaults and the stock warning threshold.</p>
              <div className="mt-4 space-y-4">
                <div className="flex items-center justify-between gap-4 rounded-xl border border-border p-4">
                  <span>
                    <span className="block text-xs font-semibold text-ink">Require review approval</span>
                    <span className="caption-5 mt-1 block text-muted">Reviews stay private until an admin approves them.</span>
                  </span>
                  <AdminSwitch
                    label="Require review approval"
                    checked={Boolean(settings.reviewApprovalRequired)}
                    onChange={(checked) => setSettings({ ...settings, reviewApprovalRequired: checked })}
                  />
                </div>
                <div className="flex items-center justify-between gap-4 rounded-xl border border-border p-4">
                  <span>
                    <span className="block text-xs font-semibold text-ink">Verified purchases only</span>
                    <span className="caption-5 mt-1 block text-muted">Require a completed order before a customer can review.</span>
                  </span>
                  <AdminSwitch
                    label="Verified purchases only"
                    checked={Boolean(settings.reviewVerifiedPurchaseRequired)}
                    onChange={(checked) => setSettings({ ...settings, reviewVerifiedPurchaseRequired: checked })}
                  />
                </div>
                <div>
                  <label htmlFor="settings-low-stock-threshold" className="caption-5 mb-1 block font-semibold text-ink">Low-stock alert threshold</label>
                  <input
                    id="settings-low-stock-threshold"
                    type="number"
                    min="1"
                    max="9999"
                    value={settings.lowStockThreshold}
                    onChange={(event) => setSettings({ ...settings, lowStockThreshold: Number(event.target.value) || 1 })}
                    required
                    className="w-full rounded-lg border border-border bg-surface px-3 py-2 text-xs text-ink outline-none focus:border-quantum"
                  />
                </div>
              </div>
            </section>
          </div>
        )}

        {activeTab === 'hero' && (
          <section className="rounded-2xl border border-border bg-surface p-5 shadow-xs sm:p-6">
            <h2 className="title-3 font-bold text-ink">Store &amp; legal</h2>
            <p className="caption-4 mt-1 text-muted">Business hours and published customer policies.</p>
            <div className="mt-4 grid gap-4 md:grid-cols-[minmax(0,1fr)_minmax(280px,1fr)]">
              <div>
                <label htmlFor="settings-business-hours" className="caption-5 mb-1 block font-semibold text-ink">Business hours</label>
                <input
                  id="settings-business-hours"
                  type="text"
                  value={settings.businessHours}
                  onChange={(event) => setSettings({ ...settings, businessHours: event.target.value })}
                  required
                  className="w-full rounded-lg border border-border bg-surface px-3 py-2 text-xs text-ink outline-none focus:border-quantum"
                />
              </div>
              <div className="grid gap-2 sm:grid-cols-2">
                <a href="/policies/returns" className="rounded-xl border border-border px-3 py-3 text-xs font-semibold text-ink transition hover:border-quantum hover:text-quantum">
                  Returns &amp; refunds policy <span className="mt-1 block font-normal text-muted">Preview published policy</span>
                </a>
                <a href="/policies/privacy" className="rounded-xl border border-border px-3 py-3 text-xs font-semibold text-ink transition hover:border-quantum hover:text-quantum">
                  Privacy policy <span className="mt-1 block font-normal text-muted">Preview published policy</span>
                </a>
              </div>
            </div>
          </section>
        )}

        {/* Tab: Storefront Hero Section & Banner Customization */}
        {activeTab === 'hero' && (
          <div className="bg-surface rounded-2xl border border-border p-6 sm:p-8 shadow-xs flex flex-col gap-6 animate-fadeIn">
            {/* Header */}
            <div>
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <h2 className="title-2 font-bold text-ink mb-1 flex items-center gap-2">
                  <FontAwesomeIcon icon={Icons.image} className="h-4 w-4 text-quantum" />
                  <span>{language === 'bn' ? 'হিরো সেকশন ও স্টোরফ্রন্ট ব্যানার' : 'Hero Section & Storefront Banner'}</span>
                </h2>
                <span className="caption-3 px-2.5 py-0.5 rounded-full bg-quantum/10 text-quantum font-semibold w-fit">
                  {language === 'bn' ? 'স্টোরফ্রন্ট হোমপেজ' : 'Storefront Landing Page'}
                </span>
              </div>
              <p className="caption-3 text-muted">
                {language === 'bn'
                  ? 'হোমপেজের স্লাইডার ব্যানার, অফার কার্ড এবং পুরোনো হিরো কনটেন্ট এখানে পরিচালনা করুন।'
                  : 'Manage the homepage carousel slides, offer banners, and the existing hero content below.'}
              </p>
            </div>

            {renderBannerEditors(
              'heroSlides',
              language === 'bn' ? 'হিরো স্লাইডার ব্যানার' : 'Hero carousel slides',
              language === 'bn'
                ? 'একসাথে একাধিক ছবি আপলোড করুন অথবা আলাদা ব্যানার যোগ করুন। সক্রিয় স্লাইডগুলো প্রতি ৫ সেকেন্ডে পরিবর্তিত হবে।'
                : 'Upload several images at once or add banners individually. Enabled slides rotate every 5 seconds.',
              'banner'
            )}
            {renderBannerEditors(
              'offerBanners',
              language === 'bn' ? 'পাশের অফার ব্যানার (সর্বোচ্চ ২টি)' : 'Side offer banners (up to 2)',
              language === 'bn'
                ? 'হোমপেজের স্লাইডারের পাশে দেখানো হবে। খালি রাখলে সক্রিয় ক্যাম্পেইন দেখাবে।'
                : 'Shown beside the main carousel. Active campaign cards are used when no custom offer banner is enabled.',
              'video',
              2
            )}

            {/* Banner Image Upload & Controls */}
            <div className="p-4 sm:p-5 rounded-xl border border-border bg-surface-alt/40 flex flex-col gap-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div>
                  <h3 className="title-3 font-bold text-ink flex items-center gap-2">
                    <FontAwesomeIcon icon={Icons.camera} className="h-3.5 w-3.5 text-quantum" />
                    <span>{language === 'bn' ? 'পুরোনো হিরো ব্যানার (ফলব্যাক)' : 'Legacy hero banner fallback'}</span>
                  </h3>
                  <p className="caption-4 text-muted">
                    {language === 'bn'
                      ? 'কোনো স্লাইডার ব্যানার সক্রিয় না থাকলে এই হিরো কনটেন্ট দেখাবে।'
                      : 'This existing hero content is shown when no carousel slide is enabled.'}
                  </p>
                </div>
                {settings.heroBannerImage && (
                  <button
                    type="button"
                    onClick={() => setSettings({ ...settings, heroBannerImage: '' })}
                    className="px-3 py-1.5 text-xs font-semibold rounded-lg border border-border bg-surface hover:bg-surface-muted text-rose-500 flex items-center gap-1.5 transition-colors self-start sm:self-auto"
                  >
                    <FontAwesomeIcon icon={Icons.refresh} className="h-3 w-3" />
                    <span>{language === 'bn' ? 'ডিফল্ট ব্যানারে ফিরুন' : 'Reset to Default Banner'}</span>
                  </button>
                )}
              </div>

              <ImageUploadInput
                value={settings.heroBannerImage || ''}
                onChange={(url) => setSettings({ ...settings, heroBannerImage: url })}
                label={language === 'bn' ? 'ব্যানার ছবি আপলোড (Hero Banner)' : 'Hero Banner Image Upload'}
                placeholder="https://images.unsplash.com/... or upload local image"
                helperText={language === 'bn' ? 'ব্যানার ফাইল ড্রপ করুন বা আপলোড করুন (ব্রাউজারেই কম্প্রেস ও সেভ হবে)' : 'Select or drag & drop a banner (compressed in your browser and saved with settings)'}
                aspectRatio="video"
                maxWidth={1200}
                maxHeight={800}
                uploadMode="embedded"
              />

              {/* Banner Overlay Floating Texts */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-3 border-t border-border">
                <div>
                  <label className="caption-3 font-semibold text-ink block mb-1">
                    {language === 'bn' ? 'ব্যানার ওভারলে ব্যাজ (English)' : 'Banner Overlay Badge (English)'}
                  </label>
                  <input
                    type="text"
                    value={settings.heroBannerBadge || ''}
                    onChange={(e) => setSettings({ ...settings, heroBannerBadge: e.target.value })}
                    placeholder="100% Genuine Tech"
                    className="w-full rounded-xl border border-border p-2.5 text-xs text-ink focus:outline-none focus:border-quantum"
                  />
                </div>
                <div>
                  <label className="caption-3 font-semibold text-ink block mb-1">
                    {language === 'bn' ? 'ব্যানার ওভারলে ব্যাজ (বাংলা)' : 'Banner Overlay Badge (Bangla)'}
                  </label>
                  <input
                    type="text"
                    value={settings.heroBannerBadgeBn || ''}
                    onChange={(e) => setSettings({ ...settings, heroBannerBadgeBn: e.target.value })}
                    placeholder="১০০% জেনুইন টেক"
                    className="w-full rounded-xl border border-border p-2.5 text-xs text-ink focus:outline-none focus:border-quantum"
                  />
                </div>
                <div>
                  <label className="caption-3 font-semibold text-ink block mb-1">
                    {language === 'bn' ? 'ব্যানার ওভারলে ট্যাগলাইন (English)' : 'Banner Overlay Tagline (English)'}
                  </label>
                  <input
                    type="text"
                    value={settings.heroBannerTagline || ''}
                    onChange={(e) => setSettings({ ...settings, heroBannerTagline: e.target.value })}
                    placeholder="We find the tech so you do not have to."
                    className="w-full rounded-xl border border-border p-2.5 text-xs text-ink focus:outline-none focus:border-quantum"
                  />
                </div>
                <div>
                  <label className="caption-3 font-semibold text-ink block mb-1">
                    {language === 'bn' ? 'ব্যানার ওভারলে ট্যাগলাইন (বাংলা)' : 'Banner Overlay Tagline (Bangla)'}
                  </label>
                  <input
                    type="text"
                    value={settings.heroBannerTaglineBn || ''}
                    onChange={(e) => setSettings({ ...settings, heroBannerTaglineBn: e.target.value })}
                    placeholder="আপনার জন্য সেরা গ্যাজেট আমরাই বাছাই করি।"
                    className="w-full rounded-xl border border-border p-2.5 text-xs text-ink focus:outline-none focus:border-quantum"
                  />
                </div>
              </div>
            </div>

            {/* Headline & Subtitle Section */}
            <div className="p-4 sm:p-5 rounded-xl border border-border bg-surface-alt/40 flex flex-col gap-4">
              <div>
                <h3 className="title-3 font-bold text-ink flex items-center gap-2">
                  <FontAwesomeIcon icon={Icons.tag} className="h-3.5 w-3.5 text-quantum" />
                  <span>{language === 'bn' ? 'হিরো হেডলাইন ও বর্ণনা' : 'Hero Badge, Headings & Subtitle'}</span>
                </h3>
                <p className="caption-4 text-muted">
                  {language === 'bn'
                    ? 'ইংরেজি ও বাংলা উভয় ভাষার জন্য হিরো টেক্সট কাস্টমাইজ করুন।'
                    : 'Configure bilingual headline typography for both English and Bangla visitors.'}
                </p>
              </div>

              {/* Top Pill Badge */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="caption-3 font-semibold text-ink block mb-1">
                    Top Pill Badge (English)
                  </label>
                  <input
                    type="text"
                    value={settings.heroBadgeText || ''}
                    onChange={(e) => setSettings({ ...settings, heroBadgeText: e.target.value })}
                    placeholder="NEW ARRIVALS 2026"
                    className="w-full rounded-xl border border-border p-2.5 text-xs text-ink focus:outline-none focus:border-quantum"
                  />
                </div>
                <div>
                  <label className="caption-3 font-semibold text-ink block mb-1">
                    Top Pill Badge (Bangla)
                  </label>
                  <input
                    type="text"
                    value={settings.heroBadgeTextBn || ''}
                    onChange={(e) => setSettings({ ...settings, heroBadgeTextBn: e.target.value })}
                    placeholder="নতুন কালেকশন ২০২৬"
                    className="w-full rounded-xl border border-border p-2.5 text-xs text-ink focus:outline-none focus:border-quantum"
                  />
                </div>
              </div>

              {/* Title Line 1 */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="caption-3 font-semibold text-ink block mb-1">
                    Main Heading Line 1 (English)
                  </label>
                  <input
                    type="text"
                    value={settings.heroTitleLine1 || ''}
                    onChange={(e) => setSettings({ ...settings, heroTitleLine1: e.target.value })}
                    placeholder="Gear up."
                    className="w-full rounded-xl border border-border p-2.5 text-xs text-ink focus:outline-none focus:border-quantum"
                  />
                </div>
                <div>
                  <label className="caption-3 font-semibold text-ink block mb-1">
                    Main Heading Line 1 (Bangla)
                  </label>
                  <input
                    type="text"
                    value={settings.heroTitleLine1Bn || ''}
                    onChange={(e) => setSettings({ ...settings, heroTitleLine1Bn: e.target.value })}
                    placeholder="সেরা গ্যাজেট।"
                    className="w-full rounded-xl border border-border p-2.5 text-xs text-ink focus:outline-none focus:border-quantum"
                  />
                </div>
              </div>

              {/* Title Line 2 */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="caption-3 font-semibold text-ink block mb-1">
                    Main Heading Line 2 (English, Highlighted)
                  </label>
                  <input
                    type="text"
                    value={settings.heroTitleLine2 || ''}
                    onChange={(e) => setSettings({ ...settings, heroTitleLine2: e.target.value })}
                    placeholder="Charge fast."
                    className="w-full rounded-xl border border-border p-2.5 text-xs text-ink focus:outline-none focus:border-quantum"
                  />
                </div>
                <div>
                  <label className="caption-3 font-semibold text-ink block mb-1">
                    Main Heading Line 2 (Bangla, Highlighted)
                  </label>
                  <input
                    type="text"
                    value={settings.heroTitleLine2Bn || ''}
                    onChange={(e) => setSettings({ ...settings, heroTitleLine2Bn: e.target.value })}
                    placeholder="দ্রুত চার্জিং।"
                    className="w-full rounded-xl border border-border p-2.5 text-xs text-ink focus:outline-none focus:border-quantum"
                  />
                </div>
              </div>

              {/* Subtitle */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="caption-3 font-semibold text-ink block mb-1">
                    Hero Subtitle Description (English)
                  </label>
                  <textarea
                    rows={2}
                    value={settings.heroSubtitle || ''}
                    onChange={(e) => setSettings({ ...settings, heroSubtitle: e.target.value })}
                    placeholder="Quality verified tech accessories at honest prices. Cash on Delivery and fast nationwide delivery."
                    className="w-full rounded-xl border border-border p-2.5 text-xs text-ink focus:outline-none focus:border-quantum"
                  />
                </div>
                <div>
                  <label className="caption-3 font-semibold text-ink block mb-1">
                    Hero Subtitle Description (Bangla)
                  </label>
                  <textarea
                    rows={2}
                    value={settings.heroSubtitleBn || ''}
                    onChange={(e) => setSettings({ ...settings, heroSubtitleBn: e.target.value })}
                    placeholder="ন্যায্য মূল্যে কোয়ালিটি ভেরিফাইড টেক এক্সেসরিজ। ক্যাশ অন ডেলিভারি এবং দ্রুত সারাদেশে ডেলিভারি।"
                    className="w-full rounded-xl border border-border p-2.5 text-xs text-ink focus:outline-none focus:border-quantum"
                  />
                </div>
              </div>
            </div>

            {/* Call-to-Action Buttons */}
            <div className="p-4 sm:p-5 rounded-xl border border-border bg-surface-alt/40 flex flex-col gap-4">
              <div>
                <h3 className="title-3 font-bold text-ink flex items-center gap-2">
                  <FontAwesomeIcon icon={Icons.cart} className="h-3.5 w-3.5 text-quantum" />
                  <span>{language === 'bn' ? 'কল-টু-অ্যাকশন বাটন' : 'Hero Action Buttons (CTAs)'}</span>
                </h3>
                <p className="caption-4 text-muted">
                  {language === 'bn' ? 'বাটনের টেক্সট এবং গন্তব্য লিংক নির্ধারণ করুন।' : 'Configure button labels and destination page URLs.'}
                </p>
              </div>

              {/* Primary CTA */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div>
                  <label className="caption-3 font-semibold text-ink block mb-1">Primary Button Text (EN)</label>
                  <input
                    type="text"
                    value={settings.heroPrimaryCtaText || ''}
                    onChange={(e) => setSettings({ ...settings, heroPrimaryCtaText: e.target.value })}
                    placeholder="Shop Now"
                    className="w-full rounded-xl border border-border p-2.5 text-xs text-ink focus:outline-none focus:border-quantum"
                  />
                </div>
                <div>
                  <label className="caption-3 font-semibold text-ink block mb-1">Primary Button Text (BN)</label>
                  <input
                    type="text"
                    value={settings.heroPrimaryCtaTextBn || ''}
                    onChange={(e) => setSettings({ ...settings, heroPrimaryCtaTextBn: e.target.value })}
                    placeholder="শপ করুন"
                    className="w-full rounded-xl border border-border p-2.5 text-xs text-ink focus:outline-none focus:border-quantum"
                  />
                </div>
                <div>
                  <label className="caption-3 font-semibold text-ink block mb-1">Primary Button Route Link</label>
                  <input
                    type="text"
                    value={settings.heroPrimaryCtaLink || ''}
                    onChange={(e) => setSettings({ ...settings, heroPrimaryCtaLink: e.target.value })}
                    placeholder="/shop"
                    className="w-full rounded-xl border border-border p-2.5 text-xs text-ink focus:outline-none focus:border-quantum font-mono"
                  />
                </div>
              </div>

              {/* Secondary CTA */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div>
                  <label className="caption-3 font-semibold text-ink block mb-1">Secondary Button Text (EN)</label>
                  <input
                    type="text"
                    value={settings.heroSecondaryCtaText || ''}
                    onChange={(e) => setSettings({ ...settings, heroSecondaryCtaText: e.target.value })}
                    placeholder="Browse Categories"
                    className="w-full rounded-xl border border-border p-2.5 text-xs text-ink focus:outline-none focus:border-quantum"
                  />
                </div>
                <div>
                  <label className="caption-3 font-semibold text-ink block mb-1">Secondary Button Text (BN)</label>
                  <input
                    type="text"
                    value={settings.heroSecondaryCtaTextBn || ''}
                    onChange={(e) => setSettings({ ...settings, heroSecondaryCtaTextBn: e.target.value })}
                    placeholder="ক্যাটাগরি দেখুন"
                    className="w-full rounded-xl border border-border p-2.5 text-xs text-ink focus:outline-none focus:border-quantum"
                  />
                </div>
                <div>
                  <label className="caption-3 font-semibold text-ink block mb-1">Secondary Button Route Link</label>
                  <input
                    type="text"
                    value={settings.heroSecondaryCtaLink || ''}
                    onChange={(e) => setSettings({ ...settings, heroSecondaryCtaLink: e.target.value })}
                    placeholder="/shop"
                    className="w-full rounded-xl border border-border p-2.5 text-xs text-ink focus:outline-none focus:border-quantum font-mono"
                  />
                </div>
              </div>
            </div>

            {/* Social Proof & Rating Line */}
            <div className="p-4 sm:p-5 rounded-xl border border-border bg-surface-alt/40 flex flex-col gap-4">
              <div>
                <h3 className="title-3 font-bold text-ink flex items-center gap-2">
                  <FontAwesomeIcon icon={Icons.star} className="h-3.5 w-3.5 text-amber-500" />
                  <span>{language === 'bn' ? 'সোশ্যাল প্রুফ ও রেটিং বার' : 'Social Proof & Rating Strip'}</span>
                </h3>
                <p className="caption-4 text-muted">
                  {language === 'bn' ? 'হিরো সেকশনের নিচে ট্রাস্ট রেটিং ও ক্রেতার সংখ্যা প্রদর্শন করুন।' : 'Trust indicators and customer review metrics displayed below CTA buttons.'}
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div>
                  <label className="caption-3 font-semibold text-ink block mb-1">Rating Score</label>
                  <input
                    type="text"
                    value={settings.heroRatingScore || ''}
                    onChange={(e) => setSettings({ ...settings, heroRatingScore: e.target.value })}
                    placeholder="4.8 / 5 Rating"
                    className="w-full rounded-xl border border-border p-2.5 text-xs text-ink focus:outline-none focus:border-quantum"
                  />
                </div>
                <div>
                  <label className="caption-3 font-semibold text-ink block mb-1">Rating Subtext (EN)</label>
                  <input
                    type="text"
                    value={settings.heroRatingText || ''}
                    onChange={(e) => setSettings({ ...settings, heroRatingText: e.target.value })}
                    placeholder="from 2,500+ buyers across Bangladesh"
                    className="w-full rounded-xl border border-border p-2.5 text-xs text-ink focus:outline-none focus:border-quantum"
                  />
                </div>
                <div>
                  <label className="caption-3 font-semibold text-ink block mb-1">Rating Subtext (BN)</label>
                  <input
                    type="text"
                    value={settings.heroRatingTextBn || ''}
                    onChange={(e) => setSettings({ ...settings, heroRatingTextBn: e.target.value })}
                    placeholder="সারাদেশে ২,৫০০+ সন্তুষ্ট ক্রেতা"
                    className="w-full rounded-xl border border-border p-2.5 text-xs text-ink focus:outline-none focus:border-quantum"
                  />
                </div>
              </div>
            </div>

            {/* Interactive Live Preview */}
            <div className="p-4 sm:p-5 rounded-xl border border-quantum/30 bg-quantum/5 flex flex-col gap-3">
              <div className="flex items-center justify-between">
                <span className="caption-3 font-bold text-quantum uppercase tracking-wider flex items-center gap-1.5">
                  <FontAwesomeIcon icon={Icons.eye} className="h-3.5 w-3.5" />
                  <span>Live Storefront Preview</span>
                </span>
                <span className="caption-4 text-muted">Visualizing current hero configuration</span>
              </div>
              <div className="bg-surface rounded-xl border border-border p-4 sm:p-6 shadow-xs">
                <div className="grid grid-cols-1 md:grid-cols-12 gap-6 items-center">
                  <div className="md:col-span-7 flex flex-col items-start">
                    <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-quantum-soft text-quantum caption-4 font-semibold mb-2">
                      <FontAwesomeIcon icon={Icons.lightning} className="h-2.5 w-2.5" />
                      <span>{settings.heroBadgeText || 'NEW ARRIVALS 2026'}</span>
                    </div>
                    <h3 className="title-1 font-bold text-ink mb-2 leading-tight">
                      <span className="hero-gradient-text-light block">{settings.heroTitleLine1 || 'Gear up.'}</span>
                      <span className="text-quantum block">{settings.heroTitleLine2 || 'Charge fast.'}</span>
                    </h3>
                    <p className="caption-2 text-muted mb-4 max-w-md">
                      {settings.heroSubtitle || 'Quality verified tech accessories at honest prices.'}
                    </p>
                    <div className="flex items-center gap-2 mb-3">
                      <div className="px-4 py-2 rounded-lg bg-quantum text-white text-xs font-semibold flex items-center gap-1.5">
                        <FontAwesomeIcon icon={Icons.cart} className="h-3 w-3" />
                        <span>{settings.heroPrimaryCtaText || 'Shop Now'}</span>
                      </div>
                      <div className="px-3 py-2 rounded-lg border border-border bg-surface text-ink text-xs font-semibold flex items-center gap-1.5">
                        <FontAwesomeIcon icon={Icons.category} className="h-3 w-3 text-muted" />
                        <span>{settings.heroSecondaryCtaText || 'Browse Categories'}</span>
                      </div>
                    </div>
                    <div className="flex items-center gap-2 pt-2 border-t border-border w-full">
                      <div className="flex text-amber-400 text-2xs">
                        {[1, 2, 3, 4, 5].map((i) => (
                          <FontAwesomeIcon key={i} icon={Icons.star} className="h-2.5 w-2.5" />
                        ))}
                      </div>
                      <span className="caption-4 text-muted">
                        <strong className="text-ink font-semibold">{settings.heroRatingScore || '4.8 / 5 Rating'}</strong>{' '}
                        {settings.heroRatingText || 'from 2,500+ buyers across Bangladesh'}
                      </span>
                    </div>
                  </div>

                  <div className="md:col-span-5">
                    <div className="relative rounded-xl overflow-hidden border border-border bg-slate-900 dark:bg-[#181818] shadow-sm aspect-video">
                      <img
                        src={settings.heroBannerImage || heroBannerImg}
                        alt="Hero Preview"
                        className="w-full h-full object-cover"
                      />
                      <div className="absolute inset-0 bg-gradient-to-t from-slate-950/90 via-slate-950/35 to-transparent dark:from-[#121212]/95 dark:via-[#121212]/40 flex flex-col justify-end p-3">
                        <span className="caption-5 px-1.5 py-0.5 rounded bg-quantum text-white inline-block w-fit mb-0.5 font-semibold">
                          {settings.heroBannerBadge || '100% Genuine Tech'}
                        </span>
                        <p className="caption-2 text-white font-semibold">
                          {settings.heroBannerTagline || 'We find the tech so you do not have to.'}
                        </p>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Tab 2: Configurable Payment Numbers & Delivery Charges */}
        {activeTab === 'hero' && (
          <div className="bg-surface rounded-2xl border border-border p-6 sm:p-8 shadow-xs flex flex-col gap-6 animate-fadeIn">
            {/* Payment Numbers */}
            <div>
              <h2 className="title-2 font-bold text-ink mb-1 flex items-center gap-2">
                <FontAwesomeIcon icon={Icons.money} className="h-4 w-4 text-quantum" />
                <span>Configurable Mobile Payment Numbers</span>
              </h2>
              <p className="caption-4 text-muted mb-4">
                These numbers and instructions appear during customer guest checkout for bKash and Nagad payments.
              </p>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="caption-3 font-semibold text-ink block mb-1">bKash Account Number *</label>
                  <input
                    type="text"
                    value={settings.bKashNumber}
                    onChange={(e) => setSettings({ ...settings, bKashNumber: e.target.value })}
                    required
                    className="w-full rounded-xl border border-border p-2.5 text-xs text-ink focus:outline-none focus:border-quantum font-mono"
                  />
                  <span className="caption-5 text-muted mt-1 block">Account type: Personal (Send Money)</span>
                </div>

                <div>
                  <label className="caption-3 font-semibold text-ink block mb-1">Nagad Account Number *</label>
                  <input
                    type="text"
                    value={settings.nagadNumber}
                    onChange={(e) => setSettings({ ...settings, nagadNumber: e.target.value })}
                    required
                    className="w-full rounded-xl border border-border p-2.5 text-xs text-ink focus:outline-none focus:border-quantum font-mono"
                  />
                  <span className="caption-5 text-muted mt-1 block">Account type: Personal (Send Money)</span>
                </div>
              </div>
            </div>

            <hr className="border-border" />

            {/* Delivery Charges */}
            <div>
              <h2 className="title-2 font-bold text-ink mb-1 flex items-center gap-2">
                <FontAwesomeIcon icon={Icons.delivery} className="h-4 w-4 text-quantum" />
                <span>Delivery Charges (BDT)</span>
              </h2>
              <p className="caption-4 text-muted mb-4">
                Configurable sample delivery tariffs automatically applied at customer checkout.
              </p>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="caption-3 font-semibold text-ink block mb-1">Inside Dhaka Delivery Charge (BDT) *</label>
                  <div className="relative">
                    <input
                      type="number"
                      min="0"
                      value={settings.deliveryChargeInsideDhaka}
                      onChange={(e) =>
                        setSettings({
                          ...settings,
                          deliveryChargeInsideDhaka: parseInt(e.target.value, 10) || 0,
                        })
                      }
                      required
                      className="w-full rounded-xl border border-border p-2.5 text-xs text-ink focus:outline-none focus:border-quantum font-bold pr-8"
                    />
                    <span className="absolute right-3 top-2.5 text-xs text-muted font-bold">৳</span>
                  </div>
                  <span className="caption-5 text-muted mt-1 block">Standard turnaround: 24 to 48 hours</span>
                </div>

                <div>
                  <label className="caption-3 font-semibold text-ink block mb-1">Outside Dhaka Delivery Charge (BDT) *</label>
                  <div className="relative">
                    <input
                      type="number"
                      min="0"
                      value={settings.deliveryChargeOutsideDhaka}
                      onChange={(e) =>
                        setSettings({
                          ...settings,
                          deliveryChargeOutsideDhaka: parseInt(e.target.value, 10) || 0,
                        })
                      }
                      required
                      className="w-full rounded-xl border border-border p-2.5 text-xs text-ink focus:outline-none focus:border-quantum font-bold pr-8"
                    />
                    <span className="absolute right-3 top-2.5 text-xs text-muted font-bold">৳</span>
                  </div>
                  <span className="caption-5 text-muted mt-1 block">Nationwide turnaround: 2 to 4 business days</span>
                </div>
              </div>
            </div>

            <hr className="border-border" />

            {/* Thresholds & Alerts */}
            <div>
              <h3 className="title-3 font-bold text-ink mb-1 flex items-center gap-2">
                <FontAwesomeIcon icon={Icons.warning} className="h-3.5 w-3.5 text-quantum" />
                <span>Inventory Thresholds &amp; Owner Alerts</span>
              </h3>
              <p className="caption-4 text-muted mb-4">
                Immediate order notification recipient email and inventory safety thresholds.
              </p>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="caption-3 font-semibold text-ink block mb-1">Owner Alert Email (FR-28) *</label>
                  <input
                    type="email"
                    value={settings.ownerNotificationEmail}
                    onChange={(e) => setSettings({ ...settings, ownerNotificationEmail: e.target.value })}
                    required
                    className="w-full rounded-xl border border-border p-2.5 text-xs text-ink focus:outline-none focus:border-quantum"
                  />
                </div>

                <div>
                  <label className="caption-3 font-semibold text-ink block mb-1">Low-Stock Warning Threshold (Units) *</label>
                  <input
                    type="number"
                    min="1"
                    value={settings.lowStockThreshold}
                    onChange={(e) =>
                      setSettings({
                        ...settings,
                        lowStockThreshold: parseInt(e.target.value, 10) || 5,
                      })
                    }
                    required
                    className="w-full rounded-xl border border-border p-2.5 text-xs text-ink focus:outline-none focus:border-quantum"
                  />
                  <span className="caption-5 text-muted mt-1 block">Default: 5 units or fewer triggers low stock alert</span>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Tab 3: Social Media Links */}
        {activeTab === 'social' && (
          <div className="bg-surface rounded-2xl border border-border p-6 sm:p-8 shadow-xs flex flex-col gap-5 animate-fadeIn">
            <div>
              <h2 className="title-2 font-bold text-ink mb-1 flex items-center gap-2">
                <FontAwesomeIcon icon={Icons.share} className="h-4 w-4 text-quantum" />
                <span>Social Media &amp; Chat Channels</span>
              </h2>
              <p className="caption-3 text-muted">Links rendered in storefront header, footer, contact, and product inquiry buttons</p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="caption-3 font-semibold text-ink block mb-1 flex items-center gap-1.5">
                  <FontAwesomeIcon icon={Icons.facebook} className="h-3.5 w-3.5 text-blue-600" />
                  <span>Facebook Page URL</span>
                </label>
                <input
                  type="url"
                  value={settings.facebookUrl}
                  onChange={(e) => setSettings({ ...settings, facebookUrl: e.target.value })}
                  placeholder="https://facebook.com/..."
                  className="w-full rounded-xl border border-border p-2.5 text-xs text-ink focus:outline-none focus:border-quantum"
                />
              </div>

              <div>
                <label className="caption-3 font-semibold text-ink block mb-1 flex items-center gap-1.5">
                  <FontAwesomeIcon icon={Icons.instagram} className="h-3.5 w-3.5 text-pink-600" />
                  <span>Instagram Profile URL</span>
                </label>
                <input
                  type="url"
                  value={settings.instagramUrl}
                  onChange={(e) => setSettings({ ...settings, instagramUrl: e.target.value })}
                  placeholder="https://instagram.com/..."
                  className="w-full rounded-xl border border-border p-2.5 text-xs text-ink focus:outline-none focus:border-quantum"
                />
              </div>

              <div>
                <label className="caption-3 font-semibold text-ink block mb-1 flex items-center gap-1.5">
                  <FontAwesomeIcon icon={Icons.whatsapp} className="h-3.5 w-3.5 text-emerald-600" />
                  <span>WhatsApp Contact Phone Number</span>
                </label>
                <input
                  type="text"
                  value={settings.whatsappNumber}
                  onChange={(e) => setSettings({ ...settings, whatsappNumber: e.target.value })}
                  placeholder="+880 1712-345678"
                  className="w-full rounded-xl border border-border p-2.5 text-xs text-ink focus:outline-none focus:border-quantum font-mono"
                />
              </div>

              <div>
                <label className="caption-3 font-semibold text-ink block mb-1 flex items-center gap-1.5">
                  <FontAwesomeIcon icon={Icons.messenger} className="h-3.5 w-3.5 text-blue-500" />
                  <span>Facebook Messenger Link</span>
                </label>
                <input
                  type="url"
                  value={settings.messengerUrl}
                  onChange={(e) => setSettings({ ...settings, messengerUrl: e.target.value })}
                  placeholder="https://m.me/..."
                  className="w-full rounded-xl border border-border p-2.5 text-xs text-ink focus:outline-none focus:border-quantum"
                />
              </div>
            </div>
          </div>
        )}

        {/* Tab 4: Admin Profile Settings */}
        {activeTab === 'profile' && (
          <div className="flex flex-col gap-5 animate-fadeIn">
            {isProfileLoading ? (
              <div className="rounded-2xl border border-border bg-surface p-10 text-center text-sm text-muted">
                <FontAwesomeIcon icon={Icons.spinner} className="mr-2 animate-spin" />
                Loading account security…
              </div>
            ) : (
              <>
                <section className="rounded-2xl border border-border bg-surface p-5 shadow-xs sm:p-7">
                  <div className="mb-6 flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <h2 className="title-2 flex items-center gap-2 font-bold text-ink">
                        <FontAwesomeIcon icon={Icons.user} className="h-4 w-4 text-quantum" />
                        Account profile
                      </h2>
                      <p className="caption-3 mt-1 text-muted">Manage the personal details attached to your administrator account.</p>
                    </div>
                    <span className="rounded-full bg-emerald-50 px-3 py-1 text-xs font-semibold text-emerald-700">
                      {profile?.role || adminUser?.role || 'Administrator'}
                    </span>
                  </div>

                  <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.3fr)]">
                    <div className="min-w-0">
                      <ImageUploadInput
                        value={profileImageUrl}
                        onChange={setProfileImageUrl}
                        label="Profile photo"
                        helperText="Square JPG, PNG, or WEBP image"
                        aspectRatio="square"
                        maxWidth={512}
                        maxHeight={512}
                      />
                    </div>
                    <div className="grid content-start gap-4 sm:grid-cols-2">
                      <div className="sm:col-span-2">
                        <label htmlFor="admin-profile-name" className="caption-3 mb-1 block font-semibold text-ink">
                          Full name
                        </label>
                        <input
                          id="admin-profile-name"
                          type="text"
                          value={adminName}
                          onChange={(event) => setAdminName(event.target.value)}
                          required
                          maxLength={100}
                          className="w-full rounded-xl border border-border bg-surface p-3 text-sm text-ink outline-none focus:border-quantum"
                        />
                      </div>
                      <div className="sm:col-span-2">
                        <label className="caption-3 mb-1 block font-semibold text-ink">Sign-in email</label>
                        <div className="flex min-h-11 flex-wrap items-center justify-between gap-2 rounded-xl border border-border bg-surface-alt px-3 py-2">
                          <span className="min-w-0 break-all text-sm text-ink">{profile?.email || adminUser?.email}</span>
                          <span className={`inline-flex items-center gap-1 text-xs font-semibold ${profile?.emailVerified ? 'text-emerald-700' : 'text-amber-700'}`}>
                            <FontAwesomeIcon icon={profile?.emailVerified ? Icons.circleCheck : Icons.warning} />
                            {profile?.emailVerified ? 'Verified' : 'Not verified'}
                          </span>
                        </div>
                      </div>
                      <p className="caption-4 text-muted sm:col-span-2">
                        Save your name or photo here. Email changes require password confirmation and verification at the new address.
                      </p>
                    </div>
                  </div>
                </section>

                <section className="rounded-2xl border border-border bg-surface p-5 shadow-xs sm:p-7">
                  <div className="mb-5">
                    <h2 className="title-2 flex items-center gap-2 font-bold text-ink">
                      <FontAwesomeIcon icon={Icons.email} className="h-4 w-4 text-quantum" />
                      Change sign-in email
                    </h2>
                    <p className="caption-3 mt-1 text-muted">We’ll send a one-time verification link to the new address. Your current email stays active until confirmed.</p>
                  </div>
                  {profile?.pendingEmail && (
                    <p role="status" className="mb-4 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-800">
                      Verification pending for <strong className="break-all">{profile.pendingEmail}</strong>
                    </p>
                  )}
                  <div className="grid gap-4 sm:grid-cols-2">
                    <div>
                      <label htmlFor="admin-new-email" className="caption-3 mb-1 block font-semibold text-ink">New email address</label>
                      <input
                        id="admin-new-email"
                        type="email"
                        autoComplete="email"
                        value={newEmail}
                        onChange={(event) => setNewEmail(event.target.value)}
                        maxLength={254}
                        placeholder="you@example.com"
                        className="w-full rounded-xl border border-border bg-surface p-3 text-sm text-ink outline-none focus:border-quantum"
                      />
                    </div>
                    <div>
                      <label htmlFor="admin-email-current-password" className="caption-3 mb-1 block font-semibold text-ink">Current password</label>
                      <input
                        id="admin-email-current-password"
                        type="password"
                        autoComplete="current-password"
                        value={emailCurrentPassword}
                        onChange={(event) => setEmailCurrentPassword(event.target.value)}
                        maxLength={72}
                        className="w-full rounded-xl border border-border bg-surface p-3 text-sm text-ink outline-none focus:border-quantum"
                      />
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => void handleEmailChangeRequest()}
                    disabled={isProfileActionPending || isProfileLoading}
                    className="mt-4 rounded-xl bg-slate-900 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-slate-700 disabled:cursor-not-allowed disabled:opacity-60"
                  >
                    Send verification link
                  </button>
                </section>

                <section className="rounded-2xl border border-border bg-surface p-5 shadow-xs sm:p-7">
                  <div className="mb-5">
                    <h2 className="title-2 flex items-center gap-2 font-bold text-ink">
                      <FontAwesomeIcon icon={Icons.lock} className="h-4 w-4 text-quantum" />
                      Update password
                    </h2>
                    <p className="caption-3 mt-1 text-muted">Choose a unique password. Other signed-in devices will be logged out after it changes.</p>
                  </div>
                  <div className="grid gap-4 sm:grid-cols-3">
                    <div>
                      <label htmlFor="admin-current-password" className="caption-3 mb-1 block font-semibold text-ink">Current password</label>
                      <input
                        id="admin-current-password"
                        type="password"
                        autoComplete="current-password"
                        value={currentPassword}
                        onChange={(event) => setCurrentPassword(event.target.value)}
                        maxLength={72}
                        className="w-full rounded-xl border border-border bg-surface p-3 text-sm text-ink outline-none focus:border-quantum"
                      />
                    </div>
                    <div>
                      <label htmlFor="admin-new-password" className="caption-3 mb-1 block font-semibold text-ink">New password</label>
                      <input
                        id="admin-new-password"
                        type="password"
                        autoComplete="new-password"
                        value={newPassword}
                        onChange={(event) => setNewPassword(event.target.value)}
                        maxLength={72}
                        className="w-full rounded-xl border border-border bg-surface p-3 text-sm text-ink outline-none focus:border-quantum"
                      />
                    </div>
                    <div>
                      <label htmlFor="admin-confirm-password" className="caption-3 mb-1 block font-semibold text-ink">Confirm new password</label>
                      <input
                        id="admin-confirm-password"
                        type="password"
                        autoComplete="new-password"
                        value={confirmPassword}
                        onChange={(event) => setConfirmPassword(event.target.value)}
                        maxLength={72}
                        className="w-full rounded-xl border border-border bg-surface p-3 text-sm text-ink outline-none focus:border-quantum"
                      />
                    </div>
                  </div>
                  <p className="caption-4 mt-2 text-muted">Use at least 8 characters. Passwords may not exceed 72 UTF-8 bytes.</p>
                  <button
                    type="button"
                    onClick={() => void handlePasswordChange()}
                    disabled={isProfileActionPending || isProfileLoading}
                    className="mt-4 rounded-xl bg-slate-900 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-slate-700 disabled:cursor-not-allowed disabled:opacity-60"
                  >
                    Update password
                  </button>
                </section>

                <section className="rounded-2xl border border-border bg-surface p-5 shadow-xs sm:p-7">
                  <div className="mb-5">
                    <h2 className="title-2 flex items-center gap-2 font-bold text-ink">
                      <FontAwesomeIcon icon={Icons.shield} className="h-4 w-4 text-quantum" />
                      Sign-in security
                    </h2>
                    <p className="caption-3 mt-1 text-muted">Protect your account with an email code and notifications for unfamiliar devices.</p>
                  </div>
                  <div className="space-y-4">
                    <div className="flex items-start justify-between gap-4 rounded-xl border border-border p-4">
                      <span>
                        <span className="block text-sm font-semibold text-ink">Two-step sign-in</span>
                        <span className="caption-4 mt-1 block text-muted">Require a six-digit code sent to your verified email at every sign-in.</span>
                        {!profile?.emailVerified && (
                          <span className="caption-4 mt-1 block text-amber-700">Verify your email before enabling this option.</span>
                        )}
                      </span>
                      <AdminSwitch
                        label="Two-step sign-in"
                        checked={twoFactorEnabled}
                        disabled={!profile?.emailVerified || isProfileActionPending}
                        onChange={setTwoFactorEnabled}
                      />
                    </div>
                    <div className="flex items-start justify-between gap-4 rounded-xl border border-border p-4">
                      <span>
                        <span className="block text-sm font-semibold text-ink">New-device alerts</span>
                        <span className="caption-4 mt-1 block text-muted">Email an alert when this account is used from an unfamiliar browser or device.</span>
                      </span>
                      <AdminSwitch
                        label="New-device alerts"
                        checked={newDeviceAlertsEnabled}
                        disabled={isProfileActionPending}
                        onChange={setNewDeviceAlertsEnabled}
                      />
                    </div>
                    <div className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-end">
                      <div>
                        <label htmlFor="admin-security-password" className="caption-3 mb-1 block font-semibold text-ink">Confirm with current password</label>
                        <input
                          id="admin-security-password"
                          type="password"
                          autoComplete="current-password"
                          value={securityPassword}
                          onChange={(event) => setSecurityPassword(event.target.value)}
                          maxLength={72}
                          className="w-full rounded-xl border border-border bg-surface p-3 text-sm text-ink outline-none focus:border-quantum"
                        />
                      </div>
                      <button
                        type="button"
                        onClick={() => void handleSecuritySave()}
                        disabled={isProfileActionPending || isProfileLoading}
                        className="rounded-xl bg-slate-900 px-4 py-3 text-sm font-semibold text-white transition hover:bg-slate-700 disabled:cursor-not-allowed disabled:opacity-60"
                      >
                        Save security
                      </button>
                    </div>
                  </div>
                </section>

                <section className="rounded-2xl border border-border bg-surface p-5 shadow-xs sm:p-7">
                  <div className="mb-5 flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <h2 className="title-2 flex items-center gap-2 font-bold text-ink">
                        <FontAwesomeIcon icon={Icons.desktop} className="h-4 w-4 text-quantum" />
                        Active sessions
                      </h2>
                      <p className="caption-3 mt-1 text-muted">Review devices currently signed in to your administrator account.</p>
                    </div>
                    <button
                      type="button"
                      onClick={() => void handleRevokeOtherSessions()}
                      disabled={isProfileActionPending || sessions.filter((session) => !session.current).length === 0}
                      className="rounded-xl border border-border px-3 py-2 text-xs font-semibold text-ink transition hover:bg-surface-alt disabled:cursor-not-allowed disabled:opacity-50"
                    >
                      Sign out other sessions
                    </button>
                  </div>
                  {sessions.length === 0 ? (
                    <p className="rounded-xl bg-surface-alt p-4 text-sm text-muted">No active sessions found.</p>
                  ) : (
                    <ul className="divide-y divide-border">
                      {sessions.map((session) => (
                        <li key={session.id} className="flex flex-wrap items-center justify-between gap-3 py-4 first:pt-0 last:pb-0">
                          <div className="flex min-w-0 items-center gap-3">
                            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-quantum-soft text-quantum">
                              <FontAwesomeIcon icon={Icons.desktop} />
                            </span>
                            <div className="min-w-0">
                              <p className="text-sm font-semibold text-ink">{session.deviceName}</p>
                              <p className="caption-4 mt-0.5 text-muted">
                                {new Date(session.createdAt).toLocaleString()}
                                {session.current && <span className="ml-2 font-semibold text-emerald-700">This device</span>}
                              </p>
                            </div>
                          </div>
                          {!session.current && (
                            <button
                              type="button"
                              onClick={() => void handleRevokeSession(session)}
                              disabled={isProfileActionPending}
                              className="rounded-lg px-3 py-2 text-xs font-semibold text-red-600 transition hover:bg-red-50 disabled:opacity-50"
                            >
                              Sign out
                            </button>
                          )}
                        </li>
                      ))}
                    </ul>
                  )}
                </section>
              </>
            )}
          </div>
        )}

      </form>
    </div>
  );
};
