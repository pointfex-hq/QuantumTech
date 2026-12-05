import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { useLanguage } from '../context/LanguageContext';
import { ProductGrid } from '../components/ProductGrid';
import { CategoryCard } from '../components/CategoryCard';
import { TaglineReveal } from '../components/TaglineReveal';
import { CampaignCountdownTimer } from '../components/CampaignCountdownTimer';
import { Icons } from '../utilities/icons';
import { productService } from '../services/productService';
import { brandService } from '../services/brandService';
import { reviewService } from '../services/reviewService';
import { categoryService } from '../services/categoryService';
import { settingsService } from '../services/settingsService';
import { promotionService } from '../services/promotionService';
import { orderService } from '../services/orderService';
import { Campaign, Order, Product, Review, StorefrontBanner, StoreSettings } from '../types';
import heroBannerImg from '../assets/brand/hero-banner.png';

interface SectionHeadingProps {
  label?: string;
  title: string;
  description?: string;
  actionHref?: string;
  actionLabel?: string;
}

const SectionHeading: React.FC<SectionHeadingProps> = ({
  label,
  title,
  description,
  actionHref,
  actionLabel,
}) => (
  <div className="mb-5 flex flex-col gap-3 sm:mb-6 sm:flex-row sm:items-end sm:justify-between">
    <div>
      {label && (
        <span className="mb-1 inline-block text-[11px] font-bold uppercase tracking-[0.16em] text-quantum">
          {label}
        </span>
      )}
      <h2 className="text-xl font-bold tracking-tight text-ink sm:text-2xl">{title}</h2>
      {description && <p className="mt-1 text-sm text-muted">{description}</p>}
    </div>
    {actionHref && actionLabel && (
      <Link
        to={actionHref}
        className="inline-flex min-h-10 items-center gap-2 self-start text-sm font-semibold text-quantum transition-colors hover:text-quantum-hover sm:self-auto"
      >
        {actionLabel}
        <FontAwesomeIcon icon={Icons.arrowRight} className="h-3 w-3" />
      </Link>
    )}
  </div>
);

const campaignLink = (campaign: Campaign) =>
  campaign.landingPageSlug
    ? `/campaign/${campaign.landingPageSlug}`
    : campaign.customCtaLink || '/shop';

const StorefrontBannerLink: React.FC<{
  banner: StorefrontBanner;
  className: string;
  children: React.ReactNode;
}> = ({ banner, className, children }) => {
  const href = banner.link.trim() || '/shop';
  if (/^https:\/\//i.test(href)) {
    return (
      <a href={href} target="_blank" rel="noopener noreferrer" draggable={false} className={className}>
        {children}
      </a>
    );
  }
  return (
    <Link
      to={href.startsWith('/') && !href.startsWith('//') ? href : '/shop'}
      draggable={false}
      className={className}
    >
      {children}
    </Link>
  );
};

