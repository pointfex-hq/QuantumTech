import React, { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { useLanguage } from '../context/LanguageContext';
import { Icons } from '../utilities/icons';
import { categoryService } from '../services/categoryService';
import { settingsService } from '../services/settingsService';
import logoIcon from '../assets/brand/logo-icon.png';
import pointfexLogo from '../assets/brand/pointfex.jpg';

export const Footer: React.FC = () => {
  const { language, t } = useLanguage();
  const [storeSettings, setStoreSettings] = useState(() => settingsService.getSettings());
  const [categories, setCategories] = useState(() => 
    categoryService.getCategories().filter(c => c.status === 'Visible')
  );

  useEffect(() => {
    const handleSync = () => setStoreSettings(settingsService.getSettings());
    const handleCatSync = () => setCategories(categoryService.getCategories().filter(c => c.status === 'Visible'));
    window.addEventListener('quantum_settings_updated', handleSync);
    window.addEventListener('quantum_categories_updated', handleCatSync);
    return () => {
      window.removeEventListener('quantum_settings_updated', handleSync);
      window.removeEventListener('quantum_categories_updated', handleCatSync);
    };
  }, []);

  const whatsappUrl = `https://wa.me/${storeSettings.whatsappNumber.replace(/[^0-9]/g, '')}`;

  return (
    <footer className="mt-0 border-t border-slate-800 bg-[#050B18] text-slate-300 dark:border-border dark:bg-[#050B18]">
      {/* Trust & Guarantee Highlights Bar */}
      <div className="border-b border-slate-800 bg-[#071B3E] py-6 dark:border-border dark:bg-[#071B3E] sm:py-8">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4 sm:gap-6">
            <div className="flex items-center gap-3.5">
              <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-quantum/15 dark:bg-quantum/25 text-quantum dark:text-sky-400 border border-quantum/20 dark:border-quantum/40 flex-shrink-0 shadow-xs">
                <FontAwesomeIcon icon={Icons.cod} className="h-5 w-5" />
              </div>
              <div className="min-w-0">
                <h4 className="title-4 text-white font-semibold text-xs sm:text-sm">{t.trust.codTitle}</h4>
                <p className="caption-4 text-slate-400 dark:text-slate-300 mt-0.5 leading-relaxed">{t.trust.codDesc}</p>
              </div>
            </div>

            <div className="flex items-center gap-3.5">
              <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-quantum/15 dark:bg-quantum/25 text-quantum dark:text-sky-400 border border-quantum/20 dark:border-quantum/40 flex-shrink-0 shadow-xs">
                <FontAwesomeIcon icon={Icons.delivery} className="h-5 w-5" />
              </div>
              <div className="min-w-0">
                <h4 className="title-4 text-white font-semibold text-xs sm:text-sm">{t.trust.deliveryTitle}</h4>
                <p className="caption-4 text-slate-400 dark:text-slate-300 mt-0.5 leading-relaxed">{t.trust.deliveryDesc}</p>
              </div>
            </div>

            <div className="flex items-center gap-3.5">
              <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-quantum/15 dark:bg-quantum/25 text-quantum dark:text-sky-400 border border-quantum/20 dark:border-quantum/40 flex-shrink-0 shadow-xs">
                <FontAwesomeIcon icon={Icons.returns} className="h-5 w-5" />
              </div>
              <div className="min-w-0">
                <h4 className="title-4 text-white font-semibold text-xs sm:text-sm">{t.trust.returnsTitle}</h4>
                <p className="caption-4 text-slate-400 dark:text-slate-300 mt-0.5 leading-relaxed">{t.trust.returnsDesc}</p>
              </div>
            </div>

            <div className="flex items-center gap-3.5">
              <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-quantum/15 dark:bg-quantum/25 text-quantum dark:text-sky-400 border border-quantum/20 dark:border-quantum/40 flex-shrink-0 shadow-xs">
                <FontAwesomeIcon icon={Icons.shield} className="h-5 w-5" />
              </div>
              <div className="min-w-0">
                <h4 className="title-4 text-white font-semibold text-xs sm:text-sm">{t.trust.verifiedTitle}</h4>
                <p className="caption-4 text-slate-400 dark:text-slate-300 mt-0.5 leading-relaxed">{t.trust.verifiedDesc}</p>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Main Footer Links Container */}
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-14">
        <div className="grid grid-cols-2 gap-x-5 gap-y-7 sm:gap-8 lg:grid-cols-12 lg:gap-10">
          
          {/* Brand Introduction */}
          <div className="col-span-2 flex flex-col gap-4 lg:col-span-3">
            <Link to="/" className="flex items-center gap-2.5">
              <img src={storeSettings.storeLogoUrl || logoIcon} alt={`${storeSettings.storeName} logo`} className="h-9 w-9 sm:h-10 sm:w-10 object-contain flex-shrink-0" />
              <span className="text-xl font-bold tracking-tight text-white">
                {storeSettings.storeName}
              </span>
            </Link>

            <p className="body-5 text-slate-400 leading-relaxed max-w-sm">
              {t.footer.aboutText}
            </p>

            {/* Social Links (Facebook, Instagram, WhatsApp, Messenger) */}
            <div className="flex items-center gap-2.5 mt-2">
              <a
                href={storeSettings.facebookUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="flex h-10 w-10 min-h-[44px] min-w-[44px] items-center justify-center rounded-lg bg-slate-800 text-slate-300 hover:bg-quantum hover:text-white transition-colors"
                aria-label="QuantumTech on Facebook"
              >
                <FontAwesomeIcon icon={Icons.facebook} className="h-4 w-4" />
              </a>

              <a
                href={storeSettings.instagramUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="flex h-10 w-10 min-h-[44px] min-w-[44px] items-center justify-center rounded-lg bg-slate-800 text-slate-300 hover:bg-quantum hover:text-white transition-colors"
                aria-label="QuantumTech on Instagram"
              >
                <FontAwesomeIcon icon={Icons.instagram} className="h-4 w-4" />
              </a>

              <a
                href={whatsappUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="flex h-10 w-10 min-h-[44px] min-w-[44px] items-center justify-center rounded-lg bg-slate-800 text-slate-300 hover:bg-emerald-600 hover:text-white transition-colors"
                aria-label="Chat on WhatsApp"
              >
                <FontAwesomeIcon icon={Icons.whatsapp} className="h-4 w-4" />
              </a>

              <a
                href={storeSettings.messengerUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="flex h-10 w-10 min-h-[44px] min-w-[44px] items-center justify-center rounded-lg bg-slate-800 text-slate-300 hover:bg-blue-600 hover:text-white transition-colors"
                aria-label="Chat on Facebook Messenger"
              >
                <FontAwesomeIcon icon={Icons.messenger} className="h-4 w-4" />
              </a>
            </div>
          </div>

          {/* Support Links */}
          <div className="min-w-0 flex flex-col gap-3 lg:col-span-2">
            <h4 className="title-4 text-white font-semibold uppercase tracking-wider text-xs">
              {language === 'bn' ? 'সহায়তা' : 'Support'}
            </h4>
            <ul className="flex flex-col gap-2 list-none p-0 m-0 text-sm">
              <li>
                <Link to="/track-order" className="text-slate-400 hover:text-white transition-colors">
                  {t.nav.trackOrder}
                </Link>
              </li>
              <li>
                <Link to="/policies/delivery" className="text-slate-400 hover:text-white transition-colors">
                  {language === 'bn' ? 'ডেলিভারি তথ্য' : 'Delivery Information'}
                </Link>
              </li>
              <li>
                <Link to="/policies/returns" className="text-slate-400 hover:text-white transition-colors">
                  {language === 'bn' ? 'রিটার্ন ও রিফান্ড' : 'Returns & Refunds'}
                </Link>
              </li>
              <li>
                <Link to="/contact" className="text-slate-400 hover:text-white transition-colors">
                  {language === 'bn' ? 'যোগাযোগ সহায়তা' : 'Contact Support'}
                </Link>
              </li>
            </ul>
          </div>

          {/* Shop Categories */}
          <div className="min-w-0 flex flex-col gap-3 lg:col-span-2">
            <h4 className="title-4 text-white font-semibold uppercase tracking-wider text-xs">
              {language === 'bn' ? 'শপ' : 'Shop'}
            </h4>
            <ul className="flex flex-col gap-2 list-none p-0 m-0 text-sm">
              <li>
                <Link to="/shop" className="text-slate-400 transition-colors hover:text-white">
                  {language === 'bn' ? 'সব পণ্য' : 'All Products'}
                </Link>
              </li>
              {categories.map((category) => (
                <li key={category.id}>
                  <Link
                    to={`/category/${category.slug}`}
                    className="text-slate-400 hover:text-white transition-colors"
                  >
                    {language === 'bn' ? category.nameBn : category.nameEn}
                  </Link>
                </li>
              ))}
            </ul>
          </div>

          {/* Company Links */}
          <div className="min-w-0 flex flex-col gap-3 lg:col-span-2">
            <h4 className="title-4 text-white font-semibold uppercase tracking-wider text-xs">
              {language === 'bn' ? 'কোম্পানি' : 'Company'}
            </h4>
            <ul className="flex flex-col gap-2 list-none p-0 m-0 text-sm">
              <li>
                <Link to="/about" className="text-slate-400 transition-colors hover:text-white">
                  {t.nav.about}
                </Link>
              </li>
              <li>
                <Link to="/contact" className="text-slate-400 transition-colors hover:text-white">
                  {t.nav.contact}
                </Link>
              </li>
              <li>
                <Link to="/policies" className="text-slate-400 transition-colors hover:text-white">
                  {language === 'bn' ? 'স্টোর নীতিমালা' : 'Store Policies'}
                </Link>
              </li>
              <li>
                <Link to="/admin" className="text-slate-400 transition-colors hover:text-white">
                  {language === 'bn' ? 'অ্যাডমিন পোর্টাল' : 'Admin Portal'}
                </Link>
              </li>
            </ul>
          </div>

          {/* Customer Support & Contact Info */}
          <div className="col-span-2 min-w-0 flex flex-col gap-3 lg:col-span-3">
            <h4 className="title-4 text-white font-semibold uppercase tracking-wider text-xs">
              {language === 'bn' ? 'যোগাযোগ' : 'Visit & Contact'}
            </h4>
            <div className="flex flex-col gap-3 text-xs text-slate-400">
              <div className="flex items-start gap-2.5">
                <FontAwesomeIcon icon={Icons.phone} className="h-3.5 w-3.5 text-quantum mt-0.5 flex-shrink-0" />
                <div className="min-w-0 break-words">
                  <span className="block font-medium text-slate-300">Hotline &amp; Ordering</span>
                  <a href={`tel:${storeSettings.phone}`} className="hover:text-white transition-colors">
                    {storeSettings.phone}
                  </a>
                </div>
              </div>

              <div className="flex items-start gap-2.5">
                <FontAwesomeIcon icon={Icons.email} className="h-3.5 w-3.5 text-quantum mt-0.5 flex-shrink-0" />
                <div className="min-w-0 break-words">
                  <span className="block font-medium text-slate-300">Customer Email</span>
                  <a href={`mailto:${storeSettings.email}`} className="hover:text-white transition-colors">
                    {storeSettings.email}
                  </a>
                </div>
              </div>

              <div className="flex items-start gap-2.5">
                <FontAwesomeIcon icon={Icons.clock} className="h-3.5 w-3.5 text-quantum mt-0.5 flex-shrink-0" />
                <div className="min-w-0 break-words">
                  <span className="block font-medium text-slate-300">Operating Hours</span>
                  <span>{storeSettings.businessHours}</span>
                </div>
              </div>

              <div className="flex items-start gap-2.5">
                <FontAwesomeIcon icon={Icons.location} className="h-3.5 w-3.5 text-quantum mt-0.5 flex-shrink-0" />
                <div className="min-w-0 break-words">
                  <span className="block font-medium text-slate-300">Store Address</span>
                  <span>{storeSettings.address}</span>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Payment methods and policies */}
        <div className="mt-10 border-t border-slate-800 pt-6 text-xs text-slate-500 sm:mt-14">
          <div className="flex flex-col items-center justify-between gap-4 lg:flex-row">
            <p className="text-center">
              © {new Date().getFullYear()} {storeSettings.storeName}. {t.footer.copyright}
            </p>
            <div className="flex flex-wrap items-center justify-center gap-2">
              <span className="mr-1">{language === 'bn' ? 'পেমেন্ট:' : 'We accept:'}</span>
              {[
                language === 'bn' ? 'ক্যাশ অন ডেলিভারি' : 'Cash on Delivery',
                'bKash',
                'Nagad',
              ].map((method) => (
                <span key={method} className="rounded border border-slate-700 px-2.5 py-1 font-semibold text-slate-300">
                  {method}
                </span>
              ))}
            </div>
          </div>

          <div className="mt-5 flex flex-col items-center justify-between gap-4 border-t border-slate-800 pt-4 sm:flex-row">
            <div className="flex flex-wrap items-center justify-center gap-x-4 gap-y-3">
              <span>{language === 'bn' ? 'নির্মাতা:' : 'Made by:'}</span>
              <a
                href="https://www.pointfex.com/"
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 font-semibold text-slate-200 transition-colors hover:text-white"
                aria-label="Visit Pointfex website"
              >
                <img src={pointfexLogo} alt="" className="h-6 w-6 rounded-full object-cover" />
                <span>Pointfex</span>
              </a>
            </div>

            <div className="flex flex-wrap items-center justify-center gap-x-4 gap-y-2 text-center sm:justify-end sm:gap-x-6 sm:text-right">
              <Link to="/policies/delivery" className="transition-colors hover:text-slate-300">
                {language === 'bn' ? 'ডেলিভারি পলিসি' : 'Delivery Policy'}
              </Link>
              <Link to="/policies/returns" className="transition-colors hover:text-slate-300">
                {language === 'bn' ? 'রিটার্ন ও রিফান্ড পলিসি' : 'Return & Refund Policy'}
              </Link>
              <Link to="/policies/privacy" className="transition-colors hover:text-slate-300">
                {language === 'bn' ? 'প্রাইভেসি পলিসি' : 'Privacy Policy'}
              </Link>
            </div>
          </div>
        </div>
      </div>
    </footer>
  );
};
