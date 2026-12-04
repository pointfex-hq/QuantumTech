import React, { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { Modal } from '../../components/Modal';
import { useToast } from '../../context/ToastContext';
import { useLanguage } from '../../context/LanguageContext';
import {
  AdminCustomerOrder,
  AdminCustomerSummary,
  adminCustomerService,
} from '../../services/adminCustomerService';
import { formatCurrency, formatNumber } from '../../utilities/currency';
import { Icons } from '../../utilities/icons';

type CustomerAction = 'block' | 'unblock' | 'delete';
type SpendFilter = 'ALL' | 'NONE' | 'UNDER_5000' | '5000_TO_20000' | 'OVER_20000';
type CustomerStatusFilter = 'ALL' | 'ACTIVE' | 'BLOCKED';
type PaginationItem = number | 'ellipsis';

const PAGE_SIZE = 10;

function csvCell(value: string | number): string {
  const text = String(value);
  const safeText = /^[\t\r\n ]*[=+\-@]/.test(text) ? `'${text}` : text;
  return `"${safeText.replace(/"/g, '""')}"`;
}

export const AdminCustomersPage: React.FC = () => {
  const { language, t } = useLanguage();
  const { showToast } = useToast();
  const [customers, setCustomers] = useState<AdminCustomerSummary[]>([]);
  const [search, setSearch] = useState('');
  const [areaFilter, setAreaFilter] = useState('ALL');
  const [spendFilter, setSpendFilter] = useState<SpendFilter>('ALL');
  const [statusFilter, setStatusFilter] = useState<CustomerStatusFilter>('ALL');
  const [page, setPage] = useState(1);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [selectedCustomer, setSelectedCustomer] = useState<AdminCustomerSummary | null>(null);
  const [customerOrders, setCustomerOrders] = useState<AdminCustomerOrder[]>([]);
  const [ordersLoading, setOrdersLoading] = useState(false);
  const [pendingAction, setPendingAction] = useState<{
    customer: AdminCustomerSummary;
    action: CustomerAction;
  } | null>(null);
  const [actionLoading, setActionLoading] = useState(false);

  const loadCustomers = async () => {
    setLoading(true);
    setLoadError('');
    try {
      setCustomers(await adminCustomerService.list());
      setSelectedIds([]);
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Could not load customers.';
      setLoadError(message);
      showToast(message, 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    const refreshCustomers = () => void loadCustomers();
    window.addEventListener('quantum_backend_sync_updated', refreshCustomers);
    void loadCustomers();
    return () => window.removeEventListener('quantum_backend_sync_updated', refreshCustomers);
  }, []);

  const filteredCustomers = useMemo(() => {
    const query = search.trim().toLocaleLowerCase();
    return customers.filter((customer) => {
      const matchesSearch = !query
        || [customer.name, customer.email, customer.phone].some((value) =>
          value.toLocaleLowerCase().includes(query)
        );
      const matchesArea = areaFilter === 'ALL'
        || (areaFilter === 'NONE' ? !customer.deliveryArea : customer.deliveryArea === areaFilter);
      const matchesSpend = spendFilter === 'ALL'
        || (spendFilter === 'NONE' ? customer.deliveredRevenue === 0
          : spendFilter === 'UNDER_5000' ? customer.deliveredRevenue > 0 && customer.deliveredRevenue < 5000
            : spendFilter === '5000_TO_20000' ? customer.deliveredRevenue >= 5000 && customer.deliveredRevenue <= 20000
              : customer.deliveredRevenue > 20000);
      const matchesStatus = statusFilter === 'ALL'
        || (statusFilter === 'BLOCKED' ? customer.blocked : !customer.blocked);
      return matchesSearch && matchesArea && matchesSpend && matchesStatus;
    });
  }, [customers, search, areaFilter, spendFilter, statusFilter]);

  const pageCount = Math.max(1, Math.ceil(filteredCustomers.length / PAGE_SIZE));
  const currentPage = Math.min(page, pageCount);
  const pageCustomers = filteredCustomers.slice((currentPage - 1) * PAGE_SIZE, currentPage * PAGE_SIZE);
  const startItem = filteredCustomers.length === 0 ? 0 : (currentPage - 1) * PAGE_SIZE + 1;
  const endItem = Math.min(currentPage * PAGE_SIZE, filteredCustomers.length);
  const allPageSelected = pageCustomers.length > 0
    && pageCustomers.every((customer) => selectedIds.includes(customer.id));
  const paginationItems: PaginationItem[] = pageCount <= 5
    ? Array.from({ length: pageCount }, (_, index) => index + 1)
    : currentPage <= 3
      ? [1, 2, 3, 'ellipsis', pageCount]
      : currentPage >= pageCount - 2
        ? [1, 'ellipsis', pageCount - 2, pageCount - 1, pageCount]
        : [1, 'ellipsis', currentPage, currentPage + 1, 'ellipsis', pageCount];

  useEffect(() => {
    setPage((current) => Math.min(current, pageCount));
  }, [pageCount]);

  const resetFilters = () => {
    setPage(1);
    setSelectedIds([]);
  };

  const openOrderHistory = async (customer: AdminCustomerSummary) => {
    setSelectedCustomer(customer);
    setCustomerOrders([]);
    setOrdersLoading(true);
    try {
      setCustomerOrders(await adminCustomerService.getOrders(customer.id));
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Could not load customer orders.';
      showToast(message, 'error');
    } finally {
      setOrdersLoading(false);
    }
  };

  const confirmCustomerAction = async () => {
    if (!pendingAction) return;
    setActionLoading(true);
    try {
      const { customer, action } = pendingAction;
      if (action === 'delete') {
        await adminCustomerService.delete(customer.id);
        setCustomers((current) => current.filter((entry) => entry.id !== customer.id));
        setSelectedCustomer((current) => current?.id === customer.id ? null : current);
        showToast(
          language === 'bn' ? 'গ্রাহক অ্যাকাউন্ট মুছে ফেলা হয়েছে।' : 'Customer account deleted.',
          'success'
        );
      } else {
        const blocked = action === 'block';
        await adminCustomerService.setBlocked(customer.id, blocked);
        setCustomers((current) => current.map((entry) =>
          entry.id === customer.id ? { ...entry, blocked } : entry
        ));
        setSelectedCustomer((current) => current?.id === customer.id
          ? { ...current, blocked }
          : current
        );
        showToast(
          blocked
            ? (language === 'bn' ? 'গ্রাহক অ্যাকাউন্ট ব্লক করা হয়েছে।' : 'Customer account blocked.')
            : (language === 'bn' ? 'গ্রাহক অ্যাকাউন্ট আনব্লক করা হয়েছে।' : 'Customer account unblocked.'),
          'success'
        );
      }
      setPendingAction(null);
    } catch (error) {
      showToast(
        error instanceof Error ? error.message : 'Could not update this customer account.',
        'error'
      );
    } finally {
      setActionLoading(false);
    }
  };

  const formatDate = (value: string | null) => {
    if (!value) return '—';
    const date = new Date(value);
    return Number.isNaN(date.getTime())
      ? '—'
      : date.toLocaleDateString(language === 'bn' ? 'bn-BD' : 'en-BD', {
          year: 'numeric',
          month: 'short',
          day: 'numeric',
        });
  };

  const totalOrders = customers.reduce((sum, customer) => sum + customer.orderCount, 0);
  const deliveredOrders = customers.reduce((sum, customer) => sum + customer.deliveredOrderCount, 0);
  const returningCustomers = customers.filter((customer) => customer.orderCount > 1).length;
  const returningRate = customers.length === 0 ? 0 : Math.round((returningCustomers / customers.length) * 100);
  const deliveredRevenue = customers.reduce((sum, customer) => sum + customer.deliveredRevenue, 0);
  const averageOrderValue = deliveredOrders === 0 ? 0 : Math.round(deliveredRevenue / deliveredOrders);

  const handleExportCsv = () => {
    const exportCustomers = selectedIds.length > 0
      ? filteredCustomers.filter((customer) => selectedIds.includes(customer.id))
      : filteredCustomers;
    if (exportCustomers.length === 0) {
      showToast(
        language === 'bn' ? 'রপ্তানি করার মতো কোনো গ্রাহক নেই।' : 'There are no customers to export for these filters.',
        'info'
      );
      return;
    }

    const rows = [
      ['Name', 'Email', 'Phone', 'Delivery area', 'Registered', 'Orders', 'Delivered orders', 'Delivered spend', 'Last order', 'Account status'],
      ...exportCustomers.map((customer) => [
        customer.name,
        customer.email,
        customer.phone,
        customer.deliveryArea || '',
        customer.createdAt,
        customer.orderCount,
        customer.deliveredOrderCount,
        customer.deliveredRevenue,
        customer.lastOrderAt || '',
        customer.blocked ? 'Blocked' : 'Active',
      ]),
    ];
    const csv = `\uFEFF${rows.map((row) => row.map(csvCell).join(',')).join('\r\n')}`;
    const url = window.URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
    const link = document.createElement('a');
    link.href = url;
    link.download = `quantumtech-customers-${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    window.setTimeout(() => window.URL.revokeObjectURL(url), 0);
  };

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="heading-4 font-bold text-ink">{t.admin.nav.customers}</h1>
          <p className="caption-2 text-muted mt-0.5">
            {language === 'bn'
              ? 'নিবন্ধিত গ্রাহক এবং তাদের অ্যাকাউন্ট-সংযুক্ত অর্ডার দেখুন।'
              : 'View registered customers and orders placed while signed in.'}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2 self-start">
          <button
            type="button"
            onClick={handleExportCsv}
            disabled={loading || filteredCustomers.length === 0}
            className="btn-base bg-quantum text-white hover:bg-quantum-hover button-sm font-semibold disabled:cursor-not-allowed disabled:opacity-50"
          >
            <FontAwesomeIcon icon={Icons.download} className="h-3.5 w-3.5" />
            <span>{language === 'bn' ? 'CSV রপ্তানি' : 'Export CSV'}</span>
          </button>
          <button
            type="button"
            onClick={() => void loadCustomers()}
            disabled={loading}
            aria-label={language === 'bn' ? 'গ্রাহক রিফ্রেশ' : 'Refresh customers'}
            title={language === 'bn' ? 'রিফ্রেশ' : 'Refresh'}
            className="btn-base h-9 w-9 justify-center border border-border bg-surface text-ink hover:bg-surface-muted disabled:opacity-60"
          >
            <FontAwesomeIcon icon={Icons.refresh} className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <div className="rounded-2xl bg-surface border border-border p-4 shadow-xs">
          <span className="caption-4 uppercase tracking-wider text-muted">
            {language === 'bn' ? 'নিবন্ধিত গ্রাহক' : 'Registered customers'}
          </span>
          <strong className="block mt-2 heading-4 text-ink">{formatNumber(customers.length, language)}</strong>
          <span className="caption-5 mt-1 block text-muted">
            {formatNumber(totalOrders, language)} {language === 'bn' ? 'টি অ্যাকাউন্ট অর্ডার' : 'account orders'}
          </span>
        </div>
        <div className="rounded-2xl bg-surface border border-border p-4 shadow-xs">
          <span className="caption-4 uppercase tracking-wider text-muted">
            {language === 'bn' ? 'ফিরে আসা গ্রাহক' : 'Returning customers'}
          </span>
          <strong className="block mt-2 heading-4 text-ink">{formatNumber(returningRate, language)}%</strong>
          <span className="caption-5 mt-1 block text-muted">
            {formatNumber(returningCustomers, language)} {language === 'bn' ? 'জনের একাধিক অর্ডার আছে' : 'with more than one account order'}
          </span>
        </div>
        <div className="rounded-2xl bg-surface border border-border p-4 shadow-xs">
          <span className="caption-4 uppercase tracking-wider text-muted">
            {language === 'bn' ? 'গড় অর্ডার মূল্য' : 'Average order value'}
          </span>
          <strong className="block mt-2 heading-4 text-ink">{formatCurrency(averageOrderValue, language)}</strong>
          <span className="caption-5 mt-1 block text-muted">
            {language === 'bn' ? 'ডেলিভারিকৃত অর্ডারের ভিত্তিতে' : 'Based on delivered orders'}
          </span>
        </div>
      </div>

      <div className="bg-surface rounded-2xl border border-border shadow-xs overflow-hidden">
        <div className="space-y-3 border-b border-border p-3 sm:p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="title-3 font-bold text-ink">
              {language === 'bn' ? 'গ্রাহক তালিকা' : 'Customer directory'}
              <span className="ml-2 caption-4 text-muted font-normal">
                ({formatNumber(filteredCustomers.length, language)})
              </span>
            </h2>
            {selectedIds.length > 0 && (
              <div className="flex items-center gap-2">
                <span className="caption-4 font-semibold text-quantum">
                  {formatNumber(selectedIds.length, language)} {language === 'bn' ? 'নির্বাচিত' : 'selected'}
                </span>
                <button
                  type="button"
                  onClick={() => setSelectedIds([])}
                  className="caption-4 font-semibold text-muted hover:text-ink"
                >
                  {language === 'bn' ? 'নির্বাচন বাতিল' : 'Clear selection'}
                </button>
              </div>
            )}
          </div>
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 xl:grid-cols-4">
            <div className="relative">
              <FontAwesomeIcon icon={Icons.search} className="absolute left-3 top-3 h-3.5 w-3.5 text-muted" />
            <input
              aria-label={language === 'bn' ? 'গ্রাহক খুঁজুন' : 'Search customers'}
              type="search"
              value={search}
              onChange={(event) => {
                setSearch(event.target.value);
                resetFilters();
              }}
              placeholder={language === 'bn' ? 'নাম, ইমেইল বা ফোন দিয়ে খুঁজুন' : 'Search name, email or phone'}
              className="h-10 w-full rounded-lg border border-border bg-surface pl-9 pr-3 text-sm text-ink focus:outline-none focus:border-quantum"
            />
            </div>
            <label className="sr-only" htmlFor="customer-area-filter">{language === 'bn' ? 'ডেলিভারি এলাকা' : 'Delivery area filter'}</label>
            <select
              id="customer-area-filter"
              value={areaFilter}
              onChange={(event) => {
                setAreaFilter(event.target.value);
                resetFilters();
              }}
              className="h-10 w-full rounded-lg border border-border bg-surface px-3 text-sm text-ink focus:outline-none focus:border-quantum"
            >
              <option value="ALL">{language === 'bn' ? 'সব ডেলিভারি এলাকা' : 'Any delivery area'}</option>
              {Array.from(new Set(customers.map((customer) => customer.deliveryArea).filter((area): area is string => Boolean(area)))).map((area) => (
                <option key={area} value={area}>{area}</option>
              ))}
              <option value="NONE">{language === 'bn' ? 'এলাকা সংরক্ষিত নেই' : 'No area saved'}</option>
            </select>
            <label className="sr-only" htmlFor="customer-spend-filter">{language === 'bn' ? 'ডেলিভারি খরচ' : 'Customer spend filter'}</label>
            <select
              id="customer-spend-filter"
              value={spendFilter}
              onChange={(event) => {
                setSpendFilter(event.target.value as SpendFilter);
                resetFilters();
              }}
              className="h-10 w-full rounded-lg border border-border bg-surface px-3 text-sm text-ink focus:outline-none focus:border-quantum"
            >
              <option value="ALL">{language === 'bn' ? 'সব খরচ' : 'Any spend'}</option>
              <option value="NONE">{language === 'bn' ? 'এখনও ডেলিভারি হয়নি' : 'No delivered spend'}</option>
              <option value="UNDER_5000">{language === 'bn' ? '৳৫,০০০-এর কম' : 'Under ৳5,000'}</option>
              <option value="5000_TO_20000">{language === 'bn' ? '৳৫,০০০–৳২০,০০০' : '৳5,000–৳20,000'}</option>
              <option value="OVER_20000">{language === 'bn' ? '৳২০,০০০-এর বেশি' : 'Over ৳20,000'}</option>
            </select>
            <label className="sr-only" htmlFor="customer-status-filter">{language === 'bn' ? 'অ্যাকাউন্ট অবস্থা' : 'Account status filter'}</label>
            <select
              id="customer-status-filter"
              value={statusFilter}
              onChange={(event) => {
                setStatusFilter(event.target.value as CustomerStatusFilter);
                resetFilters();
              }}
              className="h-10 w-full rounded-lg border border-border bg-surface px-3 text-sm text-ink focus:outline-none focus:border-quantum"
            >
              <option value="ALL">{language === 'bn' ? 'সব অবস্থা' : 'Any status'}</option>
              <option value="ACTIVE">{language === 'bn' ? 'সক্রিয়' : 'Active'}</option>
              <option value="BLOCKED">{language === 'bn' ? 'ব্লক করা' : 'Blocked'}</option>
            </select>
          </div>
        </div>

        {loadError && (
          <div className="m-4 p-4 rounded-xl border border-error/30 bg-error-soft/20 text-sm text-error flex items-center justify-between gap-3">
            <span>{loadError}</span>
            <button type="button" onClick={() => void loadCustomers()} className="font-semibold underline">
              {language === 'bn' ? 'আবার চেষ্টা করুন' : 'Try again'}
            </button>
          </div>
        )}

        <div className="overflow-x-auto">
          <table className="w-full min-w-[960px] text-left text-sm">
            <thead className="bg-surface-alt text-muted caption-5 uppercase tracking-wider">
              <tr>
                <th className="w-10 px-3 py-3">
                  <input
                    type="checkbox"
                    aria-label={language === 'bn' ? 'এই পৃষ্ঠার সব গ্রাহক নির্বাচন' : 'Select all customers on this page'}
                    checked={allPageSelected}
                    onChange={(event) => {
                      const pageIds = pageCustomers.map((customer) => customer.id);
                      setSelectedIds((current) => event.target.checked
                        ? Array.from(new Set([...current, ...pageIds]))
                        : current.filter((id) => !pageIds.includes(id))
                      );
                    }}
                    className="h-4 w-4 rounded border-border text-quantum focus:ring-quantum"
                  />
                </th>
                <th className="px-3 py-3 font-semibold">{language === 'bn' ? 'গ্রাহক' : 'Customer'}</th>
                <th className="px-3 py-3 font-semibold">{language === 'bn' ? 'মোবাইল' : 'Mobile'}</th>
                <th className="px-3 py-3 font-semibold">{language === 'bn' ? 'ডেলিভারি এলাকা' : 'Delivery area'}</th>
                <th className="px-3 py-3 font-semibold">{language === 'bn' ? 'অর্ডার' : 'Orders'}</th>
                <th className="px-3 py-3 font-semibold">{language === 'bn' ? 'খরচ' : 'Spent'}</th>
                <th className="px-3 py-3 font-semibold">{language === 'bn' ? 'সর্বশেষ অর্ডার' : 'Last order'}</th>
                <th className="px-3 py-3 font-semibold">{language === 'bn' ? 'অবস্থা' : 'Status'}</th>
                <th className="px-4 py-3 font-semibold text-right">{language === 'bn' ? 'অ্যাকশন' : 'Actions'}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {loading ? (
                <tr>
                  <td colSpan={9} className="px-4 py-12 text-center text-muted">
                    <FontAwesomeIcon icon={Icons.spinner} className="animate-spin mr-2" />
                    {language === 'bn' ? 'গ্রাহক লোড হচ্ছে...' : 'Loading customers...'}
                  </td>
                </tr>
              ) : filteredCustomers.length === 0 ? (
                <tr>
                  <td colSpan={9} className="px-4 py-12 text-center text-muted">
                    {search
                      ? (language === 'bn' ? 'কোনো গ্রাহক পাওয়া যায়নি।' : 'No customers match your search.')
                      : (language === 'bn' ? 'এখনও কোনো গ্রাহক নিবন্ধন করেননি।' : 'No customer accounts have registered yet.')}
                  </td>
                </tr>
              ) : (
                pageCustomers.map((customer) => (
                  <tr key={customer.id} className="hover:bg-surface-alt/60">
                    <td className="px-3 py-3">
                      <input
                        type="checkbox"
                        aria-label={`${language === 'bn' ? 'গ্রাহক নির্বাচন' : 'Select customer'} ${customer.name}`}
                        checked={selectedIds.includes(customer.id)}
                        onChange={(event) => setSelectedIds((current) => event.target.checked
                          ? [...current, customer.id]
                          : current.filter((id) => id !== customer.id)
                        )}
                        className="h-4 w-4 rounded border-border text-quantum focus:ring-quantum"
                      />
                    </td>
                    <td className="px-3 py-3">
                      <div className="flex min-w-48 items-center gap-2.5">
                        <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-blue-50 text-xs font-bold text-quantum">
                          {customer.name.trim().charAt(0).toLocaleUpperCase() || 'C'}
                        </span>
                        <div className="min-w-0">
                          <button
                            type="button"
                            onClick={() => void openOrderHistory(customer)}
                            className="block max-w-56 truncate text-left font-semibold text-ink hover:text-quantum hover:underline"
                          >
                            {customer.name}
                          </button>
                          <span className="block max-w-56 truncate text-xs text-muted">{customer.email}</span>
                        </div>
                      </div>
                    </td>
                    <td className="whitespace-nowrap px-3 py-3 text-ink">
                      <a href={`tel:${customer.phone}`} className="hover:text-quantum hover:underline">{customer.phone}</a>
                    </td>
                    <td className="whitespace-nowrap px-3 py-3 text-muted">{customer.deliveryArea || '—'}</td>
                    <td className="whitespace-nowrap px-3 py-3">
                      <span className="font-semibold text-ink">{formatNumber(customer.orderCount, language)}</span>
                      <span className="block text-xs text-muted">
                        {formatNumber(customer.deliveredOrderCount, language)} {language === 'bn' ? 'ডেলিভারি' : 'delivered'}
                      </span>
                    </td>
                    <td className="whitespace-nowrap px-3 py-3 font-semibold text-ink">
                      {formatCurrency(customer.deliveredRevenue, language)}
                    </td>
                    <td className="whitespace-nowrap px-3 py-3 text-muted">{formatDate(customer.lastOrderAt)}</td>
                    <td className="px-3 py-3">
                      <span className={`inline-flex rounded-full px-2.5 py-1 text-[10px] font-semibold ${
                        customer.blocked ? 'bg-rose-50 text-rose-700' : 'bg-emerald-50 text-emerald-700'
                      }`}>
                        {customer.blocked
                          ? (language === 'bn' ? 'ব্লক করা' : 'Blocked')
                          : (language === 'bn' ? 'সক্রিয়' : 'Active')}
                      </span>
                    </td>
                    <td className="px-3 py-3">
                      <div className="flex items-center justify-end gap-1">
                        <button
                          type="button"
                          onClick={() => void openOrderHistory(customer)}
                          aria-label={`${language === 'bn' ? 'গ্রাহকের বিস্তারিত' : 'Customer details'}: ${customer.name}`}
                          title={language === 'bn' ? 'বিস্তারিত' : 'Details'}
                          className="flex h-8 w-8 items-center justify-center rounded-lg text-slate-500 hover:bg-blue-50 hover:text-blue-700"
                        >
                          <FontAwesomeIcon icon={Icons.user} className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setPendingAction({ customer, action: customer.blocked ? 'unblock' : 'block' })}
                          aria-label={`${customer.blocked ? 'Unblock' : 'Block'} ${customer.name}`}
                          title={customer.blocked ? 'Unblock customer' : 'Block customer'}
                          className={`flex h-8 w-8 items-center justify-center rounded-lg ${
                            customer.blocked
                              ? 'text-emerald-700 hover:bg-emerald-50'
                              : 'text-amber-700 hover:bg-amber-50'
                          }`}
                        >
                          <FontAwesomeIcon icon={customer.blocked ? Icons.check : Icons.lock} className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setPendingAction({ customer, action: 'delete' })}
                          aria-label={`${language === 'bn' ? 'মুছুন' : 'Delete'} ${customer.name}`}
                          title={language === 'bn' ? 'মুছুন' : 'Delete customer'}
                          className="flex h-8 w-8 items-center justify-center rounded-lg text-slate-500 hover:bg-rose-50 hover:text-rose-700"
                        >
                          <FontAwesomeIcon icon={Icons.trash} className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        <div className="flex flex-col gap-3 border-t border-border px-3 py-3 sm:flex-row sm:items-center sm:justify-between sm:px-4">
          <p className="caption-4 text-muted">
            {language === 'bn' ? 'দেখানো হচ্ছে' : 'Showing'} {formatNumber(startItem, language)}–{formatNumber(endItem, language)} {language === 'bn' ? 'এর' : 'of'} {formatNumber(filteredCustomers.length, language)}
          </p>
          {filteredCustomers.length > 0 && (
            <nav aria-label={language === 'bn' ? 'গ্রাহক পৃষ্ঠা' : 'Customer pages'} className="flex items-center justify-end gap-1">
              <button
                type="button"
                onClick={() => setPage((current) => Math.max(1, current - 1))}
                disabled={currentPage === 1}
                aria-label={language === 'bn' ? 'আগের পৃষ্ঠা' : 'Previous page'}
                className="flex h-8 w-8 items-center justify-center rounded-lg border border-border text-muted hover:bg-surface-alt disabled:cursor-not-allowed disabled:opacity-40"
              >
                <FontAwesomeIcon icon={Icons.chevronLeft} className="h-3 w-3" />
              </button>
              {paginationItems.map((item, index) => item === 'ellipsis' ? (
                <span key={`ellipsis-${index}`} aria-hidden="true" className="px-1 caption-4 text-muted">…</span>
              ) : (
                <button
                  key={item}
                  type="button"
                  onClick={() => setPage(item)}
                  aria-current={currentPage === item ? 'page' : undefined}
                  aria-label={`${language === 'bn' ? 'পৃষ্ঠা' : 'Page'} ${item}`}
                  className={`flex h-8 min-w-8 items-center justify-center rounded-lg px-2 caption-4 font-semibold ${
                    currentPage === item ? 'bg-quantum text-white' : 'text-muted hover:bg-surface-alt hover:text-ink'
                  }`}
                >
                  {formatNumber(item, language)}
                </button>
              ))}
              <button
                type="button"
                onClick={() => setPage((current) => Math.min(pageCount, current + 1))}
                disabled={currentPage === pageCount}
                aria-label={language === 'bn' ? 'পরের পৃষ্ঠা' : 'Next page'}
                className="flex h-8 w-8 items-center justify-center rounded-lg border border-border text-muted hover:bg-surface-alt disabled:cursor-not-allowed disabled:opacity-40"
              >
                <FontAwesomeIcon icon={Icons.chevronRight} className="h-3 w-3" />
              </button>
            </nav>
          )}
        </div>
      </div>

      <Modal
        isOpen={selectedCustomer !== null}
        onClose={() => setSelectedCustomer(null)}
        title={selectedCustomer?.name || (language === 'bn' ? 'অর্ডার ইতিহাস' : 'Customer order history')}
        maxWidth="2xl"
      >
        {selectedCustomer && (
          <div className="space-y-5">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 p-4 rounded-xl bg-surface-alt border border-border text-sm">
              <div>
                <span className="caption-4 text-muted block">Email</span>
                <span className="font-medium text-ink break-all">{selectedCustomer.email}</span>
              </div>
              <div>
                <span className="caption-4 text-muted block">{language === 'bn' ? 'ফোন' : 'Phone'}</span>
                <span className="font-medium text-ink">{selectedCustomer.phone}</span>
              </div>
              <div>
                <span className="caption-4 text-muted block">{language === 'bn' ? 'নিবন্ধিত' : 'Registered'}</span>
                <span className="font-medium text-ink">{formatDate(selectedCustomer.createdAt)}</span>
              </div>
              <div>
                <span className="caption-4 text-muted block">{language === 'bn' ? 'অ্যাকাউন্টের অবস্থা' : 'Account status'}</span>
                <span className={`font-semibold ${selectedCustomer.blocked ? 'text-rose-700' : 'text-emerald-700'}`}>
                  {selectedCustomer.blocked
                    ? (language === 'bn' ? 'ব্লক করা' : 'Blocked')
                    : (language === 'bn' ? 'সক্রিয়' : 'Active')}
                </span>
              </div>
              <div>
                <span className="caption-4 text-muted block">{language === 'bn' ? 'সর্বশেষ অর্ডার' : 'Last order'}</span>
                <span className="font-medium text-ink">{formatDate(selectedCustomer.lastOrderAt)}</span>
              </div>
              <div>
                <span className="caption-4 text-muted block">{language === 'bn' ? 'ডেলিভারি এলাকা' : 'Delivery area'}</span>
                <span className="font-medium text-ink">
                  {selectedCustomer.deliveryArea || '—'}
                </span>
              </div>
              <div className="sm:col-span-2">
                <span className="caption-4 text-muted block">{language === 'bn' ? 'সম্পূর্ণ ঠিকানা' : 'Delivery address'}</span>
                <span className="font-medium text-ink whitespace-pre-wrap">
                  {selectedCustomer.address || (language === 'bn' ? 'ঠিকানা সংরক্ষিত নেই' : 'No address saved')}
                </span>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="rounded-xl border border-border bg-surface p-4">
                <span className="caption-4 text-muted block">{language === 'bn' ? 'মোট অর্ডার' : 'Total orders'}</span>
                <strong className="mt-1 block text-lg text-ink">
                  {formatNumber(selectedCustomer.orderCount, language)}
                </strong>
              </div>
              <div className="rounded-xl border border-border bg-surface p-4">
                <span className="caption-4 text-muted block">{language === 'bn' ? 'ডেলিভারিকৃত' : 'Delivered'}</span>
                <strong className="mt-1 block text-lg text-emerald-600">
                  {formatNumber(selectedCustomer.deliveredOrderCount, language)}
                </strong>
              </div>
              <div className="rounded-xl border border-border bg-surface p-4">
                <span className="caption-4 text-muted block">{language === 'bn' ? 'ডেলিভারি রেভিনিউ' : 'Delivered revenue'}</span>
                <strong className="mt-1 block text-lg text-ink">
                  {formatCurrency(selectedCustomer.deliveredRevenue, language)}
                </strong>
              </div>
            </div>

            <div>
              <h3 className="title-3 font-bold text-ink mb-3">
                {language === 'bn' ? 'অ্যাকাউন্টের অর্ডার' : 'Orders placed while signed in'}
              </h3>
              {ordersLoading ? (
                <div className="py-8 text-center text-muted">
                  <FontAwesomeIcon icon={Icons.spinner} className="animate-spin mr-2" />
                  {language === 'bn' ? 'অর্ডার লোড হচ্ছে...' : 'Loading orders...'}
                </div>
              ) : customerOrders.length === 0 ? (
                <p className="py-8 text-center text-sm text-muted">
                  {language === 'bn' ? 'এই অ্যাকাউন্টে কোনো অর্ডার যুক্ত নেই।' : 'No orders are linked to this account.'}
                </p>
              ) : (
                <div className="overflow-x-auto rounded-xl border border-border">
                  <table className="w-full text-sm text-left">
                    <thead className="bg-surface-alt text-muted caption-4 uppercase">
                      <tr>
                        <th className="px-3 py-2.5">{language === 'bn' ? 'অর্ডার' : 'Order'}</th>
                        <th className="px-3 py-2.5">{language === 'bn' ? 'তারিখ' : 'Date'}</th>
                        <th className="px-3 py-2.5">{language === 'bn' ? 'অবস্থা' : 'Status'}</th>
                        <th className="px-3 py-2.5 text-right">{language === 'bn' ? 'মোট' : 'Total'}</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border">
                      {customerOrders.map((order) => (
                        <tr key={order.id}>
                          <td className="px-3 py-3">
                            <Link to={`/admin/orders/${order.id}`} onClick={() => setSelectedCustomer(null)} className="font-semibold text-quantum hover:underline">
                              {order.orderNumber}
                            </Link>
                          </td>
                          <td className="px-3 py-3 whitespace-nowrap text-muted">{formatDate(order.createdAt)}</td>
                          <td className="px-3 py-3 whitespace-nowrap text-ink">{order.status}</td>
                          <td className="px-3 py-3 whitespace-nowrap text-right font-semibold text-ink">
                            {formatCurrency(order.total, language)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>
        )}
      </Modal>

      <Modal
        isOpen={pendingAction !== null}
        onClose={() => {
          if (!actionLoading) setPendingAction(null);
        }}
        title={pendingAction?.action === 'delete'
          ? (language === 'bn' ? 'গ্রাহক অ্যাকাউন্ট মুছবেন?' : 'Delete customer account?')
          : pendingAction?.action === 'block'
          ? (language === 'bn' ? 'গ্রাহককে ব্লক করবেন?' : 'Block customer?')
          : (language === 'bn' ? 'গ্রাহককে আনব্লক করবেন?' : 'Unblock customer?')}
        maxWidth="md"
      >
        {pendingAction && (
          <div className="space-y-5">
            <p className="text-sm text-muted">
              {pendingAction.action === 'delete'
                ? (language === 'bn'
                  ? `${pendingAction.customer.name}-এর অ্যাকাউন্ট স্থায়ীভাবে মুছে যাবে। আগের অর্ডারগুলো অর্ডার তালিকায় থাকবে, তবে এই অ্যাকাউন্টের সাথে যুক্ত থাকবে না।`
                  : `${pendingAction.customer.name}'s account will be permanently deleted. Existing orders will remain in admin order history but will no longer be linked to this customer account.`)
                : pendingAction.action === 'block'
                ? (language === 'bn'
                  ? `${pendingAction.customer.name} সাইন ইন বা গ্রাহক অ্যাকাউন্ট ব্যবহার করতে পারবেন না। বিদ্যমান অর্ডার সংরক্ষিত থাকবে।`
                  : `${pendingAction.customer.name} will no longer be able to sign in or use customer account features. Existing orders will be kept.`)
                : (language === 'bn'
                  ? `${pendingAction.customer.name} আবার সাইন ইন ও গ্রাহক অ্যাকাউন্ট ব্যবহার করতে পারবেন।`
                  : `${pendingAction.customer.name} will be able to sign in and use customer account features again.`)}
            </p>
            <div className="flex justify-end gap-3">
              <button
                type="button"
                onClick={() => setPendingAction(null)}
                disabled={actionLoading}
                className="btn-base bg-surface border border-border text-ink hover:bg-surface-muted button-md disabled:opacity-60"
              >
                {language === 'bn' ? 'বাতিল' : 'Cancel'}
              </button>
              <button
                type="button"
                onClick={() => void confirmCustomerAction()}
                disabled={actionLoading}
                className={`btn-base button-md text-white disabled:opacity-60 ${
                  pendingAction.action === 'delete'
                    ? 'bg-rose-600 hover:bg-rose-700'
                    : pendingAction.action === 'block'
                    ? 'bg-amber-600 hover:bg-amber-700'
                    : 'bg-emerald-600 hover:bg-emerald-700'
                }`}
              >
                {actionLoading && <FontAwesomeIcon icon={Icons.spinner} className="h-3.5 w-3.5 animate-spin" />}
                <span>{pendingAction.action === 'delete'
                  ? (language === 'bn' ? 'স্থায়ীভাবে মুছুন' : 'Delete permanently')
                  : pendingAction.action === 'block'
                  ? (language === 'bn' ? 'ব্লক করুন' : 'Block customer')
                  : (language === 'bn' ? 'আনব্লক করুন' : 'Unblock customer')}
                </span>
              </button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
};
