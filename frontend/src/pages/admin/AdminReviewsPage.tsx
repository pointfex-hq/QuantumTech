import React, { useEffect, useMemo, useState } from 'react';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { Modal } from '../../components/Modal';
import { useToast } from '../../context/ToastContext';
import { Review, StoreSettings } from '../../types';
import { reviewService } from '../../services/reviewService';
import { settingsService } from '../../services/settingsService';
import { Icons } from '../../utilities/icons';
import { AdminSwitch } from '../../components/AdminSwitch';

type ReviewTab = 'All' | 'Pending' | 'Approved' | 'Reported' | 'Rejected';
type ReviewSettingKey = 'reviewApprovalRequired' | 'reviewVerifiedPurchaseRequired' | 'reviewEmailAlerts';
const PAGE_SIZE = 8;

const csvValue = (value: string | number | boolean | undefined): string => {
  let text = String(value ?? '');
  if (/^[\s]*[=+\-@]/.test(text)) text = `'${text}`;
  return `"${text.replace(/"/g, '""')}"`;
};

const initials = (name: string): string =>
  name.trim().split(/\s+/).slice(0, 2).map((part) => part[0] || '').join('').toUpperCase();

export const AdminReviewsPage: React.FC = () => {
  const [reviews, setReviews] = useState<Review[]>(() => reviewService.getAllReviewsAdmin());
  const [settings, setSettings] = useState<StoreSettings>(() => settingsService.getSettings());
  const [activeTab, setActiveTab] = useState<ReviewTab>('All');
  const [ratingFilter, setRatingFilter] = useState('All ratings');
  const [sortBy, setSortBy] = useState<'newest' | 'oldest'>('newest');
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(0);
  const [selectedReview, setSelectedReview] = useState<Review | null>(null);
  const [reviewToDelete, setReviewToDelete] = useState<Review | null>(null);
  const [replyTarget, setReplyTarget] = useState<Review | null>(null);
  const [replyText, setReplyText] = useState('');
  const [lightboxImage, setLightboxImage] = useState<string | null>(null);
  const [savingSetting, setSavingSetting] = useState<ReviewSettingKey | null>(null);
  const [isSavingReply, setIsSavingReply] = useState(false);
  const { showToast } = useToast();

  const refreshReviews = () => {
    const updated = reviewService.getAllReviewsAdmin();
    setReviews(updated);
    setSelectedReview((selected) => selected ? updated.find((review) => review.id === selected.id) || null : null);
    setReplyTarget((target) => target ? updated.find((review) => review.id === target.id) || null : null);
  };

  useEffect(() => {
    const refresh = () => {
      refreshReviews();
      setSettings(settingsService.getSettings());
    };
    window.addEventListener('quantum_reviews_updated', refresh);
    window.addEventListener('quantum_settings_updated', refresh);
    return () => {
      window.removeEventListener('quantum_reviews_updated', refresh);
      window.removeEventListener('quantum_settings_updated', refresh);
    };
  }, []);

  const counts = useMemo(() => ({
    All: reviews.length,
    Pending: reviews.filter((review) => review.status === 'Pending').length,
    Approved: reviews.filter((review) => review.status === 'Approved').length,
    Reported: reviews.filter((review) => review.reported).length,
    Rejected: reviews.filter((review) => review.status === 'Rejected').length,
  }), [reviews]);

  const approvedReviews = useMemo(() => reviews.filter((review) => review.status === 'Approved'), [reviews]);
  const averageRating = approvedReviews.length
    ? approvedReviews.reduce((total, review) => total + review.rating, 0) / approvedReviews.length
    : 0;
  const ratingDistribution = [5, 4, 3, 2, 1].map((rating) => {
    const count = approvedReviews.filter((review) => Math.round(review.rating) === rating).length;
    return { rating, count, percentage: approvedReviews.length ? Math.round((count / approvedReviews.length) * 100) : 0 };
  });

  const filteredReviews = useMemo(() => reviews
    .filter((review) => {
      if (activeTab === 'Reported' && !review.reported) return false;
      if (activeTab !== 'All' && activeTab !== 'Reported' && review.status !== activeTab) return false;
      if (ratingFilter !== 'All ratings' && Math.round(review.rating) !== Number(ratingFilter)) return false;
      const query = search.trim().toLowerCase();
      if (!query) return true;
      return [
        review.reviewerName,
        review.customerEmail,
        review.orderNumber,
        review.title,
        review.comment,
        review.productName,
      ].some((value) => value?.toLowerCase().includes(query));
    })
    .sort((a, b) => {
      const difference = new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime();
      return sortBy === 'newest' ? -difference : difference;
    }), [activeTab, ratingFilter, reviews, search, sortBy]);

  useEffect(() => setPage(0), [activeTab, ratingFilter, search, sortBy]);
  const pageCount = Math.ceil(filteredReviews.length / PAGE_SIZE);
  const visibleReviews = filteredReviews.slice(page * PAGE_SIZE, (page + 1) * PAGE_SIZE);

  const handleModerate = async (id: string, status: 'Approved' | 'Rejected') => {
    try {
      await reviewService.moderateReview(id, status, 'Admin');
      refreshReviews();
      showToast(status === 'Approved' ? 'Review approved and published.' : 'Review rejected.', status === 'Approved' ? 'success' : 'info');
    } catch (error) {
      showToast(error instanceof Error ? error.message : 'Failed to update review.', 'error');
    }
  };

  const handleDelete = async () => {
    if (!reviewToDelete) return;
    try {
      await reviewService.deleteReview(reviewToDelete.id);
      setReviewToDelete(null);
      refreshReviews();
      showToast('Customer review permanently deleted.', 'info');
    } catch (error) {
      showToast(error instanceof Error ? error.message : 'Failed to delete review.', 'error');
    }
  };

  const handleSaveReply = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!replyTarget || !replyText.trim()) return;
    setIsSavingReply(true);
    try {
      await reviewService.replyToReview(replyTarget.id, replyText.trim(), 'Admin');
      refreshReviews();
      setReplyTarget(null);
      setReplyText('');
      showToast('Your reply has been saved.', 'success');
    } catch (error) {
      showToast(error instanceof Error ? error.message : 'Failed to save reply.', 'error');
    } finally {
      setIsSavingReply(false);
    }
  };

  const handleSettingChange = async (key: ReviewSettingKey, value: boolean) => {
    const previous = settings;
    const updated = { ...previous, [key]: value };
    setSettings(updated);
    setSavingSetting(key);
    try {
      const saved = await settingsService.saveSettings(updated);
      setSettings(saved);
      showToast('Review settings saved.', 'success');
    } catch (error) {
      setSettings(previous);
      showToast(error instanceof Error ? error.message : 'Failed to save review settings.', 'error');
    } finally {
      setSavingSetting(null);
    }
  };

  const exportCsv = () => {
    const rows = [
      ['Reviewer', 'Email', 'Product', 'Rating', 'Title', 'Review', 'Status', 'Reported', 'Verified purchase', 'Date'],
      ...filteredReviews.map((review) => [
        review.reviewerName,
        review.customerEmail || '',
        review.productName || '',
        review.rating,
        review.title,
        review.comment,
        review.status,
        review.reported ? 'Yes' : 'No',
        review.isVerifiedPurchase ? 'Yes' : 'No',
        review.createdAt,
      ]),
    ];
    const csv = rows.map((row) => row.map(csvValue).join(',')).join('\r\n');
    const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8;' }));
    const link = document.createElement('a');
    link.href = url;
    link.download = 'quantumtech-reviews.csv';
    link.click();
    URL.revokeObjectURL(url);
  };

  const tabs: ReviewTab[] = ['All', 'Pending', 'Approved', 'Reported', 'Rejected'];

  return (
    <div className="flex flex-col gap-6">
      <header className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <p className="caption-4 font-semibold text-quantum uppercase tracking-wider mb-1">Customer feedback</p>
          <h1 className="heading-4 sm:heading-3 font-bold text-ink">Reviews</h1>
          <p className="caption-2 text-muted mt-1">Manage customer feedback, replies, and review policies.</p>
        </div>
        <button type="button" onClick={exportCsv} className="btn-base bg-surface border border-border text-ink hover:bg-surface-muted button-sm font-semibold self-start sm:self-auto">
          <FontAwesomeIcon icon={Icons.download} className="h-3.5 w-3.5" />
          Export CSV
        </button>
      </header>

      <div className="grid grid-cols-2 xl:grid-cols-4 gap-3">
        <div className="bg-surface border border-border rounded-2xl p-4">
          <p className="caption-3 text-muted">Published reviews</p>
          <p className="heading-4 font-bold text-ink mt-1">{approvedReviews.length}</p>
        </div>
        <div className="bg-surface border border-border rounded-2xl p-4">
          <p className="caption-3 text-muted">Average rating</p>
          <p className="heading-4 font-bold text-ink mt-1 flex items-center gap-2">
            {approvedReviews.length ? averageRating.toFixed(1) : '—'}
            <FontAwesomeIcon icon={Icons.star} className="text-amber-400 text-base" />
          </p>
        </div>
        <div className="bg-surface border border-border rounded-2xl p-4">
          <p className="caption-3 text-muted">Awaiting approval</p>
          <p className="heading-4 font-bold text-amber-600 mt-1">{counts.Pending}</p>
        </div>
        <div className="bg-surface border border-border rounded-2xl p-4">
          <p className="caption-3 text-muted">Reported reviews</p>
          <p className="heading-4 font-bold text-rose-600 mt-1">{counts.Reported}</p>
        </div>
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-[minmax(0,1fr)_300px] gap-5 items-start">
        <section className="min-w-0 flex flex-col gap-4">
          <div className="bg-surface border border-border rounded-2xl p-3 sm:p-4 flex flex-col gap-3">
            <div className="flex gap-2 overflow-x-auto pb-1 scrollbar-none">
              {tabs.map((tab) => (
                <button
                  key={tab}
                  type="button"
                  onClick={() => setActiveTab(tab)}
                  className={`px-3 py-2 rounded-xl text-xs font-semibold whitespace-nowrap transition-colors ${
                    activeTab === tab ? 'bg-quantum text-white' : 'bg-surface-alt text-slate-700 hover:bg-slate-200'
                  }`}
                >
                  {tab} <span className="ml-1 opacity-80">{counts[tab]}</span>
                </button>
              ))}
            </div>
            <div className="flex flex-col sm:flex-row gap-2">
              <label className="relative flex-1">
                <FontAwesomeIcon icon={Icons.search} className="absolute left-3 top-1/2 -translate-y-1/2 text-muted text-xs" />
                <input
                  value={search}
                  onChange={(event) => setSearch(event.target.value)}
                  placeholder="Search reviews, customers, products..."
                  className="w-full rounded-xl border border-border pl-9 pr-3 py-2.5 text-sm bg-surface text-ink focus:outline-none focus:border-quantum"
                />
              </label>
              <select
                aria-label="Filter by rating"
                value={ratingFilter}
                onChange={(event) => setRatingFilter(event.target.value)}
                className="rounded-xl border border-border px-3 py-2.5 text-sm text-ink bg-surface focus:outline-none focus:border-quantum"
              >
                <option>All ratings</option>
                {[5, 4, 3, 2, 1].map((rating) => <option key={rating} value={String(rating)}>{rating} stars</option>)}
              </select>
              <select
                aria-label="Sort reviews"
                value={sortBy}
                onChange={(event) => setSortBy(event.target.value as 'newest' | 'oldest')}
                className="rounded-xl border border-border px-3 py-2.5 text-sm text-ink bg-surface focus:outline-none focus:border-quantum"
              >
                <option value="newest">Newest first</option>
                <option value="oldest">Oldest first</option>
              </select>
            </div>
          </div>

          {visibleReviews.length === 0 ? (
            <div className="bg-surface border border-dashed border-border rounded-2xl p-10 text-center">
              <FontAwesomeIcon icon={Icons.reviews} className="h-8 w-8 text-slate-300 mb-3" />
              <p className="font-semibold text-ink">No reviews found</p>
              <p className="caption-3 text-muted mt-1">Try another status or search term.</p>
            </div>
          ) : visibleReviews.map((review) => (
            <article key={review.id} className="bg-surface border border-border rounded-2xl p-4 sm:p-5 shadow-xs">
              <div className="flex items-start gap-3">
                <div className="w-10 h-10 shrink-0 rounded-full bg-quantum-soft text-quantum flex items-center justify-center font-bold text-sm">
                  {initials(review.reviewerName) || '?'}
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-2">
                    <div className="min-w-0">
                      <button type="button" onClick={() => setSelectedReview(review)} className="font-bold text-ink hover:text-quantum text-left">
                        {review.reviewerName}
                      </button>
                      <div className="flex flex-wrap items-center gap-2 mt-1">
                        <span className="caption-4 text-muted truncate">{review.productName || 'QuantumTech product'}</span>
                        {review.isVerifiedPurchase && (
                          <span className="inline-flex items-center gap-1 caption-5 px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 font-semibold">
                            <FontAwesomeIcon icon={Icons.check} className="h-2.5 w-2.5" /> Verified purchase
                          </span>
                        )}
                        {review.reported && <span className="caption-5 px-2 py-0.5 rounded-full bg-rose-50 text-rose-700 border border-rose-200 font-semibold">Reported</span>}
                      </div>
                    </div>
                    <div className="sm:text-right shrink-0">
                      <div className="flex items-center sm:justify-end gap-1 text-amber-400">
                        {[1, 2, 3, 4, 5].map((star) => <FontAwesomeIcon key={star} icon={Icons.star} className={star <= review.rating ? '' : 'text-slate-200'} />)}
                        <span className="ml-1 text-xs font-semibold text-ink">{review.rating}</span>
                      </div>
                      <p className="caption-5 text-muted mt-1">{new Date(review.createdAt).toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' })}</p>
                    </div>
                  </div>
                  {review.title && <h2 className="font-semibold text-ink mt-3">{review.title}</h2>}
                  <p className="body-3 text-slate-700 leading-relaxed mt-1 whitespace-pre-line">{review.comment}</p>
                  {!!review.images?.length && (
                    <div className="flex gap-2 mt-3">
                      {review.images.slice(0, 4).map((image, index) => (
                        <button key={`${review.id}-${index}`} type="button" onClick={() => setLightboxImage(image)} className="w-12 h-12 rounded-lg overflow-hidden border border-border">
                          <img src={image} alt={`Review photo ${index + 1}`} className="w-full h-full object-cover" />
                        </button>
                      ))}
                    </div>
                  )}
                  {review.adminReply && (
                    <div className="mt-3 p-3 rounded-xl bg-surface-alt border border-border">
                      <p className="caption-4 font-bold text-ink">Store reply</p>
                      <p className="caption-3 text-slate-700 mt-1 whitespace-pre-line">{review.adminReply}</p>
                    </div>
                  )}
                  <div className="flex flex-wrap items-center gap-2 mt-4 pt-3 border-t border-border/70">
                    {review.status !== 'Approved' && (
                      <button type="button" onClick={() => void handleModerate(review.id, 'Approved')} className="btn-base bg-emerald-600 text-white hover:bg-emerald-700 button-xsm font-semibold">
                        <FontAwesomeIcon icon={Icons.check} className="h-3 w-3" /> Approve
                      </button>
                    )}
                    {review.status !== 'Rejected' && (
                      <button type="button" onClick={() => void handleModerate(review.id, 'Rejected')} className="btn-base bg-surface border border-border text-slate-700 hover:bg-surface-muted button-xsm font-semibold">
                        Reject
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => { setReplyTarget(review); setReplyText(review.adminReply || ''); }}
                      className="btn-base bg-surface border border-border text-slate-700 hover:bg-surface-muted button-xsm font-semibold"
                    >
                      <FontAwesomeIcon icon={Icons.comment} className="h-3 w-3" />
                      {review.adminReply ? 'Edit reply' : 'Reply'}
                    </button>
                    <span className={`ml-auto caption-5 px-2.5 py-1 rounded-full font-semibold ${
                      review.status === 'Approved' ? 'bg-emerald-50 text-emerald-700' : review.status === 'Rejected' ? 'bg-slate-100 text-slate-600' : 'bg-amber-50 text-amber-700'
                    }`}>{review.status}</span>
                    <button type="button" onClick={() => setReviewToDelete(review)} aria-label="Delete review" className="text-muted hover:text-rose-600 p-1">
                      <FontAwesomeIcon icon={Icons.trash} className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              </div>
            </article>
          ))}

          {pageCount > 1 && (
            <div className="flex items-center justify-between caption-3 text-muted">
              <span>{page * PAGE_SIZE + 1}–{Math.min((page + 1) * PAGE_SIZE, filteredReviews.length)} of {filteredReviews.length}</span>
              <div className="flex gap-2">
                <button type="button" disabled={page === 0} onClick={() => setPage((current) => current - 1)} className="btn-base border border-border bg-surface button-xsm disabled:opacity-40">Previous</button>
                <button type="button" disabled={page + 1 >= pageCount} onClick={() => setPage((current) => current + 1)} className="btn-base border border-border bg-surface button-xsm disabled:opacity-40">Next</button>
              </div>
            </div>
          )}
        </section>

        <aside className="flex flex-col gap-4">
          <section className="bg-surface border border-border rounded-2xl p-5">
            <h2 className="title-4 font-bold text-ink">Rating summary</h2>
            <div className="flex items-end gap-2 mt-4">
              <span className="text-4xl font-bold text-ink">{approvedReviews.length ? averageRating.toFixed(1) : '—'}</span>
              <div className="pb-1">
                <div className="flex gap-0.5 text-amber-400 text-xs">{[1, 2, 3, 4, 5].map((star) => <FontAwesomeIcon key={star} icon={Icons.star} className={star <= Math.round(averageRating) ? '' : 'text-slate-200'} />)}</div>
                <p className="caption-5 text-muted mt-1">{approvedReviews.length} published reviews</p>
              </div>
            </div>
            <div className="flex flex-col gap-3 mt-5">
              {ratingDistribution.map(({ rating, count, percentage }) => (
                <div key={rating} className="flex items-center gap-2 caption-4">
                  <span className="w-9 text-muted">{rating} star</span>
                  <div className="h-2 flex-1 bg-surface-muted rounded-full overflow-hidden">
                    <div className="h-full bg-amber-400 rounded-full" style={{ width: `${percentage}%` }} />
                  </div>
                  <span className="w-8 text-right text-muted tabular-nums">{count}</span>
                </div>
              ))}
            </div>
          </section>

          <section className="bg-surface border border-border rounded-2xl p-5">
            <h2 className="title-4 font-bold text-ink">Review settings</h2>
            <p className="caption-4 text-muted mt-1">These policies apply to new submissions.</p>
            <div className="flex flex-col divide-y divide-border mt-2">
              {([
                ['reviewApprovalRequired', 'Require approval', 'Hold new reviews until an admin approves them.'],
                ['reviewVerifiedPurchaseRequired', 'Verified purchases only', 'Require a valid order containing the product.'],
                ['reviewEmailAlerts', 'Email alerts for new reviews', 'Notify the store owner when a review arrives.'],
              ] as const).map(([key, title, description]) => (
                <div key={key} className="py-4 flex items-start justify-between gap-3">
                  <div>
                    <p className="caption-3 font-semibold text-ink">{title}</p>
                    <p className="caption-5 text-muted mt-1 leading-relaxed">{description}</p>
                  </div>
                  <AdminSwitch
                    label={title}
                    checked={Boolean(settings[key])}
                    disabled={savingSetting !== null}
                    onChange={(checked) => void handleSettingChange(key, checked)}
                  />
                </div>
              ))}
            </div>
            {savingSetting && <p className="caption-5 text-muted">Saving setting…</p>}
          </section>
        </aside>
      </div>

      {selectedReview && (
        <Modal isOpen onClose={() => setSelectedReview(null)} title="Review details" maxWidth="lg">
          <div className="flex flex-col gap-4">
            <div className="p-4 rounded-xl bg-surface-alt border border-border">
              <p className="caption-4 text-muted">Product</p>
              <p className="font-bold text-ink mt-1">{selectedReview.productName || 'QuantumTech product'}</p>
              <p className="caption-3 text-muted mt-2">{selectedReview.reviewerName} · {new Date(selectedReview.createdAt).toLocaleString()}</p>
              {selectedReview.customerEmail && <p className="caption-4 text-muted mt-1">Private email: {selectedReview.customerEmail}</p>}
              {selectedReview.orderNumber && <p className="caption-4 text-muted mt-1">Verified order: {selectedReview.orderNumber}</p>}
            </div>
            <div className="p-4 rounded-xl border border-border">
              <div className="flex items-center gap-1 text-amber-400">{[1, 2, 3, 4, 5].map((star) => <FontAwesomeIcon key={star} icon={Icons.star} className={star <= selectedReview.rating ? '' : 'text-slate-200'} />)}</div>
              {selectedReview.title && <h3 className="font-bold text-ink mt-3">{selectedReview.title}</h3>}
              <p className="body-3 text-slate-700 mt-2 whitespace-pre-line">{selectedReview.comment}</p>
            </div>
            {!!selectedReview.images?.length && (
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                {selectedReview.images.map((image, index) => (
                  <button key={index} type="button" onClick={() => setLightboxImage(image)} className="aspect-square rounded-xl overflow-hidden border border-border">
                    <img src={image} alt={`Customer photo ${index + 1}`} className="w-full h-full object-cover" />
                  </button>
                ))}
              </div>
            )}
            <div className="flex justify-end gap-2">
              {selectedReview.status !== 'Approved' && <button type="button" onClick={() => void handleModerate(selectedReview.id, 'Approved')} className="btn-base bg-emerald-600 text-white button-sm">Approve</button>}
              {selectedReview.status !== 'Rejected' && <button type="button" onClick={() => void handleModerate(selectedReview.id, 'Rejected')} className="btn-base bg-surface border border-border button-sm">Reject</button>}
            </div>
          </div>
        </Modal>
      )}

      {replyTarget && (
        <Modal isOpen onClose={() => setReplyTarget(null)} title="Reply to review" maxWidth="md">
          <form onSubmit={handleSaveReply} className="flex flex-col gap-4">
            <p className="caption-3 text-muted">Your reply will be shown with the approved review on the storefront.</p>
            <textarea
              autoFocus
              maxLength={2000}
              required
              rows={5}
              value={replyText}
              onChange={(event) => setReplyText(event.target.value)}
              placeholder="Write a helpful response to the customer..."
              className="w-full rounded-xl border border-border p-3 text-sm text-ink bg-surface focus:outline-none focus:border-quantum resize-y"
            />
            <div className="flex justify-between items-center caption-5 text-muted"><span>Maximum 2,000 characters</span><span>{replyText.length}/2000</span></div>
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setReplyTarget(null)} className="btn-base bg-surface border border-border button-sm">Cancel</button>
              <button type="submit" disabled={isSavingReply || !replyText.trim()} className="btn-base bg-quantum text-white button-sm disabled:opacity-50">
                {isSavingReply ? 'Saving…' : 'Save reply'}
              </button>
            </div>
          </form>
        </Modal>
      )}

      {reviewToDelete && (
        <Modal isOpen onClose={() => setReviewToDelete(null)} title="Delete review" maxWidth="sm">
          <div className="flex flex-col gap-4">
            <p className="caption-2 text-slate-700">Permanently delete the review from <strong>{reviewToDelete.reviewerName}</strong>? This cannot be undone.</p>
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setReviewToDelete(null)} className="btn-base bg-surface border border-border button-sm">Cancel</button>
              <button type="button" onClick={() => void handleDelete()} className="btn-base bg-rose-600 text-white button-sm font-semibold">Delete review</button>
            </div>
          </div>
        </Modal>
      )}

      {lightboxImage && (
        <Modal isOpen onClose={() => setLightboxImage(null)} title="Customer photo" maxWidth="xl">
          <img src={lightboxImage} alt="Full-size customer review upload" className="max-h-[75vh] w-full object-contain rounded-xl" />
        </Modal>
      )}
    </div>
  );
};
