import React, { useState, useMemo, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { orderService } from '../../services/orderService';
import { useToast } from '../../context/ToastContext';
import { useLanguage } from '../../context/LanguageContext';
import { DeliveryArea, Order, OrderStatus, PaymentMethod, PaymentStatus } from '../../types';
import { Icons } from '../../utilities/icons';
import { formatCurrency, formatNumber } from '../../utilities/currency';
import { Modal } from '../../components/Modal';

type DateRange = 'ALL' | 'TODAY' | '7D' | '30D';
type StatusTab = 'ALL' | OrderStatus;
type PaginationItem = number | 'ellipsis';

const PAGE_SIZE = 10;

const orderStatuses: OrderStatus[] = ['Pending', 'Confirmed', 'Shipped', 'Delivered', 'Cancelled'];
const statusTabs: StatusTab[] = ['ALL', ...orderStatuses];

function statusLabel(status: StatusTab): string {
  if (status === 'ALL') return 'All';
  return status === 'Confirmed' ? 'Processing' : status;
}

function orderStatusClass(status: OrderStatus): string {
  if (status === 'Pending') return 'bg-amber-50 text-amber-700';
  if (status === 'Confirmed') return 'bg-blue-50 text-blue-700';
  if (status === 'Shipped') return 'bg-indigo-50 text-indigo-700';
  if (status === 'Delivered') return 'bg-emerald-50 text-emerald-700';
  return 'bg-rose-50 text-rose-700';
}

function paymentStatusClass(status: PaymentStatus): string {
  if (status === 'Verified' || status === 'Not required') return 'bg-emerald-50 text-emerald-700';
  if (status === 'Failed') return 'bg-rose-50 text-rose-700';
  if (status === 'Pending collection') return 'bg-blue-50 text-blue-700';
  return 'bg-amber-50 text-amber-700';
}

function csvCell(value: string | number): string {
  const text = String(value);
  const safeText = /^[\t\r\n ]*[=+\-@]/.test(text) ? `'${text}` : text;
  return `"${safeText.replace(/"/g, '""')}"`;
}

function dateRangeStart(range: DateRange): Date | null {
  if (range === 'ALL') return null;
  const start = new Date();
  start.setHours(0, 0, 0, 0);
  if (range === '7D') start.setDate(start.getDate() - 6);
  if (range === '30D') start.setDate(start.getDate() - 29);
  return start;
}

export const AdminOrdersPage: React.FC = () => {
  const { language, t } = useLanguage();
  const [orders, setOrders] = useState<Order[]>(() => orderService.getOrders());
  const [statusFilter, setStatusFilter] = useState<StatusTab>('ALL');
  const [paymentFilter, setPaymentFilter] = useState<PaymentMethod | 'ALL'>('ALL');
  const [deliveryFilter, setDeliveryFilter] = useState<DeliveryArea | 'ALL'>('ALL');
  const [dateRange, setDateRange] = useState<DateRange>('ALL');
  const [searchQuery, setSearchQuery] = useState('');
  const [page, setPage] = useState(1);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);

  // Quick cancel modal
  const [orderToCancel, setOrderToCancel] = useState<Order | null>(null);
  const [cancelReason, setCancelReason] = useState('Customer requested order cancellation');

  const { showToast } = useToast();

  const refreshOrders = () => {
    setOrders(orderService.getOrders());
  };

  useEffect(() => {
    const handleUpdate = () => refreshOrders();
    window.addEventListener('quantum_orders_updated', handleUpdate);
    return () => window.removeEventListener('quantum_orders_updated', handleUpdate);
  }, []);

  const oneDayAgo = Date.now() - 24 * 60 * 60 * 1000;
  const pendingCount = orders.filter((order) => order.status === 'Pending').length;
  const oldPendingCount = orders.filter((order) =>
    order.status === 'Pending' && new Date(order.createdAt).getTime() < oneDayAgo
  ).length;
  const statusCounts = useMemo(() => {
    const counts: Record<OrderStatus, number> = {
      Pending: 0,
      Confirmed: 0,
      Shipped: 0,
      Delivered: 0,
      Cancelled: 0,
    };
    for (const order of orders) counts[order.status] += 1;
    return counts;
  }, [orders]);

  const filteredOrders = useMemo(() => {
    let result = [...orders];
    if (statusFilter !== 'ALL') {
      result = result.filter((order) => order.status === statusFilter);
    }
    if (paymentFilter !== 'ALL') {
      result = result.filter((order) => order.paymentMethod === paymentFilter);
    }
    if (deliveryFilter !== 'ALL') {
      result = result.filter((order) => order.area === deliveryFilter);
    }
    const startDate = dateRangeStart(dateRange);
    if (startDate) {
      result = result.filter((order) => {
        const createdAt = new Date(order.createdAt).getTime();
        return Number.isFinite(createdAt) && createdAt >= startDate.getTime();
      });
    }
    if (searchQuery.trim()) {
      const q = searchQuery.trim().toLowerCase();
      const phoneQuery = q.replace(/[\s-]/g, '');
      result = result.filter((order) =>
        order.orderNumber.toLowerCase().includes(q)
        || order.phone.replace(/[\s-]/g, '').includes(phoneQuery)
        || order.customerName.toLowerCase().includes(q)
      );
    }
    return result;
  }, [orders, statusFilter, paymentFilter, deliveryFilter, dateRange, searchQuery]);

  const pageCount = Math.max(1, Math.ceil(filteredOrders.length / PAGE_SIZE));
  const currentPage = Math.min(page, pageCount);
  const pageOrders = filteredOrders.slice((currentPage - 1) * PAGE_SIZE, currentPage * PAGE_SIZE);
  const startItem = filteredOrders.length === 0 ? 0 : (currentPage - 1) * PAGE_SIZE + 1;
  const endItem = Math.min(currentPage * PAGE_SIZE, filteredOrders.length);
  const allPageSelected = pageOrders.length > 0
    && pageOrders.every((order) => selectedIds.includes(order.id));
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

  const resetPageAndSelection = () => {
    setPage(1);
    setSelectedIds([]);
  };

  const handleExportCsv = () => {
    const exportOrders = selectedIds.length > 0
      ? filteredOrders.filter((order) => selectedIds.includes(order.id))
      : filteredOrders;
    if (exportOrders.length === 0) {
      showToast('There are no orders to export for these filters.', 'info');
      return;
    }

    const rows = [
      ['Order number', 'Customer', 'Mobile', 'Date', 'Delivery zone', 'Payment method', 'Payment status', 'Subtotal', 'Delivery charge', 'Total', 'Order status'],
      ...exportOrders.map((order) => [
        order.orderNumber,
        order.customerName,
        order.phone,
        order.createdAt,
        order.area,
        order.paymentMethod,
        order.paymentStatus,
        order.subtotal,
        order.deliveryCharge,
        order.total,
        statusLabel(order.status),
      ]),
    ];
    const csv = `\uFEFF${rows.map((row) => row.map(csvCell).join(',')).join('\r\n')}`;
    const url = window.URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
    const link = document.createElement('a');
    link.href = url;
    link.download = `quantumtech-orders-${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    window.setTimeout(() => window.URL.revokeObjectURL(url), 0);
  };

  const handleConfirmCancel = async () => {
    if (!orderToCancel) return;
    if (!cancelReason.trim()) {
      showToast('Please specify a cancellation reason.', 'error');
      return;
    }

    const res = await orderService.updateOrderStatusLive(orderToCancel.id, 'Cancelled', 'Admin', cancelReason, cancelReason);
    if (!res.success) {
      showToast(res.error || 'Failed to cancel order.', 'error');
      return;
    }

    refreshOrders();
    setOrderToCancel(null);
    showToast(`Order ${orderToCancel.orderNumber} cancelled. Inventory restored to stock.`, 'info');
  };

  return (
    <div className="flex flex-col gap-6">
      <header className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="heading-4 sm:heading-3 font-bold text-ink">{t.admin.orders.title}</h1>
          <p className="caption-2 mt-1 text-muted">
            {formatNumber(orders.length, language)} orders · {formatNumber(pendingCount, language)} waiting for confirmation
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {oldPendingCount > 0 && (
            <span className="inline-flex items-center gap-1.5 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 caption-4 font-semibold text-rose-700">
              <FontAwesomeIcon icon={Icons.warning} className="h-3.5 w-3.5" />
              {formatNumber(oldPendingCount, language)} orders over 24h
            </span>
          )}
          <button
            type="button"
            onClick={handleExportCsv}
            className="btn-base bg-surface border border-border text-ink hover:bg-surface-muted button-sm font-semibold"
          >
            <FontAwesomeIcon icon={Icons.download} className="h-3.5 w-3.5" />
            <span>Export CSV</span>
          </button>
        </div>
      </header>

      <nav aria-label="Filter orders by status" className="flex flex-wrap gap-2">
        {statusTabs.map((status) => {
          const count = status === 'ALL' ? orders.length : statusCounts[status];
          return (
            <button
              key={status}
              type="button"
              aria-pressed={statusFilter === status}
              onClick={() => {
                setStatusFilter(status);
                resetPageAndSelection();
              }}
              className={`inline-flex items-center gap-2 rounded-full border px-3.5 py-2 caption-3 font-semibold transition-colors ${
                statusFilter === status
                  ? 'border-quantum bg-quantum text-white shadow-sm'
                  : 'border-border bg-surface text-muted hover:border-quantum/40 hover:text-ink'
              }`}
            >
              <span>{statusLabel(status)}</span>
              <span className={`rounded-full px-1.5 py-0.5 caption-5 ${
                statusFilter === status ? 'bg-white/20 text-white' : 'bg-surface-alt text-muted'
              }`}>
                {formatNumber(count, language)}
              </span>
            </button>
          );
        })}
      </nav>

      <section
        aria-label="Order filters"
        className="grid grid-cols-1 gap-2.5 rounded-2xl border border-border bg-surface p-3 shadow-xs sm:grid-cols-2 xl:grid-cols-[minmax(240px,1.4fr)_repeat(3,minmax(130px,1fr))]"
      >
        <div className="relative">
          <label htmlFor="order-search" className="sr-only">Search orders</label>
          <input
            id="order-search"
            type="search"
            value={searchQuery}
            onChange={(event) => {
              setSearchQuery(event.target.value);
              resetPageAndSelection();
            }}
            placeholder="Search order number, customer, or mobile"
            className="h-10 w-full rounded-xl border border-border bg-surface py-2 pl-9 pr-9 text-sm text-ink placeholder:text-muted focus:border-quantum focus:outline-none focus:ring-1 focus:ring-quantum"
          />
          <FontAwesomeIcon
            icon={Icons.search}
            className="absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted"
          />
          {searchQuery && (
            <button
              type="button"
              aria-label="Clear order search"
              onClick={() => {
                setSearchQuery('');
                resetPageAndSelection();
              }}
              className="absolute right-3 top-1/2 -translate-y-1/2 text-muted hover:text-ink"
            >
              <FontAwesomeIcon icon={Icons.close} className="h-3 w-3" />
            </button>
          )}
        </div>

        <label className="relative">
          <span className="sr-only">Filter by payment method</span>
          <select
            value={paymentFilter}
            onChange={(event) => {
              const value = event.target.value;
              setPaymentFilter(value === 'COD' || value === 'bKash' || value === 'Nagad' ? value : 'ALL');
              resetPageAndSelection();
            }}
            className="h-10 w-full rounded-xl border border-border bg-surface px-3 text-sm text-ink focus:border-quantum focus:outline-none focus:ring-1 focus:ring-quantum"
          >
            <option value="ALL">Any payment</option>
            <option value="COD">Cash on Delivery</option>
            <option value="bKash">bKash</option>
            <option value="Nagad">Nagad</option>
          </select>
        </label>

        <label className="relative">
          <span className="sr-only">Filter by delivery zone</span>
          <select
            value={deliveryFilter}
            onChange={(event) => {
              const value = event.target.value;
              setDeliveryFilter(value === 'Inside Dhaka' || value === 'Outside Dhaka' ? value : 'ALL');
              resetPageAndSelection();
            }}
            className="h-10 w-full rounded-xl border border-border bg-surface px-3 text-sm text-ink focus:border-quantum focus:outline-none focus:ring-1 focus:ring-quantum"
          >
            <option value="ALL">Any zone</option>
            <option value="Inside Dhaka">Inside Dhaka</option>
            <option value="Outside Dhaka">Outside Dhaka</option>
          </select>
        </label>

        <label className="relative">
          <span className="sr-only">Filter by order date</span>
          <select
            value={dateRange}
            onChange={(event) => {
              const value = event.target.value;
              setDateRange(value === 'TODAY' || value === '7D' || value === '30D' ? value : 'ALL');
              resetPageAndSelection();
            }}
            className="h-10 w-full rounded-xl border border-border bg-surface px-3 text-sm text-ink focus:border-quantum focus:outline-none focus:ring-1 focus:ring-quantum"
          >
            <option value="ALL">Any date</option>
            <option value="TODAY">Today</option>
            <option value="7D">Last 7 days</option>
            <option value="30D">Last 30 days</option>
          </select>
        </label>
      </section>

      <section className="overflow-hidden rounded-2xl border border-border bg-surface shadow-xs">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[1040px] text-left text-sm">
            <thead className="border-b border-border bg-surface-alt">
              <tr className="caption-4 font-semibold uppercase tracking-wide text-muted">
                <th scope="col" className="w-10 py-3 pl-4 pr-1">
                  <input
                    type="checkbox"
                    checked={allPageSelected}
                    onChange={(event) => {
                      const pageIds = new Set(pageOrders.map((order) => order.id));
                      setSelectedIds((current) => event.target.checked
                        ? [...new Set([...current, ...pageIds])]
                        : current.filter((id) => !pageIds.has(id))
                      );
                    }}
                    aria-label="Select all orders on this page"
                    className="h-4 w-4 rounded border-border accent-quantum"
                  />
                </th>
                <th scope="col" className="py-3 px-3">Order</th>
                <th scope="col" className="py-3 px-3">Customer</th>
                <th scope="col" className="py-3 px-3">Mobile</th>
                <th scope="col" className="py-3 px-3">Date</th>
                <th scope="col" className="py-3 px-3">Zone</th>
                <th scope="col" className="py-3 px-3">Payment</th>
                <th scope="col" className="py-3 px-3">Total</th>
                <th scope="col" className="py-3 px-3">Status</th>
                <th scope="col" className="py-3 pl-3 pr-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {pageOrders.length === 0 ? (
                <tr>
                  <td colSpan={10} className="px-4 py-14 text-center">
                    <FontAwesomeIcon icon={Icons.order} className="mb-3 h-8 w-8 text-slate-300" />
                    <p className="font-semibold text-ink">No orders found</p>
                    <p className="caption-3 mt-1 text-muted">Try adjusting the filters or search terms.</p>
                  </td>
                </tr>
              ) : pageOrders.map((order) => {
                const createdAt = new Date(order.createdAt);
                const isPendingOld = order.status === 'Pending' && createdAt.getTime() < oneDayAgo;
                const locale = language === 'bn' ? 'bn-BD' : 'en-US';
                return (
                  <tr
                    key={order.id}
                    className={`transition-colors hover:bg-surface-alt/70 ${
                      isPendingOld ? 'bg-amber-50/50' : ''
                    }`}
                  >
                    <td className="py-3 pl-4 pr-1">
                      <input
                        type="checkbox"
                        checked={selectedIds.includes(order.id)}
                        onChange={(event) => setSelectedIds((current) => event.target.checked
                          ? [...new Set([...current, order.id])]
                          : current.filter((id) => id !== order.id)
                        )}
                        aria-label={`Select order ${order.orderNumber}`}
                        className="h-4 w-4 rounded border-border accent-quantum"
                      />
                    </td>
                    <td className="py-3 px-3 whitespace-nowrap">
                      <Link
                        to={`/admin/orders/${order.id}`}
                        className="font-mono font-semibold text-quantum hover:underline"
                      >
                        {order.orderNumber}
                      </Link>
                      {isPendingOld && (
                        <span className="mt-1 block w-fit rounded-full bg-amber-100 px-2 py-0.5 caption-5 font-semibold text-amber-800">
                          Over 24h
                        </span>
                      )}
                    </td>
                    <td className="py-3 px-3 whitespace-nowrap font-medium text-ink">
                      {order.customerName}
                    </td>
                    <td className="py-3 px-3 whitespace-nowrap font-mono caption-4 text-muted">
                      <a href={`tel:${order.phone}`} className="hover:text-quantum hover:underline">
                        {order.phone}
                      </a>
                    </td>
                    <td className="py-3 px-3 whitespace-nowrap">
                      <span className="block font-medium text-ink">
                        {Number.isFinite(createdAt.getTime())
                          ? createdAt.toLocaleDateString(locale, { day: 'numeric', month: 'short' })
                          : '—'}
                      </span>
                      <span className="caption-5 text-muted">
                        {Number.isFinite(createdAt.getTime())
                          ? createdAt.toLocaleTimeString(locale, { hour: '2-digit', minute: '2-digit' })
                          : ''}
                      </span>
                    </td>
                    <td className="py-3 px-3 whitespace-nowrap caption-4 text-muted">
                      <span className="inline-flex items-center gap-1.5">
                        <FontAwesomeIcon icon={Icons.location} className="h-3 w-3 text-slate-400" />
                        {order.area}
                      </span>
                    </td>
                    <td className="py-3 px-3 whitespace-nowrap">
                      <span className="block caption-3 font-semibold text-ink">{order.paymentMethod}</span>
                      <span className={`mt-1 inline-flex rounded-full px-2 py-0.5 caption-5 font-semibold ${paymentStatusClass(order.paymentStatus)}`}>
                        {order.paymentStatus}
                      </span>
                      {(order.trxId || order.paymentTrxId) && (
                        <span className="mt-1 block truncate caption-5 font-mono text-muted" title="Transaction ID">
                          {order.trxId || order.paymentTrxId}
                        </span>
                      )}
                    </td>
                    <td className="py-3 px-3 whitespace-nowrap font-semibold text-ink">
                      {formatCurrency(order.total, language)}
                    </td>
                    <td className="py-3 px-3 whitespace-nowrap">
                      <span className={`inline-flex rounded-full px-2.5 py-1 caption-5 font-semibold ${orderStatusClass(order.status)}`}>
                        {statusLabel(order.status)}
                      </span>
                    </td>
                    <td className="py-3 pl-3 pr-4">
                      <div className="flex items-center justify-end gap-1">
                        <Link
                          to={`/admin/orders/${order.id}`}
                          aria-label={`View order ${order.orderNumber}`}
                          title="View order"
                          className="flex h-8 w-8 items-center justify-center rounded-lg text-slate-500 hover:bg-surface-alt hover:text-ink"
                        >
                          <FontAwesomeIcon icon={Icons.eye} className="h-3.5 w-3.5" />
                        </Link>
                        {order.status !== 'Delivered' && order.status !== 'Cancelled' && (
                          <button
                            type="button"
                            onClick={() => {
                              setOrderToCancel(order);
                              setCancelReason('Customer requested order cancellation');
                            }}
                            aria-label={`Cancel order ${order.orderNumber}`}
                            title="Cancel order"
                            className="flex h-8 w-8 items-center justify-center rounded-lg text-slate-500 hover:bg-rose-50 hover:text-rose-700"
                          >
                            <FontAwesomeIcon icon={Icons.close} className="h-3.5 w-3.5" />
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        <div className="flex flex-col gap-3 border-t border-border px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex flex-wrap items-center gap-3">
            <p className="caption-4 text-muted">
              Showing {formatNumber(startItem, language)}–{formatNumber(endItem, language)} of {formatNumber(filteredOrders.length, language)}
            </p>
            {selectedIds.length > 0 && (
              <>
                <span className="caption-4 font-semibold text-quantum">
                  {formatNumber(selectedIds.length, language)} selected
                </span>
                <button
                  type="button"
                  onClick={() => setSelectedIds([])}
                  className="caption-4 font-semibold text-muted hover:text-ink"
                >
                  Clear selection
                </button>
              </>
            )}
          </div>
          <nav aria-label="Order pages" className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => setPage((current) => Math.max(1, current - 1))}
              disabled={currentPage === 1}
              aria-label="Previous page"
              className="flex h-8 w-8 items-center justify-center rounded-lg border border-border text-muted hover:bg-surface-alt disabled:cursor-not-allowed disabled:opacity-40"
            >
              <FontAwesomeIcon icon={Icons.chevronLeft} className="h-3 w-3" />
            </button>
            {paginationItems.map((item, index) => item === 'ellipsis' ? (
              <span key={`ellipsis-${index}`} className="px-1 caption-4 text-muted">…</span>
            ) : (
              <button
                key={item}
                type="button"
                onClick={() => setPage(item)}
                aria-current={currentPage === item ? 'page' : undefined}
                aria-label={`Page ${item}`}
                className={`flex h-8 min-w-8 items-center justify-center rounded-lg px-2 caption-4 font-semibold ${
                  currentPage === item
                    ? 'bg-quantum text-white'
                    : 'text-muted hover:bg-surface-alt hover:text-ink'
                }`}
              >
                {formatNumber(item, language)}
              </button>
            ))}
            <button
              type="button"
              onClick={() => setPage((current) => Math.min(pageCount, current + 1))}
              disabled={currentPage === pageCount}
              aria-label="Next page"
              className="flex h-8 w-8 items-center justify-center rounded-lg border border-border text-muted hover:bg-surface-alt disabled:cursor-not-allowed disabled:opacity-40"
            >
              <FontAwesomeIcon icon={Icons.chevronRight} className="h-3 w-3" />
            </button>
          </nav>
        </div>
      </section>

      {/* Cancellation Modal */}
      {orderToCancel && (
        <Modal
          isOpen={!!orderToCancel}
          onClose={() => setOrderToCancel(null)}
          title={`Cancel Order ${orderToCancel.orderNumber}`}
          maxWidth="md"
        >
          <div className="flex flex-col gap-4 text-sm">
            <p className="caption-2 text-slate-700 leading-relaxed">
              Cancelling order <strong>{orderToCancel.orderNumber}</strong> will restore all {orderToCancel.items.reduce((s, i) => s + i.quantity, 0)} item(s) back to inventory.
            </p>

            <div>
              <label className="caption-3 font-semibold text-ink block mb-1">
                Cancellation Reason <span className="text-error">*</span>
              </label>
              <select
                value={cancelReason}
                onChange={(e) => setCancelReason(e.target.value)}
                className="w-full rounded-xl border border-border p-2.5 text-xs text-ink bg-surface mb-2 focus:outline-none focus:border-quantum"
              >
                <option value="Customer requested cancellation">Customer requested cancellation</option>
                <option value="Phone unreachable after 3 attempts">Phone unreachable after 3 attempts</option>
                <option value="Payment verification failed / invalid TrxID">Payment verification failed / invalid TrxID</option>
                <option value="Address outside delivery coverage">Address outside delivery coverage</option>
                <option value="Duplicate order placed by mistake">Duplicate order placed</option>
              </select>
            </div>

            <div className="pt-3 border-t border-border flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setOrderToCancel(null)}
                className="btn-base bg-surface border border-border text-ink hover:bg-surface-muted button-sm"
              >
                Keep Order
              </button>
              <button
                type="button"
                onClick={handleConfirmCancel}
                className="btn-base bg-rose-600 text-white hover:bg-rose-700 button-sm font-semibold"
              >
                Confirm Cancellation
              </button>
            </div>
          </div>
        </Modal>
      )}
    </div>
  );
};