export const HomePage: React.FC = () => {
  const { language, t } = useLanguage();
  const [products, setProducts] = useState<Product[]>(() => productService.getProducts());
  const [storeBrands, setStoreBrands] = useState(() => brandService.getBrands());
  const [categories, setCategories] = useState(() =>
    categoryService.getCategories().filter((category) => category.status === 'Visible')
  );
  const [approvedReviews, setApprovedReviews] = useState<Review[]>(() =>
    reviewService.getApprovedReviews()
  );
  const [settings, setSettings] = useState<StoreSettings>(() => settingsService.getSettings());
  const [activeCampaigns, setActiveCampaigns] = useState<Campaign[]>(() =>
    promotionService.getActiveCampaigns()
  );
  const [orders, setOrders] = useState<Order[]>(() => orderService.getOrders());
  const [activeHeroSlideIndex, setActiveHeroSlideIndex] = useState(0);
  const heroPointerStart = useRef<{ x: number; y: number } | null>(null);
  const suppressHeroClick = useRef(false);

  useEffect(() => {
    const handleSync = () => {
      setProducts(productService.getProducts());
      setStoreBrands(brandService.getBrands());
      setCategories(categoryService.getCategories().filter((category) => category.status === 'Visible'));
      setApprovedReviews(reviewService.getApprovedReviews());
      setSettings(settingsService.getSettings());
      setActiveCampaigns(promotionService.getActiveCampaigns());
      setOrders(orderService.getOrders());
    };

    const events = [
      'quantum_products_updated',
      'quantum_brands_updated',
      'quantum_categories_updated',
      'quantum_reviews_updated',
      'quantum_settings_updated',
      'quantum_campaigns_updated',
      'quantum_discounts_updated',
      'quantum_orders_updated',
    ];
    events.forEach((event) => window.addEventListener(event, handleSync));
    return () => events.forEach((event) => window.removeEventListener(event, handleSync));
  }, []);

  const featuredCampaign = activeCampaigns.find((campaign) => campaign.bannerPosition === 'featured');
  const heroCampaign = activeCampaigns.find((campaign) => campaign.bannerPosition === 'hero');
  const leadCampaign = heroCampaign || featuredCampaign;
  const middleCampaign = activeCampaigns.find((campaign) => campaign.bannerPosition === 'middle');
  const heroSlides = (settings.heroSlides || []).filter(
    (banner) => banner.enabled && banner.imageUrl.trim()
  );
  const offerBanners = (settings.offerBanners || []).filter(
    (banner) => banner.enabled && banner.imageUrl.trim()
  ).slice(0, 2);
  const activeHeroSlide = heroSlides[activeHeroSlideIndex % Math.max(heroSlides.length, 1)];

  useEffect(() => {
    setActiveHeroSlideIndex(0);
    if (heroSlides.length < 2) {
      return;
    }
    const timer = window.setInterval(() => {
      setActiveHeroSlideIndex((index) => (index + 1) % heroSlides.length);
    }, 5000);
    return () => window.clearInterval(timer);
  }, [heroSlides.length]);

  const handleHeroPointerDown = (event: React.PointerEvent<HTMLDivElement>) => {
    if (heroSlides.length < 2 || (event.pointerType === 'mouse' && event.button !== 0)) return;
    heroPointerStart.current = { x: event.clientX, y: event.clientY };
    suppressHeroClick.current = false;
  };

  const handleHeroPointerUp = (event: React.PointerEvent<HTMLDivElement>) => {
    const start = heroPointerStart.current;
    heroPointerStart.current = null;
    if (!start || heroSlides.length < 2) return;

    const deltaX = event.clientX - start.x;
    const deltaY = event.clientY - start.y;
    if (Math.abs(deltaX) < 48 || Math.abs(deltaX) < Math.abs(deltaY)) return;

    const direction = deltaX < 0 ? 1 : -1;
    setActiveHeroSlideIndex((index) => (index + direction + heroSlides.length) % heroSlides.length);
    suppressHeroClick.current = true;
  };

  const newArrivals = useMemo(() => products.filter((product) => product.isNew).slice(0, 4), [products]);
  const featuredProducts = useMemo(() => {
    const featured = products.filter((product) => product.isFeatured);
    return (featured.length ? featured : products).slice(0, 4);
  }, [products]);
  const liveRating = approvedReviews.length
    ? Number(
        (approvedReviews.reduce((sum, review) => sum + review.rating, 0) / approvedReviews.length).toFixed(1)
      )
    : undefined;
  const ratingScore = liveRating === undefined
    ? settings.heroRatingScore || '4.8 / 5 Rating'
    : `${liveRating.toFixed(1)} / 5 Rating`;
  const ratingContext = liveRating === undefined
    ? language === 'bn'
      ? settings.heroRatingTextBn || settings.heroRatingText || 'সারাদেশে ২,৫০০+ সন্তুষ্ট ক্রেতা'
      : settings.heroRatingText || 'from 2,500+ buyers across Bangladesh'
    : language === 'bn'
      ? `${approvedReviews.length}টি অনুমোদিত রিভিউ`
      : `from ${approvedReviews.length} approved reviews`;

  const salesByProduct = useMemo(() => {
    const totals = new Map<string, number>();
    orders
      .filter((order) => order.status === 'Delivered')
      .forEach((order) =>
        order.items.forEach((item) =>
          totals.set(item.productId, (totals.get(item.productId) || 0) + item.quantity)
        )
      );
    return totals;
  }, [orders]);
  const hasSalesHistory = [...salesByProduct.values()].some((quantity) => quantity > 0);
  const bestSellers = useMemo(() => {
    if (!hasSalesHistory) return featuredProducts;
    return [...products]
      .sort(
        (a, b) =>
          (salesByProduct.get(b.id) || 0) - (salesByProduct.get(a.id) || 0) ||
          b.reviewsCount - a.reviewsCount ||
          b.rating - a.rating
      )
      .slice(0, 4);
  }, [featuredProducts, hasSalesHistory, products, salesByProduct]);

  const pricedProducts = useMemo(
    () =>
      products.map((product) => ({
        product,
        price: promotionService.calculateProductPrice(product),
      })),
    [activeCampaigns, products]
  );
  const discountedProducts = useMemo(
    () =>
      pricedProducts
        .filter(({ product, price }) => product.stock > 0 && price.discountAmount > 0)
        .sort((a, b) => b.price.discountPercent - a.price.discountPercent)
        .slice(0, 4)
        .map(({ product }) => product),
    [pricedProducts]
  );
  const dealEndDate =
    (middleCampaign?.showCountdown ? middleCampaign.endDate : undefined) ||
    pricedProducts.find(({ product, price }) => product.stock > 0 && price.countdownEnd)?.price.countdownEnd;

  const brands = useMemo(
    () => storeBrands
      .filter((brand) => brand.visible && brand.productCount > 0)
      .map((brand) => ({ name: brand.name, productCount: brand.productCount }))
      .slice(0, 6),
    [storeBrands, products]
  );

  const faqs = [
    {
      q: language === 'bn' ? 'ডেলিভারি পেতে কতদিন সময় লাগবে?' : 'How long does delivery take across Bangladesh?',
      a: language === 'bn'
        ? `ঢাকার ভিতরে সাধারণত ১ থেকে ২ কার্যদিবস (৳${settings.deliveryChargeInsideDhaka}) এবং ঢাকার বাইরে ২ থেকে ৪ কার্যদিবসের (৳${settings.deliveryChargeOutsideDhaka}) মধ্যে ডেলিভারি পৌঁছে দেওয়া হয়।`
        : `Orders inside Dhaka are typically delivered within 1-2 business days (৳${settings.deliveryChargeInsideDhaka}). Outside Dhaka delivery takes 2-4 business days (৳${settings.deliveryChargeOutsideDhaka}) via registered couriers.`,
    },
    {
      q: language === 'bn' ? 'ক্যাশ অন ডেলিভারিতে কি অর্ডার করা যাবে?' : 'Is Cash on Delivery supported?',
      a: language === 'bn'
        ? 'হ্যাঁ, সারাদেশে সম্পূর্ণ ক্যাশ অন ডেলিভারি সুবিধা রয়েছে। পণ্য হাতে পেয়ে চেক করে মূল্য পরিশোধ করতে পারবেন।'
        : 'Yes, Cash on Delivery is available nationwide across all districts. You only pay when your parcel is physically handed over at your doorstep.',
    },
    {
      q: language === 'bn' ? 'বিকাশ বা নগদে কীভাবে পেমেন্ট করব?' : 'How do I pay with bKash or Nagad?',
      a: language === 'bn'
        ? 'চেকআউটে বিকাশ বা নগদ নির্বাচন করলে আমাদের নম্বর দেখতে পাবেন। আপনার অ্যাপ থেকে সেন্ড মানি করে প্রাপ্ত TrxID ও নম্বর ইনপুট দিলেই অর্ডার সংরক্ষিত হবে।'
        : 'Select bKash or Nagad at checkout to view our account number. Send money from your personal app, then enter your sender number and Transaction ID (TrxID).',
    },
    {
      q: language === 'bn' ? 'পণ্য ত্রুটিপূর্ণ হলে কী করব?' : 'What is your return and warranty policy?',
      a: language === 'bn'
        ? 'আমরা ৭ দিনের সহজ রিপ্লেসমেন্ট ওয়ারেন্টি প্রদান করি। যেকোনো উৎপাদন ত্রুটির ক্ষেত্রে আমাদের সাথে যোগাযোগ করলে দ্রুত পরিবর্তন করে দেওয়া হয়।'
        : 'We offer a 7-day hassle-free replacement warranty for any manufacturing defect. Simply contact support with your order number for an immediate replacement.',
    },
    {
      q: language === 'bn' ? 'অর্ডার করতে কি অ্যাকাউন্ট খোলা বাধ্যতামূলক?' : 'Do I need an account to place an order?',
      a: language === 'bn'
        ? 'না! অ্যাকাউন্ট খোলার কোনো ঝামেলা নেই। শুধুমাত্র আপনার নাম, মোবাইল নম্বর এবং ঠিকানা দিয়ে ২ মিনিটের মধ্যেই গেস্ট চেকআউট সম্পন্ন করতে পারবেন।'
        : 'No account registration is needed! We support fast guest checkout where you simply enter your name, phone, and address in under 2 minutes.',
    },
    {
      q: language === 'bn' ? 'আমার অর্ডার কীভাবে ট্র্যাক করব?' : 'How do I track my active order?',
      a: language === 'bn'
        ? 'ওয়েবসাইটের "অর্ডার ট্র্যাক" পেজে গিয়ে আপনার অর্ডার নম্বর (যেমন: QT-261119-024) এবং নিবন্ধিত মোবাইল নম্বর দিলেই লাইভ স্ট্যাটাস দেখতে পাবেন।'
        : 'Visit our Track Order page, enter your order number (e.g. QT-261119-024) and your phone number to view live progress from Confirmed to Delivered.',
    },
  ];

  const heroHeadline =
    language === 'bn'
      ? settings.heroBannerTaglineBn || settings.heroBannerTagline || 'আপনার জন্য সেরা প্রযুক্তি খুঁজে দিই।'
      : settings.heroBannerTagline || 'We find the tech so you don’t have to.';
  const heroHighlightIndex = language === 'en'
    ? Math.max(
        heroHeadline.lastIndexOf('don’t have to.'),
        heroHeadline.lastIndexOf("don't have to.")
      )
    : -1;
  const heroTitleLines = language === 'bn'
    ? [settings.heroTitleLine1Bn || settings.heroTitleLine1, settings.heroTitleLine2Bn || settings.heroTitleLine2]
        .filter(Boolean)
        .join(' ')
    : [settings.heroTitleLine1, settings.heroTitleLine2].filter(Boolean).join(' ');
  const whatsappUrl = settings.whatsappNumber
    ? `https://wa.me/${settings.whatsappNumber.replace(/[^0-9]/g, '')}`
    : '';
  const bestSellerTitle = hasSalesHistory
    ? language === 'bn' ? 'সেরা বিক্রিত পণ্য' : 'Best Sellers'
    : t.catalog.featuredProducts;

  const promoCards = [
    {
      title: language === 'bn' ? 'সারাদেশে ডেলিভারি' : 'Nationwide Delivery',
      description: language === 'bn'
        ? `ঢাকায় ৳${settings.deliveryChargeInsideDhaka} · ঢাকার বাইরে ৳${settings.deliveryChargeOutsideDhaka}`
        : `Dhaka ৳${settings.deliveryChargeInsideDhaka} · Outside Dhaka ৳${settings.deliveryChargeOutsideDhaka}`,
      href: '/policies/delivery',
      icon: Icons.delivery,
      className: 'bg-quantum text-white',
    },
    {
      title: t.trust.codTitle,
      description: t.trust.codDesc,
      href: '/shop',
      icon: Icons.cod,
      className: 'bg-[#071B3E] text-white',
    },
    {
      title: language === 'bn' ? 'নতুন পণ্য' : 'New Arrivals',
      description: language === 'bn' ? 'সর্বশেষ প্রযুক্তির নতুন সংযোজন' : 'See what just landed in store.',
      href: '#new-arrivals',
      icon: Icons.lightning,
      className: 'bg-blue-50 text-[#071B3E] dark:bg-slate-800 dark:text-white',
    },
    {
      title: language === 'bn' ? 'অর্ডার ট্র্যাক করুন' : 'Track Your Order',
      description: language === 'bn' ? 'আপনার অর্ডারের বর্তমান অবস্থা দেখুন' : 'Check your latest order status.',
      href: '/track-order',
      icon: Icons.clock,
      className: 'bg-slate-900 text-white dark:bg-slate-800',
    },
  ];

  const adviceCards = [
    {
      title: language === 'bn' ? 'ক্রেতাদের রিভিউ' : 'Real Customer Reviews',
      description: language === 'bn' ? 'যাচাইকৃত ক্রেতাদের অভিজ্ঞতা দেখুন।' : 'Read feedback from verified customers.',
      href: '#customer-reviews',
      icon: Icons.star,
    },
    {
      title: language === 'bn' ? 'অর্ডার ও ডেলিভারি' : 'Order & Delivery Support',
      description: language === 'bn' ? 'অর্ডার ট্র্যাক করুন এবং সহায়তা নিন।' : 'Track a delivery or get help with an order.',
      href: '/track-order',
      icon: Icons.delivery,
    },
    {
      title: language === 'bn' ? 'আমাদের সম্পর্কে' : 'About QuantumTech',
      description: language === 'bn'
        ? 'আমাদের পণ্য যাচাইয়ের পদ্ধতি সম্পর্কে জানুন।'
        : 'Learn how we choose and verify our products.',
      href: '/about',
      icon: Icons.shield,
    },
  ];

  return (
    <div className="flex w-full flex-col overflow-hidden">
      <section className="bg-surface px-4 py-4 sm:px-6 sm:py-6 lg:px-8">
        <div className="mx-auto grid max-w-7xl grid-cols-1 gap-3 lg:grid-cols-[minmax(0,3.2fr)_minmax(260px,1fr)]">
          {activeHeroSlide ? (
            <div
              className="relative min-h-[260px] touch-pan-y select-none overflow-hidden rounded-2xl bg-surface-muted shadow-card sm:min-h-[330px] lg:min-h-[400px]"
              role="region"
              aria-roledescription="carousel"
              aria-label={language === 'bn' ? 'বিশেষ অফার ব্যানার' : 'Featured offer banners'}
              onPointerDown={handleHeroPointerDown}
              onPointerUp={handleHeroPointerUp}
              onPointerCancel={() => {
                heroPointerStart.current = null;
              }}
              onClickCapture={(event) => {
                if (!suppressHeroClick.current) return;
                event.preventDefault();
                event.stopPropagation();
                suppressHeroClick.current = false;
              }}
            >
              <StorefrontBannerLink
                banner={activeHeroSlide}
                className="absolute inset-0 block cursor-grab active:cursor-grabbing"
              >
                <img
                  src={activeHeroSlide.imageUrl}
                  alt={activeHeroSlide.altText || (language === 'bn' ? 'বিশেষ অফার' : 'Featured offer')}
                  className="h-full w-full object-cover"
                  draggable={false}
                  onDragStart={(event) => event.preventDefault()}
                />
              </StorefrontBannerLink>
              {heroSlides.length > 1 && (
                <div className="absolute inset-x-0 bottom-3 z-10 flex justify-center gap-2">
                  {heroSlides.map((slide, index) => (
                    <button
                      key={slide.id}
                      type="button"
                      aria-label={language === 'bn' ? `ব্যানার ${index + 1} দেখুন` : `Show banner ${index + 1}`}
                      aria-current={index === activeHeroSlideIndex ? 'true' : undefined}
                      onClick={() => setActiveHeroSlideIndex(index)}
                      className={`h-2.5 rounded-full transition-all ${
                        index === activeHeroSlideIndex
                          ? 'w-7 bg-quantum'
                          : 'w-2.5 bg-white/80 hover:bg-white'
                      }`}
                    />
                  ))}
                </div>
              )}
            </div>
          ) : (
          <div className="relative flex min-h-[300px] items-center overflow-hidden rounded-2xl bg-[#071B3E] p-5 text-white shadow-card sm:min-h-[330px] sm:p-8 lg:p-10">
            <img
              src={settings.heroBannerImage || heroBannerImg}
              alt=""
              aria-hidden="true"
              className="pointer-events-none absolute inset-y-0 right-0 hidden h-full w-3/5 object-cover opacity-25 lg:block"
              loading="eager"
            />
            <div className="pointer-events-none absolute inset-0 bg-gradient-to-r from-[#071B3E] via-[#071B3E]/95 to-[#071B3E]/55" />
            <div className="relative z-10 max-w-2xl">
              <span className="inline-flex items-center gap-2 rounded-full border border-blue-300/20 bg-blue-400/10 px-3 py-1 text-[11px] font-bold uppercase tracking-[0.14em] text-blue-200">
                <FontAwesomeIcon icon={Icons.lightning} className="h-3 w-3" />
                {language === 'bn'
                  ? settings.heroBadgeTextBn || settings.heroBadgeText || t.hero.badge
                  : settings.heroBadgeText || t.hero.badge}
              </span>
              <h1 className="mt-4 max-w-[16ch] text-3xl font-extrabold leading-[1.08] tracking-tight text-white sm:text-4xl lg:text-5xl">
                {heroHighlightIndex >= 0 ? (
                  <>
                    {heroHeadline.slice(0, heroHighlightIndex)}
                    <span className="text-blue-400">
                      {heroHeadline.slice(heroHighlightIndex)}
                    </span>
                  </>
                ) : heroHeadline}
              </h1>
              {heroTitleLines && (
                <p className="mt-2 text-sm font-semibold text-blue-300 sm:text-base">
                  {heroTitleLines}
                </p>
              )}
              <p className="mt-3 max-w-xl text-sm leading-relaxed text-slate-300 sm:text-base">
                {language === 'bn'
                  ? settings.heroSubtitleBn || settings.heroSubtitle || t.hero.subtitle
                  : settings.heroSubtitle || t.hero.subtitle}
              </p>
              <div className="mt-5 flex flex-col gap-2.5 xs:flex-row">
                <Link
                  to={settings.heroPrimaryCtaLink || '/shop'}
                  className="inline-flex min-h-11 items-center justify-center gap-2 rounded-lg bg-quantum px-5 py-2.5 text-sm font-bold text-white transition-colors hover:bg-quantum-hover"
                >
                  <FontAwesomeIcon icon={Icons.cart} className="h-3.5 w-3.5" />
                  {language === 'bn'
                    ? settings.heroPrimaryCtaTextBn || settings.heroPrimaryCtaText || t.hero.shopNow
                    : settings.heroPrimaryCtaText || t.hero.shopNow}
                </Link>
                <Link
                  to={settings.heroSecondaryCtaLink || '/shop'}
                  className="inline-flex min-h-11 items-center justify-center gap-2 rounded-lg border border-slate-500/60 bg-white/5 px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-white/10"
                >
                  <FontAwesomeIcon icon={Icons.category} className="h-3.5 w-3.5" />
                  {language === 'bn'
                    ? settings.heroSecondaryCtaTextBn || settings.heroSecondaryCtaText || t.hero.browseCategories
                    : settings.heroSecondaryCtaText || t.hero.browseCategories}
                </Link>
              </div>
              <div className="mt-5 flex flex-wrap items-center gap-2.5 border-t border-white/10 pt-4 text-xs text-slate-300">
                <span className="flex items-center gap-0.5 text-amber-400" aria-label={`${liveRating ?? 5} out of 5 stars`}>
                  {Array.from({ length: liveRating === undefined ? 5 : Math.round(liveRating) }, (_, index) => (
                    <FontAwesomeIcon key={index} icon={Icons.star} className="h-3 w-3" />
                  ))}
                </span>
                <strong className="text-white">{ratingScore}</strong>
                <span>{ratingContext}</span>
              </div>
            </div>
            <span className="absolute bottom-4 right-4 hidden rounded-md bg-quantum px-2.5 py-1 text-[10px] font-bold text-white lg:inline-flex">
              {language === 'bn'
                ? settings.heroBannerBadgeBn || settings.heroBannerBadge || '১০০% জেনুইন টেক'
                : settings.heroBannerBadge || '100% Genuine Tech'}
            </span>
          </div>
          )}

          <div className="grid grid-cols-2 gap-3 lg:grid-cols-1">
            {offerBanners[0] ? (
              <StorefrontBannerLink
                banner={offerBanners[0]}
                className="group relative block min-h-32 overflow-hidden rounded-2xl bg-surface-muted sm:min-h-36"
              >
                <img
                  src={offerBanners[0].imageUrl}
                  alt={offerBanners[0].altText || (language === 'bn' ? 'বিশেষ অফার' : 'Featured offer')}
                  className="absolute inset-0 h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.02]"
                  loading="lazy"
                />
              </StorefrontBannerLink>
            ) : leadCampaign ? (
              <Link
                to={campaignLink(leadCampaign)}
                className="group relative flex min-h-32 flex-col justify-between overflow-hidden rounded-2xl bg-quantum p-4 text-white transition-colors hover:bg-quantum-hover sm:min-h-36 sm:p-5"
              >
                {leadCampaign.campaignImage && (
                  <>
                    <img src={leadCampaign.campaignImage} alt="" className="absolute inset-0 h-full w-full object-cover opacity-20" />
                    <span className="absolute inset-0 rounded-2xl bg-gradient-to-br from-quantum/60 to-[#071B3E]/70" />
                  </>
                )}
                <span className="relative z-10 text-[10px] font-bold uppercase tracking-[0.14em] text-blue-100">
                  {leadCampaign.badgeText || (language === 'bn' ? 'বিশেষ অফার' : 'Featured Offer')}
                </span>
                <span className="relative z-10">
                  <span className="line-clamp-2 block text-base font-bold sm:text-lg">
                    {language === 'bn' && leadCampaign.nameBn ? leadCampaign.nameBn : leadCampaign.name}
                  </span>
                  <span className="mt-1 line-clamp-2 block text-xs text-blue-100">
                    {language === 'bn' && leadCampaign.descriptionBn
                      ? leadCampaign.descriptionBn
                      : leadCampaign.description}
                  </span>
                </span>
                <span className="relative z-10 mt-3 inline-flex items-center gap-2 self-end text-xs font-semibold text-blue-100">
                  {leadCampaign.customCtaText || (language === 'bn' ? 'সব অফার দেখুন' : 'Shop Eid Offers')}
                  <FontAwesomeIcon icon={Icons.arrowRight} className="h-3 w-3 transition-transform group-hover:translate-x-1" />
                </span>
              </Link>
            ) : (
              <Link
                to="/policies/delivery"
                className="group flex min-h-32 flex-col justify-between rounded-2xl bg-quantum p-4 text-white transition-colors hover:bg-quantum-hover sm:min-h-36 sm:p-5"
              >
                <span className="text-[10px] font-bold uppercase tracking-[0.14em] text-blue-100">
                  {language === 'bn' ? 'সারাদেশে ডেলিভারি' : 'Nationwide Delivery'}
                </span>
                <span>
                  <span className="block text-base font-bold sm:text-lg">
                    {language === 'bn' ? 'দ্রুত ও নির্ভরযোগ্য' : 'Fast & Reliable'}
                  </span>
                  <span className="mt-1 block text-xs text-blue-100">
                    {language === 'bn'
                      ? `ঢাকায় ৳${settings.deliveryChargeInsideDhaka} থেকে`
                      : `From ৳${settings.deliveryChargeInsideDhaka} inside Dhaka`}
                  </span>
                </span>
                <FontAwesomeIcon icon={Icons.arrowRight} className="relative z-10 mt-3 h-3 w-3 self-end transition-transform group-hover:translate-x-1" />
              </Link>
            )}

            {offerBanners[1] ? (
              <StorefrontBannerLink
                banner={offerBanners[1]}
                className="group relative block min-h-32 overflow-hidden rounded-2xl bg-surface-muted sm:min-h-36"
              >
                <img
                  src={offerBanners[1].imageUrl}
                  alt={offerBanners[1].altText || (language === 'bn' ? 'বিশেষ অফার' : 'Featured offer')}
                  className="absolute inset-0 h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.02]"
                  loading="lazy"
                />
              </StorefrontBannerLink>
            ) : middleCampaign ? (
              <Link
                to={campaignLink(middleCampaign)}
                className="group relative flex min-h-32 flex-col justify-between overflow-hidden rounded-2xl bg-[#0B2554] p-4 text-white transition-colors hover:bg-[#12366F] sm:min-h-36 sm:p-5"
              >
                {middleCampaign.campaignImage && (
                  <>
                    <img src={middleCampaign.campaignImage} alt="" className="absolute inset-0 h-full w-full object-cover opacity-20" />
                    <span className="absolute inset-0 rounded-2xl bg-gradient-to-br from-[#0B2554]/60 to-[#071B3E]/80" />
                  </>
                )}
                <span className="relative z-10 text-[10px] font-bold uppercase tracking-[0.14em] text-blue-200">
                  {middleCampaign.badgeText || (language === 'bn' ? 'বিশেষ ডিল' : 'Limited-time Deal')}
                </span>
                <span className="relative z-10">
                  <span className="line-clamp-2 block text-base font-bold sm:text-lg">
                    {language === 'bn' && middleCampaign.nameBn ? middleCampaign.nameBn : middleCampaign.name}
                  </span>
                  <span className="mt-1 line-clamp-2 block text-xs text-slate-300">
                    {language === 'bn' && middleCampaign.descriptionBn
                      ? middleCampaign.descriptionBn
                      : middleCampaign.description}
                  </span>
                </span>
                <span className="relative z-10 mt-3 inline-flex items-center gap-2 self-end text-xs font-semibold text-blue-100">
                  {middleCampaign.customCtaText || (language === 'bn' ? 'ডিল দেখুন' : 'Explore Deal')}
                  <FontAwesomeIcon icon={Icons.arrowRight} className="h-3 w-3 transition-transform group-hover:translate-x-1" />
                </span>
              </Link>
            ) : (
              <Link
                to="/shop"
                className="group flex min-h-32 flex-col justify-between rounded-2xl bg-[#0B2554] p-4 text-white transition-colors hover:bg-[#12366F] sm:min-h-36 sm:p-5"
              >
                <span className="text-[10px] font-bold uppercase tracking-[0.14em] text-blue-200">
                  {language === 'bn' ? 'নিরাপদ পেমেন্ট' : 'Easy Checkout'}
                </span>
                <span>
                  <span className="block text-base font-bold sm:text-lg">{t.trust.codTitle}</span>
                  <span className="mt-1 line-clamp-2 block text-xs text-slate-300">{t.trust.codDesc}</span>
                </span>
                <FontAwesomeIcon icon={Icons.arrowRight} className="mt-3 h-3 w-3 self-end transition-transform group-hover:translate-x-1" />
              </Link>
            )}
          </div>
        </div>
      </section>

      <section className="border-y border-border bg-surface py-3">
        <div className="mx-auto grid max-w-7xl grid-cols-2 gap-3 px-4 sm:px-6 md:grid-cols-4 lg:px-8">
          {[
            { icon: Icons.cod, title: t.trust.codTitle, description: t.trust.codDesc },
            { icon: Icons.delivery, title: t.trust.deliveryTitle, description: t.trust.deliveryDesc },
            { icon: Icons.returns, title: t.trust.returnsTitle, description: t.trust.returnsDesc },
            { icon: Icons.shield, title: t.trust.verifiedTitle, description: t.trust.verifiedDesc },
          ].map((item) => (
            <div key={item.title} className="flex min-w-0 items-center gap-2.5 py-1">
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-quantum-soft text-quantum">
                <FontAwesomeIcon icon={item.icon} className="h-4 w-4" />
              </span>
              <span className="min-w-0">
                <strong className="block truncate text-xs font-bold text-ink">{item.title}</strong>
                <span className="line-clamp-1 block text-[10px] text-muted">{item.description}</span>
              </span>
            </div>
          ))}
        </div>
      </section>

      <section id="flash-deals" className="bg-surface px-4 py-6 sm:px-6 sm:py-8 lg:px-8">
        <div className="mx-auto max-w-7xl rounded-2xl bg-[#071B3E] p-4 text-white sm:p-6">
          <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <span className="text-[10px] font-bold uppercase tracking-[0.16em] text-blue-300">
                {discountedProducts.length
                  ? language === 'bn' ? 'সীমিত সময়ের অফার' : 'Limited-time offers'
                  : language === 'bn' ? 'জনপ্রিয় পছন্দ' : 'Customer favourites'}
              </span>
              <h2 className="mt-1 text-xl font-bold sm:text-2xl">
                {discountedProducts.length
                  ? language === 'bn' ? 'ফ্ল্যাশ ডিল' : 'Flash Deals'
                  : language === 'bn' ? 'জনপ্রিয় পণ্য' : 'Popular Picks'}
              </h2>
            </div>
            <div className="flex flex-wrap items-center gap-3">
              {dealEndDate && (
                <CampaignCountdownTimer
                  targetDate={dealEndDate}
                  label={language === 'bn' ? 'অফার শেষ:' : 'Deal ends:'}
                  className="rounded-lg bg-white p-2 text-ink"
                />
              )}
              <Link
                to="/shop"
                className="inline-flex min-h-10 items-center gap-2 rounded-lg border border-white/20 px-3 py-2 text-xs font-semibold text-white transition-colors hover:bg-white/10"
              >
                {t.catalog.viewAll}
                <FontAwesomeIcon icon={Icons.arrowRight} className="h-3 w-3" />
              </Link>
            </div>
          </div>
          <div className="rounded-xl bg-surface p-3 sm:p-4">
            <ProductGrid
              products={discountedProducts.length ? discountedProducts : featuredProducts}
              emptyTitle={language === 'bn' ? 'এখন কোনো পণ্য নেই' : 'No featured products yet'}
              emptyDescription={language === 'bn'
                ? 'নতুন পণ্য যোগ হলে এখানে দেখা যাবে।'
                : 'New products and offers will appear here when available.'}
            />
          </div>
        </div>
      </section>

      <section className="bg-surface px-4 pb-6 sm:px-6 lg:px-8">
        <div className="mx-auto grid max-w-7xl grid-cols-2 gap-3 sm:grid-cols-4">
          {promoCards.map((card) => (
            <Link
              key={card.title}
              to={card.href}
              className={`group flex min-h-24 items-center gap-3 rounded-xl p-3 transition-transform hover:-translate-y-0.5 sm:min-h-28 sm:p-4 ${card.className}`}
            >
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-white/15">
                <FontAwesomeIcon icon={card.icon} className="h-4 w-4" />
              </span>
              <span className="min-w-0">
                <strong className="block text-xs font-bold sm:text-sm">{card.title}</strong>
                <span className="mt-1 line-clamp-2 block text-[10px] opacity-80 sm:text-xs">
                  {card.description}
                </span>
              </span>
            </Link>
          ))}
        </div>
      </section>

      <section id="new-arrivals" className="border-t border-border bg-surface-alt px-4 py-8 sm:px-6 sm:py-10 lg:px-8">
        <div className="mx-auto max-w-7xl">
          <SectionHeading
            label={language === 'bn' ? 'নতুন এসেছে' : 'Just Landed'}
            title={t.catalog.newArrivals}
            description={language === 'bn' ? 'সর্বশেষ প্রযুক্তির নতুন সংযোজন' : 'The latest additions to our collection.'}
            actionHref="/shop"
            actionLabel={t.catalog.viewAll}
          />
          <ProductGrid
            products={newArrivals}
            emptyTitle={language === 'bn' ? 'নতুন পণ্য শীঘ্রই আসছে' : 'New arrivals coming soon'}
            emptyDescription={language === 'bn'
              ? 'নতুন পণ্য যোগ হলে এই বিভাগটি আপডেট হবে।'
              : 'This section will update when new products are added.'}
          />
        </div>
      </section>

      <section id="best-sellers" className="border-t border-border bg-surface px-4 py-8 sm:px-6 sm:py-10 lg:px-8">
        <div className="mx-auto max-w-7xl">
          <SectionHeading
            label={hasSalesHistory ? (language === 'bn' ? 'ক্রেতাদের পছন্দ' : 'Customer Favourites') : (language === 'bn' ? 'বিশেষভাবে বাছাই করা' : 'Top Rated Picks')}
            title={bestSellerTitle}
            description={hasSalesHistory
              ? (language === 'bn' ? 'ডেলিভার হওয়া অর্ডারের ভিত্তিতে সাজানো' : 'Ranked from delivered orders.')
              : (language === 'bn' ? 'আমাদের নির্বাচিত ও জনপ্রিয় পণ্য' : 'Products selected by our team for your everyday setup.')}
            actionHref="/shop"
            actionLabel={t.catalog.viewAll}
          />
          <ProductGrid
            products={bestSellers}
            emptyTitle={language === 'bn' ? 'জনপ্রিয় পণ্য শীঘ্রই আসছে' : 'Popular picks coming soon'}
            emptyDescription={language === 'bn'
              ? 'পণ্য ডেলিভারি শুরু হলে এই তালিকা তৈরি হবে।'
              : 'This list will build as products are delivered to customers.'}
          />
        </div>
      </section>

      <section id="shop-by-category" className="border-t border-border bg-surface-alt px-4 py-8 sm:px-6 sm:py-10 lg:px-8">
        <div className="mx-auto max-w-7xl">
          <SectionHeading
            label={language === 'bn' ? 'সহজে খুঁজুন' : 'Find your gear'}
            title={language === 'bn' ? 'ক্যাটাগরি অনুযায়ী কিনুন' : 'Shop by Category'}
            description={language === 'bn' ? 'আপনার প্রয়োজনীয় এক্সেসরিজ ক্যাটাগরি বেছে নিন' : 'Browse verified accessories by category.'}
            actionHref="/shop"
            actionLabel={t.catalog.viewAll}
          />
          {categories.length ? (
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
              {categories.slice(0, 8).map((category) => (
                <CategoryCard key={category.id} category={category} />
              ))}
            </div>
          ) : (
            <p className="rounded-xl border border-dashed border-border bg-surface p-5 text-sm text-muted">
              {language === 'bn' ? 'ক্যাটাগরি শীঘ্রই যোগ করা হবে।' : 'Categories will appear here when available.'}
            </p>
          )}
        </div>
      </section>

      {brands.length > 0 && (
        <section id="shop-by-brand" className="border-t border-border bg-surface px-4 py-8 sm:px-6 sm:py-10 lg:px-8">
          <div className="mx-auto max-w-7xl">
            <SectionHeading
              label={language === 'bn' ? 'অফিসিয়াল ব্র্যান্ড' : 'Explore manufacturers'}
              title={language === 'bn' ? 'ব্র্যান্ড অনুযায়ী কিনুন' : 'Shop by Brand'}
              description={language === 'bn' ? 'আপনার পছন্দের ব্র্যান্ড খুঁজে নিন।' : 'Explore products from your favorite brands.'}
            />
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
              {brands.map((brand) => (
                <Link
                  key={brand.name.toLocaleLowerCase()}
                  to={`/search?q=${encodeURIComponent(brand.name)}`}
                  className="flex min-h-20 flex-col justify-center rounded-xl border border-border bg-surface-alt px-4 py-3 transition-colors hover:border-quantum/40 hover:bg-quantum-soft"
                >
                  <span className="truncate text-sm font-bold text-ink">{brand.name}</span>
                  <span className="mt-1 text-xs text-muted">
                    {brand.productCount} {language === 'bn' ? 'টি পণ্য' : brand.productCount === 1 ? 'product' : 'products'}
                  </span>
                </Link>
              ))}
            </div>
          </div>
        </section>
      )}

      <section className="border-t border-slate-800 bg-[#071B3E] px-4 py-9 text-white sm:px-6 sm:py-12 lg:px-8">
        <div className="mx-auto max-w-7xl">
          <div className="mb-5">
            <span className="text-[10px] font-bold uppercase tracking-[0.16em] text-blue-300">
              {language === 'bn' ? 'কেন কোয়ান্টামটেক' : 'Why QuantumTech'}
            </span>
            <h2 className="mt-1 text-xl font-bold sm:text-2xl">
              {language === 'bn' ? 'বিশ্বাসের সঙ্গে প্রযুক্তি বেছে নিন' : 'Honest tech advice, from search to doorstep'}
            </h2>
          </div>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {adviceCards.map((card) => (
              <Link
                key={card.title}
                to={card.href}
                className="group rounded-xl border border-white/10 bg-[#0B2554] p-4 transition-colors hover:border-blue-400/50 hover:bg-[#10316B] sm:p-5"
              >
                <FontAwesomeIcon icon={card.icon} className="h-4 w-4 text-blue-300" />
                <h3 className="mt-3 text-sm font-bold text-white">{card.title}</h3>
                <p className="mt-1 text-xs leading-relaxed text-slate-300">{card.description}</p>
              </Link>
            ))}
          </div>
          <TaglineReveal tone="dark" className="!max-w-none !px-0 !py-8 sm:!py-10" />
        </div>
      </section>

      <section id="customer-reviews" className="border-t border-border bg-surface-alt px-4 py-8 sm:px-6 sm:py-10 lg:px-8">
        <div className="mx-auto max-w-7xl">
          <SectionHeading
            label={language === 'bn' ? 'ক্রেতাদের কথা' : 'Customer Voices'}
            title={language === 'bn' ? 'ক্রেতাদের মতামত' : 'What Our Customers Say'}
            description={language === 'bn' ? 'অনুমোদিত গ্রাহক রিভিউ থেকে' : 'Feedback from approved customer reviews.'}
          />
          {approvedReviews.length ? (
            <div className="grid gap-3 md:grid-cols-3">
              {approvedReviews.slice(0, 3).map((review) => (
                <article key={review.id} className="flex flex-col rounded-xl border border-border bg-surface p-4 sm:p-5">
                  <div className="flex items-center gap-0.5 text-amber-500" aria-label={`${review.rating} out of 5 stars`}>
                    {Array.from({ length: Math.max(0, Math.min(5, Math.round(review.rating))) }, (_, index) => (
                      <FontAwesomeIcon key={index} icon={Icons.star} className="h-3 w-3" />
                    ))}
                  </div>
                  {review.title && <h3 className="mt-3 text-sm font-bold text-ink">{review.title}</h3>}
                  <p className="mt-2 flex-1 text-sm leading-relaxed text-muted">“{review.comment}”</p>
                  <div className="mt-4 flex items-center justify-between border-t border-border pt-3">
                    <span>
                      <strong className="block text-xs font-semibold text-ink">{review.reviewerName}</strong>
                      <span className="mt-0.5 block text-[10px] text-muted">{review.productName}</span>
                    </span>
                    <span className="rounded-full bg-success-soft px-2 py-1 text-[10px] font-semibold text-success-dark">
                      {review.isVerifiedPurchase
                        ? language === 'bn' ? 'যাচাইকৃত ক্রয়' : 'Verified purchase'
                        : language === 'bn' ? 'গ্রাহক রিভিউ' : 'Customer review'}
                    </span>
                  </div>
                </article>
              ))}
            </div>
          ) : (
            <p className="rounded-xl border border-dashed border-border bg-surface p-5 text-sm text-muted">
              {language === 'bn'
                ? 'এখনও কোনো অনুমোদিত রিভিউ নেই।'
                : 'No approved customer reviews are available yet.'}
            </p>
          )}
        </div>
      </section>

      <section className="bg-quantum px-4 py-6 text-white sm:px-6 sm:py-8 lg:px-8">
        <div className="mx-auto flex max-w-7xl flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="text-lg font-bold sm:text-xl">
              {language === 'bn' ? 'কী কিনবেন বুঝতে পারছেন না?' : 'Not sure what to buy? Ask our team.'}
            </h2>
            <p className="mt-1 text-sm text-blue-100">
              {language === 'bn' ? 'সঠিক পণ্য বেছে নিতে আমরা সাহায্য করব।' : 'We can help you choose the right accessory.'}
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            {settings.messengerUrl && (
              <a
                href={settings.messengerUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex min-h-10 items-center justify-center gap-2 rounded-lg bg-white px-4 py-2 text-xs font-bold text-quantum transition-colors hover:bg-blue-50"
              >
                <FontAwesomeIcon icon={Icons.messenger} className="h-3.5 w-3.5" />
                {language === 'bn' ? 'মেসেঞ্জারে কথা বলুন' : 'Message Us'}
              </a>
            )}
            {whatsappUrl ? (
              <a
                href={whatsappUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex min-h-10 items-center justify-center gap-2 rounded-lg border border-white/40 px-4 py-2 text-xs font-bold text-white transition-colors hover:bg-white/10"
              >
                <FontAwesomeIcon icon={Icons.whatsapp} className="h-3.5 w-3.5" />
                WhatsApp
              </a>
            ) : (
              <Link
                to="/contact"
                className="inline-flex min-h-10 items-center justify-center rounded-lg border border-white/40 px-4 py-2 text-xs font-bold text-white transition-colors hover:bg-white/10"
              >
                {t.nav.contact}
              </Link>
            )}
          </div>
        </div>
      </section>

      <section id="faqs" className="border-t border-border bg-surface px-4 py-5 sm:px-6 lg:px-8">
        <div className="mx-auto max-w-4xl">
          <details className="group/faq rounded-xl border border-border bg-surface-alt">
            <summary className="flex cursor-pointer list-none items-center justify-between gap-3 p-4 text-sm font-bold text-ink marker:hidden">
              {language === 'bn' ? 'সাধারণ জিজ্ঞাসা' : 'Frequently Asked Questions'}
              <FontAwesomeIcon
                icon={Icons.chevronDown}
                className="h-3 w-3 shrink-0 text-muted transition-transform group-open/faq:rotate-180"
              />
            </summary>
            <div className="divide-y divide-border border-t border-border px-4">
              {faqs.map((faq) => (
                <details key={faq.q} className="group/faq-item py-3">
                  <summary className="flex cursor-pointer list-none items-center justify-between gap-3 text-sm font-semibold text-ink marker:hidden">
                    {faq.q}
                    <FontAwesomeIcon
                      icon={Icons.chevronDown}
                      className="h-3 w-3 shrink-0 text-muted transition-transform group-open/faq-item:rotate-180"
                    />
                  </summary>
                  <p className="pt-2 text-sm leading-relaxed text-muted">{faq.a}</p>
                </details>
              ))}
            </div>
          </details>
        </div>
      </section>
    </div>
  );
};
