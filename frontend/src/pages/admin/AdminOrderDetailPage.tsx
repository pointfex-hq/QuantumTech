import React, { useState, useEffect } from 'react';
import { useParams, Link, useNavigate } from 'react-router-dom';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { orderService } from '../../services/orderService';
import { useToast } from '../../context/ToastContext';
import { useLanguage } from '../../context/LanguageContext';
import { Order, OrderStatus } from '../../types';
import { Icons } from '../../utilities/icons';
import { formatCurrency } from '../../utilities/currency';
import { Modal } from '../../components/Modal';
import { InvoicePrint } from '../../components/InvoicePrint';
import { settingsService } from '../../services/settingsService';

export const AdminOrderDetailPage: React.FC = () => {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { showToast } = useToast();
  const { language, t } = useLanguage();

  const [order, setOrder] = useState<Order | null>(() => {
    return id ? orderService.getOrderById(id) || orderService.getOrderByNumber(id) || null : null;
  });
  const [selectedStatus, setSelectedStatus] = useState<OrderStatus>(() => order?.status || 'Pending');
  const [courier, setCourier] = useState(() => order?.courier || '');
  const [trackingNumber, setTrackingNumber] = useState(() => order?.trackingNumber || '');
  const [internalNote, setInternalNote] = useState(() => order?.internalNote || '');
  const [statusSaving, setStatusSaving] = useState(false);
  const [deliverySaving, setDeliverySaving] = useState(false);
  const [noteSaving, setNoteSaving] = useState(false);
  const messengerUrl = settingsService.getSettings().messengerUrl;

  // Cancellation Modal state
  const [cancelModalOpen, setCancelModalOpen] = useState(false);
  const [cancelReason, setCancelReason] = useState('Customer requested order cancellation');

  // Failed payment confirmation modal
  const [failPaymentModalOpen, setFailPaymentModalOpen] = useState(false);

  const applyOrder = (updated: Order) => {
    setOrder(updated);
    setSelectedStatus(updated.status);
    setCourier(updated.courier || '');
    setTrackingNumber(updated.trackingNumber || '');
    setInternalNote(updated.internalNote || '');
  };

  useEffect(() => {
    if (id) {
      const found = orderService.getOrderById(id) || orderService.getOrderByNumber(id);
      if (found) {
        applyOrder(found);
      } else {
        showToast('Order not found.', 'error');
        navigate('/admin/orders');
      }
    }
  }, [id, navigate, showToast]);

  const refreshOrder = () => {
    if (!order) return;
    const updated = orderService.getOrderById(order.id);
    if (updated) applyOrder(updated);
  };

  // Payment Verification Handler
  const handleVerifyPayment = async (newStatus: 'Verified' | 'Failed') => {
    if (!order) return;
    const res = await orderService.verifyPaymentLive(order.id, newStatus);
    if (!res.success) {
      showToast(res.error || 'Failed to update payment status.', 'error');
      return;
    }
    refreshOrder();
    setFailPaymentModalOpen(false);
    showToast(`Payment marked as ${newStatus}.`, newStatus === 'Verified' ? 'success' : 'warning');
  };

  // Status Progression Handler
  const handleStatusChange = async (newStatus: OrderStatus) => {
    if (!order) return;
    if (newStatus === 'Cancelled') {
      setSelectedStatus(order.status);
      setCancelModalOpen(true);
      return;
    }
    setStatusSaving(true);
    try {
      const res = await orderService.updateOrderStatusLive(order.id, newStatus);
      if (!res.success || !res.order) {
        showToast(res.error || 'Failed to update order status.', 'error');
        return;
      }
      applyOrder(res.order);
      showToast(`Order status updated to ${newStatus}.`, 'success');
    } finally {
      setStatusSaving(false);
    }
  };

  const handleSaveDelivery = async () => {
    if (!order) return;
    setDeliverySaving(true);
    try {
      const res = await orderService.updateOrderDeliveryLive(order.id, courier, trackingNumber);
      if (!res.success || !res.order) {
        showToast(res.error || 'Failed to update delivery details.', 'error');
        return;
      }
      applyOrder(res.order);
      showToast('Delivery details saved.', 'success');
    } finally {
      setDeliverySaving(false);
    }
  };

  const handleSaveInternalNote = async () => {
    if (!order) return;
    setNoteSaving(true);
    try {
      const res = await orderService.updateOrderInternalNoteLive(order.id, internalNote);
      if (!res.success || !res.order) {
        showToast(res.error || 'Failed to save internal note.', 'error');
        return;
      }
      applyOrder(res.order);
      showToast('Internal note saved.', 'success');
    } finally {
      setNoteSaving(false);
    }
  };

  // Confirm Cancellation
  const handleConfirmCancel = async () => {
    if (!order) return;
    if (!cancelReason.trim()) {
      showToast('Please provide a reason for cancellation.', 'error');
      return;
    }
    setStatusSaving(true);
    try {
      const res = await orderService.updateOrderStatusLive(order.id, 'Cancelled', 'Admin', cancelReason, cancelReason);
      if (!res.success || !res.order) {
        showToast(res.error || 'Failed to cancel order.', 'error');
        return;
      }
      applyOrder(res.order);
      setCancelModalOpen(false);
      showToast('Order cancelled and inventory quantities restored to stock.', 'info');
    } finally {
      setStatusSaving(false);
    }
  };

  if (!order) {
    return (
      <div className="flex items-center justify-center p-16">
        <FontAwesomeIcon icon={Icons.spinner} className="h-8 w-8 text-quantum animate-spin" />
      </div>
    );
  }

  const isPendingOld = order.status === 'Pending' && (Date.now() - new Date(order.createdAt).getTime() > 24 * 60 * 60 * 1000);
  const isMobilePayment = order.paymentMethod === 'bKash' || order.paymentMethod === 'Nagad';
  const hasResubmittedPayment = order.paymentStatus === 'Verification pending'
    && (order.history || []).some(
      (entry) => entry.changedBy === 'Customer' && entry.note?.startsWith('Customer resubmitted ')
    );
  const statusOptions: OrderStatus[] = order.status === 'Pending'
    ? ['Pending', 'Confirmed', 'Cancelled']
    : order.status === 'Confirmed'
      ? ['Confirmed', 'Shipped', 'Cancelled']
      : order.status === 'Shipped'
        ? ['Shipped', 'Delivered', 'Cancelled']
        : [order.status];
  const timelineStages: { status: OrderStatus; title: string; detail: string }[] = [
    { status: 'Pending', title: 'Order placed', detail: 'Customer submitted the order' },
    { status: 'Confirmed', title: 'Confirmed by store', detail: 'Order details were confirmed' },
    {
      status: 'Shipped',
      title: 'Shipped with courier',
      detail: order.trackingNumber
        ? `${order.courier ? `${order.courier} · ` : ''}${order.trackingNumber}`
        : 'Parcel handed to the delivery courier',
    },
    {
      status: 'Delivered',
      title: order.paymentMethod === 'COD' ? 'Delivered & cash collected' : 'Delivered',
      detail: order.paymentMethod === 'COD' ? 'Cash collected at the doorstep' : 'Order delivered to customer',
    },
  ];
  const progressStatus = order.status === 'Cancelled'
    ? [...(order.history || [])].reverse().find((entry) => entry.toStatus !== 'Cancelled')?.toStatus || 'Pending'
    : order.status;
  const progressIndex = timelineStages.findIndex((stage) => stage.status === progressStatus);
  const latestHistoryFor = (status: OrderStatus) => {
    const entries = (order.history || []).filter((entry) => entry.toStatus === status);
    return entries[entries.length - 1];
  };
  const paymentLabel = order.paymentMethod === 'COD'
    ? order.paymentStatus === 'Collected' ? 'Collected' : 'Unpaid'
    : order.paymentStatus;

  return (
    <>
    <InvoicePrint order={order} />
    <div className="flex flex-col gap-4 max-w-6xl mx-auto">
      {/* Top Breadcrumb & Action Navigation */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 mb-2">
            <Link to="/admin/orders" className="caption-3 text-muted hover:text-quantum flex items-center gap-1 font-semibold">
              <FontAwesomeIcon icon={Icons.chevronLeft} className="h-2.5 w-2.5" />
              <span>Back to Orders List</span>
            </Link>
          </div>
          <div className="flex flex-wrap items-center gap-2.5">
            <h1 className="heading-5 font-bold text-ink flex flex-wrap items-center gap-2">
              <span>Order</span>
              <span className="font-mono text-ink font-bold">{order.orderNumber}</span>
            </h1>
            <span className={`caption-4 px-2.5 py-1 rounded-full font-bold ${
              order.status === 'Cancelled'
                ? 'bg-rose-100 text-rose-800'
                : order.status === 'Delivered'
                  ? 'bg-emerald-100 text-emerald-800'
                  : order.status === 'Shipped'
                    ? 'bg-indigo-100 text-indigo-800'
                    : order.status === 'Confirmed'
                      ? 'bg-blue-100 text-blue-800'
                      : 'bg-amber-100 text-amber-900'
            }`}>
              {order.status}
            </span>
            {isPendingOld && (
              <span className="caption-5 px-2 py-1 rounded-full bg-amber-50 text-amber-800 font-semibold border border-amber-200">
                Pending over 24h
              </span>
            )}
          </div>
          <p className="caption-4 text-muted mt-1">
            Placed on {new Date(order.createdAt).toLocaleDateString()} at {new Date(order.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
          </p>
        </div>

        {/* Action Header Buttons */}
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => window.print()}
            className="btn-base bg-surface border border-border text-ink hover:bg-surface-muted button-sm font-semibold"
          >
            <FontAwesomeIcon icon={Icons.order} className="h-3.5 w-3.5" />
            <span>Print Invoice</span>
          </button>
          {order.status === 'Pending' && (
            <button
              type="button"
              onClick={() => handleStatusChange('Confirmed')}
              disabled={statusSaving || (isMobilePayment && order.paymentStatus !== 'Verified')}
              className="btn-base bg-quantum text-white hover:bg-quantum-hover button-sm font-semibold disabled:opacity-50 disabled:cursor-not-allowed"
            >
              <FontAwesomeIcon icon={Icons.check} className="h-3.5 w-3.5" />
              <span>Confirm order</span>
            </button>
          )}
        </div>
      </div>

      {/* Main Order Details Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
        {/* Left 8 Cols: Ordered Items, Totals & Timeline */}
        <div className="lg:col-span-8 flex flex-col gap-6">
          {/* Card 1: Ordered Items Table */}
          <div className="bg-surface rounded-2xl border border-border p-4 sm:p-5 shadow-xs">
            <h2 className="title-3 font-bold text-ink mb-3 flex items-center gap-2">
              <FontAwesomeIcon icon={Icons.package} className="h-4 w-4 text-quantum" />
              <span>Items ({order.items.reduce((s, i) => s + i.quantity, 0)})</span>
            </h2>

            <div className="divide-y divide-border">
              {order.items.map((item) => (
                <div key={item.id} className="py-3.5 flex items-center justify-between gap-4">
                  <div className="flex items-center gap-3.5 min-w-0">
                    <img
                      src={item.image || 'https://images.unsplash.com/photo-1583863788434-e58a36330cf0?auto=format&fit=crop&w=150&q=80'}
                      alt={item.productName}
                      className="h-14 w-14 rounded-xl object-cover border border-border flex-shrink-0"
                    />
                    <div className="min-w-0">
                      <span className="font-bold text-ink block text-sm">{item.productName}</span>
                      {item.variantName && (
                        <span className="caption-4 px-2 py-0.5 rounded bg-surface-alt border border-border text-slate-700 font-medium inline-block mt-0.5">
                          Variant: {item.variantName}
                        </span>
                      )}
                      <span className="caption-5 text-muted block mt-1">
                        Unit Price: {formatCurrency(item.unitPrice, 'en')} &times; {item.quantity}
                      </span>
                    </div>
                  </div>

                  <div className="text-right flex-shrink-0">
                    <span className="title-3 font-bold text-ink block">
                      {formatCurrency(item.lineTotal, 'en')}
                    </span>
                    <span className="caption-5 text-muted">
                      Qty: <strong>{item.quantity}</strong>
                    </span>
                  </div>
                </div>
              ))}
            </div>

            {/* Subtotal, Delivery & Total Breakdown */}
            <div className="mt-4 pt-4 border-t border-border flex flex-col gap-2 text-sm">
              <div className="flex justify-between text-muted">
                <span>Subtotal</span>
                <span className="font-semibold text-ink">{formatCurrency(order.subtotal, 'en')}</span>
              </div>
              <div className="flex justify-between text-muted">
                <span>Delivery Charge ({order.area})</span>
                <span className="font-semibold text-ink">{formatCurrency(order.deliveryCharge, 'en')}</span>
              </div>
              {order.couponDiscount && order.couponDiscount > 0 && (
                <div className="flex justify-between text-emerald-700">
                  <span>Discount{order.couponCode ? ` (${order.couponCode})` : ''}</span>
                  <span className="font-semibold">−{formatCurrency(order.couponDiscount, 'en')}</span>
                </div>
              )}
              <div className="flex justify-between text-base font-bold text-ink pt-2 border-t border-border">
                <span>Final Total</span>
                <span className="text-quantum font-bold text-lg">{formatCurrency(order.total, 'en')}</span>
              </div>
            </div>
          </div>

          {/* Card 2: Order timeline */}
          <div className="bg-surface rounded-2xl border border-border p-4 sm:p-5 shadow-xs">
            <h2 className="title-3 font-bold text-ink mb-4 flex items-center gap-2">
              <FontAwesomeIcon icon={Icons.clock} className="h-4 w-4 text-quantum" />
              <span>Order timeline</span>
            </h2>

            {order.status === 'Cancelled' && (
              <div className="mb-3 rounded-xl border border-rose-200 bg-rose-50 p-3 text-xs text-rose-900">
                <strong>Order cancelled.</strong> {order.cancellationReason || 'No cancellation reason was recorded.'}
              </div>
            )}

            <div className="relative ml-1 border-l-2 border-border pl-5">
              {timelineStages.map((stage, index) => {
                const history = latestHistoryFor(stage.status);
                const complete = index <= progressIndex;
                const active = index === progressIndex && order.status !== 'Cancelled';
                return (
                  <div key={stage.status} className={`relative ${index < timelineStages.length - 1 ? 'pb-5' : ''}`}>
                    <span className={`absolute -left-[27px] top-0.5 flex h-3.5 w-3.5 items-center justify-center rounded-full border-2 ${
                      complete ? 'border-quantum bg-quantum' : 'border-border bg-surface'
                    }`}>
                      {complete && <FontAwesomeIcon icon={Icons.check} className="h-2 w-2 text-white" />}
                    </span>
                    <div className="flex flex-col gap-0.5 sm:flex-row sm:items-baseline sm:justify-between">
                      <span className={`text-sm font-semibold ${complete ? 'text-ink' : 'text-muted'}`}>{stage.title}</span>
                      {history?.changedAt && (
                        <time className="caption-5 text-muted">
                          {new Date(history.changedAt).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' })}
                        </time>
                      )}
                    </div>
                    <p className={`caption-4 mt-0.5 ${complete ? 'text-slate-600' : 'text-muted'}`}>
                      {history?.note || stage.detail}
                    </p>
                    {active && <span className="caption-5 mt-1 inline-block font-semibold text-quantum">Current stage</span>}
                  </div>
                );
              })}
            </div>
          </div>

          <div className="bg-surface rounded-2xl border border-border p-4 sm:p-5 shadow-xs">
            <div className="mb-3 flex items-center justify-between gap-3">
              <h2 className="title-3 font-bold text-ink">Internal note</h2>
              <span className="caption-5 text-muted">Visible to admins only</span>
            </div>
            <label htmlFor="order-internal-note" className="sr-only">Internal note</label>
            <textarea
              id="order-internal-note"
              rows={3}
              maxLength={2000}
              value={internalNote}
              onChange={(event) => setInternalNote(event.target.value)}
              placeholder="Add a note for your team..."
              className="w-full resize-y rounded-xl border border-border bg-surface px-3 py-2.5 text-sm text-ink placeholder:text-muted focus:border-quantum focus:outline-none focus:ring-1 focus:ring-quantum"
            />
            <div className="mt-2 flex items-center justify-between gap-3">
              <span className="caption-5 text-muted">{internalNote.length}/2000</span>
              <button
                type="button"
                onClick={handleSaveInternalNote}
                disabled={noteSaving || internalNote === (order.internalNote || '')}
                className="btn-base bg-quantum text-white hover:bg-quantum-hover button-sm font-semibold disabled:cursor-not-allowed disabled:opacity-50"
              >
                {noteSaving ? 'Saving…' : 'Save note'}
              </button>
            </div>
          </div>
        </div>

        {/* Right 4 Cols: Status, Customer, Delivery & Payment */}
        <div className="lg:col-span-4 flex flex-col gap-4">
          <div className="order-1 bg-surface rounded-2xl border border-border p-4 shadow-xs flex flex-col gap-3">
            <h2 className="title-3 font-bold text-ink">Update status</h2>
            <label htmlFor="order-status" className="caption-4 font-semibold text-muted">Order status</label>
            <select
              id="order-status"
              value={selectedStatus}
              disabled={order.status === 'Delivered' || order.status === 'Cancelled' || statusSaving}
              onChange={(event) => {
                const nextStatus = event.target.value as OrderStatus;
                if (nextStatus === 'Cancelled') {
                  setSelectedStatus(order.status);
                  setCancelModalOpen(true);
                } else {
                  setSelectedStatus(nextStatus);
                }
              }}
              className="h-10 w-full rounded-lg border border-border bg-surface px-3 text-sm text-ink focus:border-quantum focus:outline-none focus:ring-1 focus:ring-quantum disabled:opacity-60"
            >
              {statusOptions.map((status) => <option key={status} value={status}>{status}</option>)}
            </select>
            <button
              type="button"
              onClick={() => handleStatusChange(selectedStatus)}
              disabled={statusSaving || selectedStatus === order.status || (isMobilePayment && selectedStatus === 'Confirmed' && order.paymentStatus !== 'Verified')}
              className="btn-base bg-quantum text-white hover:bg-quantum-hover button-sm w-full justify-center font-semibold disabled:cursor-not-allowed disabled:opacity-50"
            >
              {statusSaving ? 'Saving…' : 'Save status'}
            </button>
            {isMobilePayment && order.status === 'Pending' && order.paymentStatus !== 'Verified' && (
              <p className="caption-5 leading-snug text-rose-700">
                Verify the {order.paymentMethod} payment before confirming this order.
              </p>
            )}
            {order.status !== 'Delivered' && order.status !== 'Cancelled' && (
              <button
                type="button"
                onClick={() => setCancelModalOpen(true)}
                className="btn-base border border-rose-200 bg-rose-50 text-rose-700 hover:bg-rose-100 button-sm w-full justify-center font-semibold"
              >
                Cancel order
              </button>
            )}
          </div>

          {/* Card 4: Payment Verification Panel */}
          <div className="order-4 bg-surface rounded-2xl border border-border p-4 shadow-xs flex flex-col gap-3">
            <div className="flex items-center justify-between">
              <h3 className="title-3 font-bold text-ink">Payment Status</h3>
              <span className={`caption-4 px-2.5 py-0.5 rounded-full font-bold ${
                paymentLabel === 'Verified' || paymentLabel === 'Collected'
                  ? 'bg-emerald-100 text-emerald-800'
                  : paymentLabel === 'Failed'
                  ? 'bg-rose-100 text-rose-800'
                  : 'bg-amber-100 text-amber-800'
              }`}>
                {paymentLabel}
              </span>
            </div>

            {hasResubmittedPayment && (
              <div
                role="status"
                className="rounded-xl border border-blue-200 bg-blue-50 p-3 text-xs text-blue-900"
              >
                Customer resubmitted corrected payment details. Review the latest transaction ID and sender number below.
              </div>
            )}

            <div className="p-3.5 rounded-xl bg-surface-alt border border-border flex flex-col gap-2 text-xs">
              <div className="flex justify-between">
                <span className="text-muted">Method:</span>
                <span className="font-bold text-ink">{order.paymentMethod}</span>
              </div>

              {isMobilePayment ? (
                <>
                  <div className="flex justify-between">
                    <span className="text-muted">Sender Mobile:</span>
                    <span className="font-mono font-bold text-ink">{order.senderNumber || order.paymentSender || 'Not provided'}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-muted">Transaction ID:</span>
                    <span className="font-mono font-bold text-quantum">{order.trxId || order.paymentTrxId || 'Not provided'}</span>
                  </div>
                </>
              ) : (
                <p className="caption-4 text-slate-600 mt-1">
                  Cash on Delivery: Payment will be collected in cash by courier at doorstep.
                </p>
              )}
            </div>

            {/* Mobile Verification Actions */}
            {isMobilePayment && (
              <div className="flex flex-col gap-2 pt-2 border-t border-border">
                <span className="caption-5 font-semibold text-slate-600">Verification Actions:</span>
                <div className="flex gap-2">
                  <button
                    type="button"
                    disabled={order.paymentStatus === 'Verified'}
                    onClick={() => handleVerifyPayment('Verified')}
                    className="btn-base bg-emerald-600 text-white hover:bg-emerald-700 button-xsm flex-1 justify-center font-semibold disabled:opacity-50"
                  >
                    <FontAwesomeIcon icon={Icons.check} className="h-3 w-3" />
                    <span>Mark Verified</span>
                  </button>

                  <button
                    type="button"
                    disabled={order.paymentStatus === 'Failed'}
                    onClick={() => setFailPaymentModalOpen(true)}
                    className="btn-base bg-rose-50 border border-rose-200 text-rose-700 hover:bg-rose-100 button-xsm flex-1 justify-center font-semibold disabled:opacity-50"
                  >
                    <FontAwesomeIcon icon={Icons.close} className="h-3 w-3" />
                    <span>Mark Failed</span>
                  </button>
                </div>
              </div>
            )}
          </div>

          {/* Customer */}
          <div className="order-2 bg-surface rounded-2xl border border-border p-4 shadow-xs flex flex-col gap-3">
            <h3 className="title-3 font-bold text-ink flex items-center gap-2">
              <FontAwesomeIcon icon={Icons.user} className="h-3.5 w-3.5 text-quantum" />
              <span>Customer</span>
            </h3>

            <div className="flex flex-col gap-2 text-xs">
              <span className="font-bold text-ink text-sm">{order.customerName}</span>
              <a href={`tel:${order.phone}`} className="font-mono text-xs font-medium text-muted hover:text-quantum">
                <FontAwesomeIcon icon={Icons.phone} className="mr-1.5 h-3 w-3" />
                {order.phone}
              </a>
              <div className="mt-1 grid grid-cols-2 gap-2">
                <a
                  href={`tel:${order.phone}`}
                  className="btn-base justify-center border border-border bg-surface text-ink hover:bg-surface-muted button-sm"
                >
                  <FontAwesomeIcon icon={Icons.phone} className="h-3 w-3" />
                  <span>Call</span>
                </a>
                {messengerUrl && (
                  <a
                    href={messengerUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="btn-base justify-center border border-border bg-surface text-ink hover:bg-surface-muted button-sm"
                  >
                    <FontAwesomeIcon icon={Icons.messenger} className="h-3 w-3 text-blue-600" />
                    <span>Messenger</span>
                  </a>
                )}
              </div>
            </div>
          </div>

          {/* Delivery */}
          <div className="order-3 bg-surface rounded-2xl border border-border p-4 shadow-xs flex flex-col gap-3">
            <div className="flex items-start justify-between gap-2">
              <h3 className="title-3 font-bold text-ink flex items-center gap-2">
                <FontAwesomeIcon icon={Icons.delivery} className="h-3.5 w-3.5 text-quantum" />
                <span>Delivery</span>
              </h3>
              <span className="caption-5 rounded-full bg-blue-50 px-2 py-1 font-semibold text-blue-700">
                {order.area === 'Inside Dhaka' ? '1–2 days' : '2–4 days'}
              </span>
            </div>

            <div>
              <span className="caption-5 text-muted block">Delivery address</span>
              <p className="caption-3 mt-1 rounded-lg border border-border bg-surface-alt p-2.5 leading-relaxed text-slate-700">
                {order.address}, {order.area}
              </p>
            </div>

            {order.note && (
              <div>
                <span className="caption-5 text-muted block">Customer note</span>
                <p className="caption-4 mt-1 rounded-lg border border-amber-200 bg-amber-50/70 p-2.5 italic text-slate-700">
                  {order.note}
                </p>
              </div>
            )}

            <div className="border-t border-border pt-3">
              <label htmlFor="order-courier" className="caption-5 mb-1 block font-semibold text-muted">Courier</label>
              <input
                id="order-courier"
                type="text"
                list="order-courier-options"
                maxLength={80}
                value={courier}
                onChange={(event) => setCourier(event.target.value)}
                className="h-10 w-full rounded-lg border border-border bg-surface px-3 text-sm text-ink focus:border-quantum focus:outline-none focus:ring-1 focus:ring-quantum"
                placeholder="Select or enter courier"
              />
              <datalist id="order-courier-options">
                <option value="Pathao" />
                <option value="Steadfast" />
                <option value="RedX" />
                <option value="Paperfly" />
                <option value="eCourier" />
              </datalist>
            </div>

            <div>
              <label htmlFor="order-tracking-number" className="caption-5 mb-1 block font-semibold text-muted">Tracking number</label>
              <input
                id="order-tracking-number"
                type="text"
                maxLength={120}
                value={trackingNumber}
                onChange={(event) => setTrackingNumber(event.target.value)}
                placeholder="Add after dispatch"
                className="h-10 w-full rounded-lg border border-border bg-surface px-3 text-sm text-ink placeholder:text-muted focus:border-quantum focus:outline-none focus:ring-1 focus:ring-quantum"
              />
            </div>

            <button
              type="button"
              onClick={handleSaveDelivery}
              disabled={deliverySaving || (courier === (order.courier || '') && trackingNumber === (order.trackingNumber || ''))}
              className="btn-base bg-surface border border-border text-ink hover:bg-surface-muted button-sm w-full justify-center font-semibold disabled:cursor-not-allowed disabled:opacity-50"
            >
              {deliverySaving ? 'Saving…' : 'Save delivery details'}
            </button>
          </div>
        </div>
      </div>

      {/* Cancellation Modal */}
      {cancelModalOpen && (
        <Modal
          isOpen={cancelModalOpen}
          onClose={() => setCancelModalOpen(false)}
          title={`Cancel Order ${order.orderNumber}`}
          maxWidth="md"
        >
          <div className="flex flex-col gap-4 text-sm">
            <p className="caption-2 text-slate-700 leading-relaxed">
              Cancelling this order will mark it as Cancelled and immediately return all <strong>{order.items.reduce((s, i) => s + i.quantity, 0)} item(s)</strong> back to product stock.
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
                <option value="Customer requested order cancellation">Customer requested cancellation</option>
                <option value="Customer phone unreachable after 3 attempts">Phone unreachable after 3 attempts</option>
                <option value="Payment verification failed / invalid TrxID">Payment verification failed / invalid TrxID</option>
                <option value="Address outside delivery coverage">Address outside delivery coverage</option>
                <option value="Duplicate order placed by mistake">Duplicate order placed</option>
                <option value="Out of stock / damage detected during dispatch">Damaged item detected during dispatch</option>
              </select>

              <textarea
                rows={2}
                value={cancelReason}
                onChange={(e) => setCancelReason(e.target.value)}
                placeholder="Or specify custom cancellation reason..."
                className="w-full rounded-xl border border-border p-2.5 text-xs text-ink focus:outline-none focus:border-quantum"
              />
            </div>

            <div className="pt-3 border-t border-border flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setCancelModalOpen(false)}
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

      {/* Fail Payment Confirmation Modal */}
      {failPaymentModalOpen && (
        <Modal
          isOpen={failPaymentModalOpen}
          onClose={() => setFailPaymentModalOpen(false)}
          title="Mark Payment as Failed"
          maxWidth="sm"
        >
          <div className="flex flex-col gap-4 text-sm">
            <p className="caption-2 text-slate-700 leading-relaxed">
              Are you sure you want to mark the payment for order <strong>{order.orderNumber}</strong> as Failed? The order will not be eligible for confirmation until a valid payment is verified.
            </p>
            <div className="pt-3 border-t border-border flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setFailPaymentModalOpen(false)}
                className="btn-base bg-surface border border-border text-ink hover:bg-surface-muted button-sm"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => handleVerifyPayment('Failed')}
                className="btn-base bg-rose-600 text-white hover:bg-rose-700 button-sm font-semibold"
              >
                Confirm Payment Failed
              </button>
            </div>
          </div>
        </Modal>
      )}
    </div>
    </>
  );
};
