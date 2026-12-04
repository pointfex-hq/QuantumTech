import React, { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { Order, OrderStatus, Product } from '../../types';
import { orderService } from '../../services/orderService';
import { productService } from '../../services/productService';
import { reviewService } from '../../services/reviewService';
import { useLanguage } from '../../context/LanguageContext';
import { Icons } from '../../utilities/icons';
import { formatCurrency, formatNumber } from '../../utilities/currency';
import { useToast } from '../../context/ToastContext';
import { isBackendConnected } from '../../services/backend';
import { settingsService } from '../../services/settingsService';

type SalesRange = '7d' | '30d' | '12m';
type SalesPoint = { label: string; value: number };

const startOfDay = (date: Date): Date => {
  const result = new Date(date);
  result.setHours(0, 0, 0, 0);
  return result;
};

const getRangeStart = (range: SalesRange, now: Date): Date => {
  if (range === '12m') return new Date(now.getFullYear(), now.getMonth() - 11, 1);
  const start = startOfDay(now);
  start.setDate(start.getDate() - (range === '7d' ? 6 : 29));
  return start;
};

const getSalesPoints = (orders: Order[], range: SalesRange, locale: string, now: Date): SalesPoint[] => {
  const totalForPeriod = (start: Date, end: Date) => orders.reduce((total, order) => {
    const createdAt = new Date(order.createdAt);
    if (
      order.status !== 'Cancelled' &&
      Number.isFinite(createdAt.getTime()) &&
      createdAt >= start &&
      createdAt < end
    ) {
      return total + order.total;
    }
    return total;
  }, 0);

  if (range === '12m') {
    return Array.from({ length: 12 }, (_, index) => {
      const start = new Date(now.getFullYear(), now.getMonth() - 11 + index, 1);
      const end = new Date(start.getFullYear(), start.getMonth() + 1, 1);
      return {
        label: start.toLocaleDateString(locale, { month: 'short' }),
        value: totalForPeriod(start, end),
      };
    });
  }

  if (range === '7d') {
    const today = startOfDay(now);
    return Array.from({ length: 7 }, (_, index) => {
      const start = new Date(today);
      start.setDate(today.getDate() - 6 + index);
      const end = new Date(start);
      end.setDate(start.getDate() + 1);
      return {
        label: start.toLocaleDateString(locale, { weekday: 'short' }),
        value: totalForPeriod(start, end),
      };
    });
  }

  const firstDay = getRangeStart('30d', now);
  return Array.from({ length: 6 }, (_, index) => {
    const start = new Date(firstDay);
    start.setDate(firstDay.getDate() + index * 5);
    const end = new Date(start);
    end.setDate(start.getDate() + 5);
    return {
      label: start.toLocaleDateString(locale, { month: 'short', day: 'numeric' }),
      value: totalForPeriod(start, end),
    };
  });
};

const statusClass: Record<OrderStatus, string> = {
  Pending: 'bg-amber-50 text-amber-700',
  Confirmed: 'bg-blue-50 text-blue-700',
  Shipped: 'bg-indigo-50 text-indigo-700',
  Delivered: 'bg-emerald-50 text-emerald-700',
  Cancelled: 'bg-rose-50 text-rose-700',
};

const csvCell = (value: string | number): string => {
  const text = String(value);
  const safeText = /^[\t\r\n ]*[=+\-@]/.test(text) ? `'${text}` : text;
  return `"${safeText.replace(/"/g, '""')}"`;
};

export const AdminDashboardPage: React.FC = () => {
  const { language, t } = useLanguage();
  const [orders, setOrders] = useState(() => orderService.getOrders());
  const [products, setProducts] = useState(() => productService.getAllProductsAdmin());
  const [reviews, setReviews] = useState(() => reviewService.getAllReviewsAdmin());
  const [serverStats, setServerStats] = useState<Record<string, unknown> | null>(null);
  const [serverStatsError, setServerStatsError] = useState('');
  const [salesRange, setSalesRange] = useState<SalesRange>('12m');
  const { showToast } = useToast();
  const locale = language === 'bn' ? 'bn-BD' : 'en-US';
  const now = new Date();
  const lowStockThreshold = settingsService.getSettings().lowStockThreshold;

  const refreshServerStats = async () => {
    try {
      const stats = await orderService.getDashboardStatsLive();
      if (stats) {
        setServerStats(stats);
        setServerStatsError('');
      }
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Dashboard data could not be loaded from the backend.';
      setServerStatsError(message);
    }
  };

  useEffect(() => {
    const handleUpdate = () => {
      setProducts(productService.getAllProductsAdmin());
      setOrders(orderService.getOrders());
      setReviews(reviewService.getAllReviewsAdmin());
      void refreshServerStats();
    };
    const handleBackendConnectionUpdate = () => {
      if (isBackendConnected()) void refreshServerStats();
    };
    void refreshServerStats();
    window.addEventListener('quantum_products_updated', handleUpdate);
    window.addEventListener('quantum_orders_updated', handleUpdate);
    window.addEventListener('quantum_reviews_updated', handleUpdate);
    window.addEventListener('quantum_backend_connection_updated', handleBackendConnectionUpdate);
    return () => {
      window.removeEventListener('quantum_products_updated', handleUpdate);
      window.removeEventListener('quantum_orders_updated', handleUpdate);
      window.removeEventListener('quantum_reviews_updated', handleUpdate);
      window.removeEventListener('quantum_backend_connection_updated', handleBackendConnectionUpdate);
    };
  }, []);

  const serverNumber = (key: string, fallback: number): number => {
    const value = serverStats?.[key];
    return typeof value === 'number' ? value : fallback;
  };
  const pendingOrders = orders.filter(order => order.status === 'Pending');
  const pendingReviews = reviews.filter(review => review.status === 'Pending');
  const lowStockProducts = products
    .filter(product => product.stock > 0 && product.stock <= lowStockThreshold)
    .sort((a, b) => a.stock - b.stock);
  const displayedCustomerCount = typeof serverStats?.totalCustomers === 'number'
    ? serverStats.totalCustomers
    : null;
  const displayedOrderCount = serverNumber('totalOrders', orders.length);
  const displayedPendingOrders = serverNumber('pendingOrders', pendingOrders.length);
  const displayedLowStockProducts = lowStockProducts.length;

  const thirtyDayStart = getRangeStart('30d', now);
  const previousPeriodStart = new Date(thirtyDayStart);
  previousPeriodStart.setDate(previousPeriodStart.getDate() - 30);
  const ordersInThirtyDays = orders.filter(order => {
    const createdAt = new Date(order.createdAt);
    return order.status !== 'Cancelled' && createdAt >= thirtyDayStart && createdAt <= now;
  });
  const revenueInThirtyDays = ordersInThirtyDays.reduce((total, order) => total + order.total, 0);
  const previousPeriodRevenue = orders.reduce((total, order) => {
    const createdAt = new Date(order.createdAt);
    return order.status !== 'Cancelled' &&
      createdAt >= previousPeriodStart &&
      createdAt < thirtyDayStart
      ? total + order.total
      : total;
  }, 0);
  const revenueChange = previousPeriodRevenue > 0
    ? Math.round(((revenueInThirtyDays - previousPeriodRevenue) / previousPeriodRevenue) * 100)
    : null;

  const ordersOlderThan24h = pendingOrders.filter(order => {
    const createdAt = new Date(order.createdAt).getTime();
    return Number.isFinite(createdAt) && createdAt < now.getTime() - 24 * 60 * 60 * 1000;
  });
  const salesPoints = useMemo(
    () => getSalesPoints(orders, salesRange, locale, now),
    [orders, salesRange, locale]
  );
  const maxSales = Math.max(...salesPoints.map(point => point.value), 0);
  const selectedRangeStart = getRangeStart(salesRange, now);
  const productById = new Map(products.map(product => [product.id, product]));
  const categorySalesMap = new Map<string, number>();
  orders.forEach(order => {
    const createdAt = new Date(order.createdAt);
    if (
      order.status === 'Cancelled' ||
      !Number.isFinite(createdAt.getTime()) ||
      createdAt < selectedRangeStart ||
      createdAt > now
    ) return;
    order.items.forEach(item => {
      const category = productById.get(item.productId)?.categoryName || 'Other';
      const lineTotal = Number.isFinite(item.lineTotal) ? item.lineTotal : item.unitPrice * item.quantity;
      categorySalesMap.set(category, (categorySalesMap.get(category) || 0) + lineTotal);
    });
  });
  const categorySales = [...categorySalesMap.entries()]
    .map(([name, value]) => ({ name, value }))
    .sort((a, b) => b.value - a.value)
    .slice(0, 4);
  const categorySalesTotal = categorySales.reduce((total, item) => total + item.value, 0);
  const topCategorySales = categorySales[0]?.value || 0;
  const recentOrders = orders.slice(0, 5);
  const rangeOptions: { value: SalesRange; label: string }[] = [
    { value: '7d', label: '7D' },
    { value: '30d', label: '30D' },
    { value: '12m', label: '12M' },
  ];

  const exportReport = () => {
    const rows = [
      ['Order', 'Customer', 'Area', 'Total', 'Payment', 'Status', 'Created at'],
      ...orders.map(order => [
        order.orderNumber,
        order.customerName,
        order.area,
        order.total,
        order.paymentMethod,
        order.status,
        order.createdAt,
      ]),
    ];
    const csv = `\uFEFF${rows.map(row => row.map(csvCell).join(',')).join('\r\n')}`;
    const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
    const link = document.createElement('a');
    link.href = url;
    link.download = `quantumtech-dashboard-${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 0);
    showToast('Dashboard report exported.', 'success');
  };

  const dateLabel = now.toLocaleDateString(locale, {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  });
  const metricCards = [
    {
      label: language === 'bn' ? 'রাজস্ব (৩০ দিন)' : 'Revenue (30 days)',
      value: formatCurrency(revenueInThirtyDays, language),
      note: revenueChange === null
        ? `${formatNumber(ordersInThirtyDays.length, language)} ${language === 'bn' ? 'টি অর্ডার' : 'orders in period'}`
        : `${revenueChange > 0 ? '+' : ''}${formatNumber(revenueChange, language)}% vs previous 30 days`,
      icon: Icons.chart,
      tone: 'blue',
    },
    {
      label: t.admin.dashboard.totalOrders,
      value: formatNumber(displayedOrderCount, language),
      note: `${formatNumber(displayedPendingOrders, language)} ${language === 'bn' ? 'টি অপেক্ষমাণ' : 'pending orders'}`,
      icon: Icons.order,
      tone: 'blue',
    },
    {
      label: language === 'bn' ? 'মোট গ্রাহক' : 'Customers',
      value: displayedCustomerCount === null ? '—' : formatNumber(displayedCustomerCount, language),
      note: displayedCustomerCount === null
        ? (language === 'bn' ? 'লাইভ তথ্য পাওয়া যায়নি' : 'Live count unavailable')
        : (language === 'bn' ? 'নিবন্ধিত গ্রাহক' : 'Registered customers'),
      icon: Icons.user,
      tone: 'blue',
    },
    {
      label: t.admin.dashboard.lowStockItems,
      value: formatNumber(displayedLowStockProducts, language),
      note: `${formatNumber(lowStockProducts.filter(product => product.stock === 0).length, language)} ${language === 'bn' ? 'টি স্টক শেষ' : 'out of stock'}`,
      icon: Icons.package,
      tone: 'amber',
    },
  ];

  return (
    <div className="flex flex-col gap-4">
      {serverStatsError && (
        <div role="alert" className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">
          Dashboard metrics may be incomplete: {serverStatsError}
        </div>
      )}

      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-ink sm:text-[28px]">
            {t.admin.dashboard.title}
          </h1>
          <p className="mt-1 text-sm text-muted">
            {dateLabel} <span aria-hidden="true">·</span> {t.admin.dashboard.subtitle}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={exportReport}
            className="inline-flex h-10 items-center justify-center gap-2 rounded-xl border border-border bg-surface px-4 text-sm font-semibold text-ink transition hover:bg-surface-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-quantum"
          >
            <FontAwesomeIcon icon={Icons.download} className="h-3.5 w-3.5" />
            {language === 'bn' ? 'রিপোর্ট এক্সপোর্ট' : 'Export report'}
          </button>
          <Link
            to="/admin/products/new"
            className="inline-flex h-10 items-center justify-center gap-2 rounded-xl bg-quantum px-4 text-sm font-semibold text-white shadow-sm transition hover:bg-quantum-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-quantum focus-visible:ring-offset-2"
          >
            <FontAwesomeIcon icon={Icons.plus} className="h-3.5 w-3.5" />
            {t.admin.products.addProduct}
          </Link>
        </div>
      </div>

      {ordersOlderThan24h.length > 0 && (
        <div className="flex flex-col gap-3 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-amber-950 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-start gap-3">
            <FontAwesomeIcon icon={Icons.warning} className="mt-0.5 h-4 w-4 text-amber-700" />
            <div>
              <p className="text-sm font-semibold">
                {t.admin.dashboard.alertPending24h.replace('{{count}}', formatNumber(ordersOlderThan24h.length, language))}
              </p>
              <p className="mt-0.5 text-xs text-amber-800">
                {language === 'bn'
                  ? 'অপেক্ষমাণ অর্ডারগুলো দ্রুত যাচাই করুন।'
                  : 'Review pending orders that have been waiting longer than 24 hours.'}
              </p>
            </div>
          </div>
          <Link to="/admin/orders" className="text-sm font-semibold text-amber-800 hover:underline">
            {t.admin.dashboard.alertAction}
          </Link>
        </div>
      )}

      <section aria-label="Store metrics" className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {metricCards.map(card => (
          <article key={card.label} className="rounded-2xl border border-border bg-surface p-4 shadow-xs">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <p className="text-sm font-medium text-muted">{card.label}</p>
                <p className="mt-3 truncate text-2xl font-bold tracking-tight text-ink">{card.value}</p>
              </div>
              <span className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${
                card.tone === 'amber' ? 'bg-amber-50 text-amber-600' : 'bg-blue-50 text-blue-600'
              }`}>
                <FontAwesomeIcon icon={card.icon} className="h-4 w-4" />
              </span>
            </div>
            <p className="mt-3 flex items-center gap-1.5 text-xs text-muted">
              {card.tone === 'amber' && lowStockProducts.length > 0
                ? <FontAwesomeIcon icon={Icons.warning} className="h-3 w-3 text-amber-600" />
                : null}
              <span>{card.note}</span>
            </p>
          </article>
        ))}
      </section>

      <section className="grid grid-cols-1 items-start gap-4 xl:grid-cols-[minmax(0,1.65fr)_minmax(300px,1fr)]">
        <article className="min-w-0 rounded-2xl border border-border bg-surface p-4 shadow-xs">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-bold text-ink">
                {language === 'bn' ? 'বিক্রয় সারসংক্ষেপ' : 'Sales overview'}
              </h2>
              <p className="mt-1 text-xs text-muted">
                {language === 'bn' ? 'অর্ডার থেকে গণনা করা হয়েছে' : 'Revenue from available non-cancelled orders'}
              </p>
            </div>
            <div role="group" aria-label="Sales chart date range" className="flex rounded-lg border border-border bg-surface-alt p-1">
              {rangeOptions.map(option => (
                <button
                  key={option.value}
                  type="button"
                  aria-pressed={salesRange === option.value}
                  onClick={() => setSalesRange(option.value)}
                  className={`rounded-md px-2.5 py-1 text-xs font-semibold transition ${
                    salesRange === option.value
                      ? 'bg-surface text-ink shadow-xs'
                      : 'text-muted hover:text-ink'
                  }`}
                >
                  {option.label}
                </button>
              ))}
            </div>
          </div>

          <div
            role="img"
            aria-label={`${language === 'bn' ? 'বিক্রয়' : 'Sales'}: ${salesPoints.map(point => `${point.label} ${formatCurrency(point.value, language)}`).join(', ')}`}
            className="relative mt-4 h-36"
          >
            <div aria-hidden="true" className="absolute inset-0 flex flex-col justify-between pb-7">
              <span className="border-t border-dashed border-border" />
              <span className="border-t border-dashed border-border" />
              <span className="border-t border-dashed border-border" />
              <span className="border-t border-border" />
            </div>
            <div className="relative flex h-full items-end gap-2 sm:gap-3">
              {salesPoints.map((point, index) => {
                const barHeight = maxSales > 0 ? Math.max(4, (point.value / maxSales) * 100) : 0;
                return (
                  <div key={`${point.label}-${index}`} className="flex h-full min-w-0 flex-1 flex-col items-center justify-end gap-2">
                    <div className="flex w-full flex-1 items-end">
                      <div
                        title={`${point.label}: ${formatCurrency(point.value, language)}`}
                        className={`w-full rounded-t-md transition-[height] duration-300 ${
                          index === salesPoints.length - 1 ? 'bg-blue-600' : 'bg-blue-100'
                        }`}
                        style={{ height: `${barHeight}%` }}
                      />
                    </div>
                    <span className="w-full truncate text-center text-[10px] text-muted">{point.label}</span>
                  </div>
                );
              })}
            </div>
          </div>
        </article>

        <article className="rounded-2xl border border-border bg-surface p-4 shadow-xs">
          <div className="flex items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-bold text-ink">
                {language === 'bn' ? 'ক্যাটাগরি অনুযায়ী বিক্রয়' : 'Sales by category'}
              </h2>
              <p className="mt-1 text-xs text-muted">
                {language === 'bn' ? 'নির্বাচিত সময়সীমা' : `Selected period · ${salesRange.toUpperCase()}`}
              </p>
            </div>
            <FontAwesomeIcon icon={Icons.category} className="h-4 w-4 text-blue-600" />
          </div>

          {categorySales.length === 0 ? (
            <p className="mt-6 rounded-xl bg-surface-alt px-3 py-5 text-center text-sm text-muted">
              {language === 'bn' ? 'এই সময়সীমায় কোনো বিক্রয়ের তথ্য নেই।' : 'No sales recorded in this period.'}
            </p>
          ) : (
            <div className="mt-4 space-y-3">
              {categorySales.map(category => {
                const percentage = categorySalesTotal > 0
                  ? Math.round((category.value / categorySalesTotal) * 100)
                  : 0;
                const barWidth = topCategorySales > 0 ? (category.value / topCategorySales) * 100 : 0;
                return (
                  <div key={category.name}>
                    <div className="mb-1.5 flex items-center justify-between gap-3 text-xs">
                      <span className="truncate font-medium text-ink">{category.name}</span>
                      <span className="shrink-0 font-semibold text-muted">
                        {formatNumber(percentage, language)}%
                      </span>
                    </div>
                    <div className="h-2 overflow-hidden rounded-full bg-slate-100">
                      <div
                        className="h-full rounded-full bg-blue-600 transition-[width] duration-300"
                        style={{ width: `${barWidth}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </article>
      </section>

      <section className="grid grid-cols-1 items-start gap-4 xl:grid-cols-[minmax(0,1.65fr)_minmax(300px,1fr)]">
        <article className="min-w-0 rounded-2xl border border-border bg-surface shadow-xs">
          <div className="flex items-center justify-between gap-3 border-b border-border px-4 py-3">
            <div>
              <h2 className="text-base font-bold text-ink">{t.admin.dashboard.recentOrdersTitle}</h2>
              <p className="mt-1 text-xs text-muted">
                {language === 'bn' ? 'সাম্প্রতিক অর্ডার' : 'Latest customer orders'}
              </p>
            </div>
            <Link to="/admin/orders" className="shrink-0 text-xs font-semibold text-blue-600 hover:underline">
              {t.admin.dashboard.viewAllOrders}
            </Link>
          </div>

          {recentOrders.length === 0 ? (
            <div className="px-5 py-10 text-center text-sm text-muted">
              {language === 'bn' ? 'এখনও কোনো অর্ডার নেই।' : 'No orders are available yet.'}
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[620px] text-left text-xs">
                <thead className="bg-surface-alt text-[10px] font-semibold uppercase tracking-wide text-muted">
                  <tr>
                    <th className="px-4 py-2.5">{t.admin.orders.colOrderNum}</th>
                    <th className="px-4 py-2.5">{t.admin.orders.colCustomer}</th>
                    <th className="px-4 py-2.5">{t.admin.orders.colTotal}</th>
                    <th className="px-4 py-2.5">{t.admin.orders.colPayment}</th>
                    <th className="px-4 py-2.5">{t.admin.orders.colOrderStatus}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {recentOrders.map(order => (
                    <tr key={order.id} className="transition-colors hover:bg-surface-alt/60">
                      <td className="whitespace-nowrap px-4 py-2">
                        <Link to={`/admin/orders/${order.id}`} className="font-semibold text-blue-600 hover:underline">
                          {order.orderNumber}
                        </Link>
                      </td>
                      <td className="px-4 py-2">
                        <span className="block max-w-[150px] truncate font-medium text-ink">{order.customerName}</span>
                      </td>
                      <td className="whitespace-nowrap px-4 py-2 font-semibold text-ink">
                        {formatCurrency(order.total, language)}
                      </td>
                      <td className="whitespace-nowrap px-4 py-2 text-muted">{order.paymentMethod}</td>
                      <td className="whitespace-nowrap px-4 py-2">
                        <span className={`rounded-full px-2 py-1 text-[10px] font-semibold ${statusClass[order.status]}`}>
                          {order.status}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </article>

        <article className="rounded-2xl border border-border bg-surface p-4 shadow-xs">
          <div className="flex items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-bold text-ink">
                {language === 'bn' ? 'কম স্টকের সতর্কতা' : 'Low stock alerts'}
              </h2>
              <p className="mt-1 text-xs text-muted">
                {language === 'bn' ? '৫ বা তার কম অবশিষ্ট' : '5 or fewer units remaining'}
              </p>
            </div>
            <Link to="/admin/products" className="text-xs font-semibold text-blue-600 hover:underline">
              {t.catalog.viewAll}
            </Link>
          </div>

          {lowStockProducts.length === 0 ? (
            <div className="mt-5 rounded-xl bg-emerald-50 px-3 py-5 text-center text-sm text-emerald-700">
              <FontAwesomeIcon icon={Icons.circleCheck} className="mb-2 h-5 w-5" />
              <p className="font-semibold">{language === 'bn' ? 'স্টক পর্যাপ্ত' : 'Healthy stock levels'}</p>
            </div>
          ) : (
            <div className="mt-2 divide-y divide-border">
              {lowStockProducts.slice(0, 5).map((product: Product) => (
                <div key={product.id} className="flex items-center gap-3 py-2">
                  <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-surface-alt text-muted">
                    <FontAwesomeIcon icon={Icons.package} className="h-4 w-4" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-xs font-semibold text-ink">{product.name}</p>
                    <p className="truncate text-[10px] text-muted">{product.categoryName}</p>
                  </div>
                  <Link
                    to={`/admin/products/${product.id}/edit`}
                    className={`shrink-0 rounded-full px-2 py-1 text-[10px] font-semibold ${
                      product.stock === 0 ? 'bg-rose-50 text-rose-700' : 'bg-amber-50 text-amber-700'
                    }`}
                    aria-label={`${product.stock === 0 ? 'Out of stock' : `${product.stock} left`}: restock ${product.name}`}
                  >
                    {product.stock === 0
                      ? (language === 'bn' ? 'স্টক শেষ' : 'Out')
                      : `${formatNumber(product.stock, language)} ${language === 'bn' ? 'টি বাকি' : 'left'}`}
                  </Link>
                </div>
              ))}
            </div>
          )}

          {pendingReviews.length > 0 && (
            <Link
              to="/admin/reviews"
              className="mt-3 flex items-center justify-between rounded-lg bg-surface-alt px-3 py-2 text-xs font-medium text-ink hover:bg-slate-100"
            >
              <span>{language === 'bn' ? 'পর্যালোচনা অপেক্ষমাণ' : 'Reviews awaiting moderation'}</span>
              <span className="rounded-full bg-blue-100 px-2 py-0.5 font-semibold text-blue-700">
                {formatNumber(pendingReviews.length, language)}
              </span>
            </Link>
          )}
        </article>
      </section>

    </div>
  );
};
