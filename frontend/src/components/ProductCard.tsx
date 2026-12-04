import React from 'react';
import { Link } from 'react-router-dom';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faHeart } from '@fortawesome/free-solid-svg-icons';
import { faHeart as faHeartOutline } from '@fortawesome/free-regular-svg-icons';
import { Product } from '../types';
import { PriceDisplay } from './PriceDisplay';
import { useLanguage } from '../context/LanguageContext';
import { useCart } from '../context/CartContext';
import { Icons } from '../utilities/icons';
import { formatDigits, formatNumber } from '../utilities/currency';
import { promotionService } from '../services/promotionService';

interface ProductCardProps {
  product: Product;
  className?: string;
}

export const ProductCard: React.FC<ProductCardProps> = ({ product, className = '' }) => {
  const { language, t } = useLanguage();
  const { addToCart } = useCart();
  const [isWishlisted, setIsWishlisted] = React.useState(false);

  const isSeedProduct = product.isSeedData === true;
  const isOutOfStock = product.stock <= 0;
  const isLowStock = product.stock > 0 && product.stock <= 5;
  const title = language === 'bn' ? product.nameBn : product.name;
  const categoryTitle = language === 'bn' ? product.categoryNameBn : product.categoryName;
  const primaryImage = product.images[0]?.trim();
  const [imageFailed, setImageFailed] = React.useState(false);

  React.useEffect(() => {
    setImageFailed(false);
  }, [product.id, primaryImage]);

  // Dynamic promotional price calculation
  // Pick first in-stock variant if variants exist, otherwise default to first variant
  const defaultVariant = product.variants && product.variants.length > 0
    ? (product.variants.find((v) => v.stock > 0) || product.variants[0])
    : undefined;
  const priceResult = promotionService.calculateProductPrice(product, defaultVariant?.id);
  const activePrice = priceResult.finalPrice;
  const originalPrice = priceResult.originalPrice > activePrice ? priceResult.originalPrice : undefined;
  const badgeText = priceResult.badgeText;
  const categoryIcon = /audio|headphone|earbud/i.test(product.categoryName)
    ? Icons.audio
    : /charg|power|cable/i.test(product.categoryName)
      ? Icons.lightning
      : /smart|computer|device/i.test(product.categoryName)
        ? Icons.computer
        : Icons.category;

  const handleQuickAdd = (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (!isOutOfStock) {
      addToCart(product, defaultVariant, 1);
    }
  };

  const handleWishlistToggle = (e: React.MouseEvent<HTMLButtonElement>) => {
    e.preventDefault();
    e.stopPropagation();
    setIsWishlisted((current) => !current);
  };

  return (
    <article
      className={`group relative flex h-full flex-col overflow-hidden rounded-xl border border-border bg-surface transition-all duration-200 hover:border-border-dark hover:shadow-card-hover ${className}`}
    >
      <div className="relative">
        <Link
          to={`/product/${product.slug}`}
          className="relative block aspect-[5/4] w-full overflow-hidden bg-surface-alt"
          aria-label={`View details for ${title}`}
        >
          {primaryImage && !imageFailed ? (
            <img
              src={primaryImage}
              alt={title}
              loading="lazy"
              onError={() => setImageFailed(true)}
              className="h-full w-full object-contain object-center p-3 transition-transform duration-300 group-hover:scale-105"
            />
          ) : (
            <span className="flex h-full w-full items-center justify-center" aria-hidden="true">
              <span className="flex h-14 w-14 items-center justify-center rounded-full bg-white text-quantum">
                <FontAwesomeIcon icon={categoryIcon} className="h-5 w-5" />
              </span>
            </span>
          )}

          <div className="absolute left-2 top-2 z-10 flex flex-col items-start gap-1">
            {product.isNew && (
              <span className="badge-base badge-new">
                {language === 'bn' ? 'নতুন' : 'New'}
              </span>
            )}
            {isOutOfStock ? (
              <span className="badge-base badge-out-of-stock">
                {t.product.outOfStock}
              </span>
            ) : isLowStock ? (
              <span className="badge-base badge-low-stock">
                {t.product.lowStock.replace('{{count}}', formatNumber(product.stock, language))}
              </span>
            ) : (
              <span className="badge-base badge-in-stock">
                {t.product.inStock}
              </span>
            )}
            {badgeText && (
              <span data-testid="product-promo-badge" className="caption-5 rounded-full bg-error px-2 py-1 font-bold text-white shadow-sm">
                {formatDigits(badgeText, language)}
              </span>
            )}
          </div>
        </Link>

        <button
          type="button"
          onClick={handleWishlistToggle}
          aria-label={isWishlisted ? `Remove ${title} from wishlist` : `Add ${title} to wishlist`}
          aria-pressed={isWishlisted}
          className={`wishlist-heart absolute right-2 top-2 z-10 flex h-8 w-8 items-center justify-center rounded-full bg-white shadow-sm hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-500 dark:bg-slate-900 dark:hover:bg-slate-800 ${
            isWishlisted ? 'wishlist-heart-active' : ''
          }`}
        >
          <FontAwesomeIcon icon={isWishlisted ? faHeart : faHeartOutline} className="h-3.5 w-3.5" />
        </button>
      </div>

      <div className="flex flex-1 flex-col px-3 pb-3 pt-2">
        <span className="caption-5 truncate font-semibold uppercase tracking-wide text-quantum">
          {categoryTitle}
        </span>
        <Link
          to={`/product/${product.slug}`}
          className="title-5 mt-0.5 min-h-8 line-clamp-2 font-semibold leading-4 text-ink transition-colors hover:text-quantum"
        >
          {title}
        </Link>

        <div className="mt-1 flex items-center gap-1.5">
          <span role="img" className="flex items-center gap-0.5" aria-label={`${product.rating} out of 5 stars`}>
            {Array.from({ length: 5 }, (_, index) => (
              <FontAwesomeIcon
                key={index}
                icon={Icons.star}
                className={`h-2.5 w-2.5 ${index < Math.round(product.rating) ? 'text-amber-500' : 'text-slate-300'}`}
              />
            ))}
          </span>
          <span className="caption-5 font-semibold text-ink">
            {formatNumber(product.rating.toFixed(1), language)}
          </span>
          <span className="caption-5 text-muted">
            ({formatNumber(product.reviewsCount, language)})
          </span>
        </div>

        <div className="mt-auto pt-2">
          <PriceDisplay price={activePrice} oldPrice={originalPrice} size="sm" />
          <button
            type="button"
            onClick={handleQuickAdd}
            disabled={isOutOfStock || isSeedProduct}
            className={`btn-base btn-size-small mt-2 w-full rounded-lg text-xs font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-quantum ${
              isOutOfStock || isSeedProduct
                ? 'cursor-not-allowed border border-border bg-surface-muted text-muted'
                : 'btn-variant-soft'
            }`}
            aria-label={
              isSeedProduct
                ? (language === 'bn' ? 'শুধু নমুনা, অর্ডার করা যাবে না' : 'Preview only, ordering unavailable')
                : isOutOfStock ? t.product.outOfStock : t.product.addToCart
            }
          >
            <FontAwesomeIcon icon={Icons.cart} className="h-3 w-3 flex-shrink-0" />
            <span className="truncate">
              {isSeedProduct
                ? (language === 'bn' ? 'শুধু নমুনা' : 'Preview only')
                : isOutOfStock ? t.product.outOfStock : t.product.addToCart}
            </span>
          </button>
        </div>
      </div>
    </article>
  );
};
