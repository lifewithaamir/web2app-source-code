import { useMemo, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { BadgeCheck, Check, ChevronLeft, ChevronRight, Diamond, RefreshCw, Star, Trash2 } from 'lucide-react';
import {
  getListAdminReviewsQueryKey,
  getListPublicReviewsQueryKey,
  useApproveCustomerReview,
  useDeleteCustomerReview,
  useListAdminReviews,
  type AdminCustomerReview,
} from '@workspace/api-client-react';
import { useLanguage } from '@/lib/i18n';
import { REVIEW_COPY, type ReviewCopyKey } from '@/lib/review-copy';

const ADMIN_PAGE_SIZE = 10;
type ReviewStatus = 'pending' | 'approved';

function copy(language: string, key: ReviewCopyKey) {
  return REVIEW_COPY[language as keyof typeof REVIEW_COPY]?.[key] ?? REVIEW_COPY.en[key];
}

function getFlag(countryCode: string | null) {
  if (!countryCode || !/^[A-Z]{2}$/.test(countryCode)) return null;
  return String.fromCodePoint(...[...countryCode].map((letter) => 127397 + letter.charCodeAt(0)));
}

function AdminReviewRow({
  review,
  language,
  onApprove,
  onDelete,
  busy,
}: {
  review: AdminCustomerReview;
  language: string;
  onApprove: (id: number) => void;
  onDelete: (review: AdminCustomerReview) => void;
  busy: boolean;
}) {
  const countryFlag = getFlag(review.countryCode);
  return <article className="admin-review-row" data-testid={`row-admin-review-${review.id}`}>
    <div>
      <div className="review-card-top">
        <div>
          <h2 className="review-app-name" data-testid={`text-admin-review-app-${review.id}`}>{review.maskedAppName}</h2>
          <div className="review-card-meta">
            <span className="review-stars" aria-label={`${review.rating} / 5`} data-testid={`text-admin-review-rating-${review.id}`}>
              {Array.from({ length: 5 }, (_, index) => <Star key={index} size={12} fill={index < review.rating ? 'currentColor' : 'none'} className={index < review.rating ? '' : 'empty-star'}/>)}
            </span>
            <span className={`review-badge ${review.badge}`}><Diamond size={11}/>{copy(language, review.badge === 'silver' ? 'badgeSilver' : review.badge === 'gold' ? 'badgeGold' : 'badgeDiamond').split(' ·')[0]}</span>
            <span className={`review-status ${review.status}`} data-testid={`status-admin-review-${review.id}`}>{copy(language, review.status === 'pending' ? 'statusPending' : 'statusApproved')}</span>
            {countryFlag && <span className="review-admin-country" data-testid={`text-admin-review-country-${review.id}`} aria-label={review.countryCode ?? undefined}>{countryFlag} {review.countryCode}</span>}
            <time dateTime={review.createdAt}>{new Date(review.createdAt).toLocaleDateString(language, { year: 'numeric', month: 'short', day: 'numeric' })}</time>
          </div>
        </div>
      </div>
      {review.comment && <p className="review-comment" data-testid={`text-admin-review-comment-${review.id}`}>{review.comment}</p>}
    </div>
    <div className="admin-review-actions">
      {review.status === 'pending' && <button className="btn-quiet" type="button" disabled={busy} onClick={() => onApprove(review.id)} data-testid={`button-approve-review-${review.id}`}><Check size={14}/>{copy(language, 'approve')}</button>}
      <button className="review-delete-button" type="button" disabled={busy} onClick={() => onDelete(review)} data-testid={`button-delete-review-${review.id}`}><Trash2 size={14}/>{copy(language, 'delete')}</button>
    </div>
  </article>;
}

export function AdminReviewsPage() {
  const { language } = useLanguage();
  const queryClient = useQueryClient();
  const [status, setStatus] = useState<ReviewStatus>('pending');
  const [page, setPage] = useState(1);
  const params = useMemo(() => ({ status, page, pageSize: ADMIN_PAGE_SIZE }), [status, page]);
  const reviews = useListAdminReviews(params, { query: { queryKey: getListAdminReviewsQueryKey(params) } });
  const approveReview = useApproveCustomerReview();
  const deleteReview = useDeleteCustomerReview();
  const busy = approveReview.isPending || deleteReview.isPending;
  const totalPages = Math.max(1, Math.ceil((reviews.data?.total ?? 0) / ADMIN_PAGE_SIZE));
  const refreshReviewViews = () => {
    void queryClient.invalidateQueries({ queryKey: getListAdminReviewsQueryKey(params), exact: true });
    void queryClient.invalidateQueries({ queryKey: getListAdminReviewsQueryKey({ status: 'pending', page: 1, pageSize: ADMIN_PAGE_SIZE }) });
    void queryClient.invalidateQueries({ queryKey: getListAdminReviewsQueryKey({ status: 'approved', page: 1, pageSize: ADMIN_PAGE_SIZE }) });
    void queryClient.invalidateQueries({ queryKey: getListPublicReviewsQueryKey({ page: 1, pageSize: 10 }) });
  };
  const approve = (id: number) => approveReview.mutate({ id }, { onSuccess: refreshReviewViews });
  const remove = (review: AdminCustomerReview) => {
    if (!window.confirm(copy(language, 'confirmDelete'))) return;
    deleteReview.mutate({ id: review.id }, { onSuccess: refreshReviewViews });
  };
  return <div className="admin-reviews-page" dir={language === 'ar' || language === 'ur' ? 'rtl' : undefined}>
    <header className="admin-reviews-header">
      <div><h1>{copy(language, 'adminTitle')}</h1><p>{copy(language, 'adminIntro')}</p></div>
      <div className="admin-review-filters" role="group" aria-label={copy(language, 'adminTitle')}>
        <button type="button" aria-pressed={status === 'pending'} onClick={() => { setStatus('pending'); setPage(1); }} data-testid="button-filter-pending-reviews">{copy(language, 'filterPending')}</button>
        <button type="button" aria-pressed={status === 'approved'} onClick={() => { setStatus('approved'); setPage(1); }} data-testid="button-filter-approved-reviews">{copy(language, 'filterApproved')}</button>
      </div>
    </header>
    {approveReview.isError && <div className="error-box" role="alert" data-testid="state-approve-review-error">{copy(language, 'errorGeneric')}</div>}
    {deleteReview.isError && <div className="error-box" role="alert" data-testid="state-delete-review-error">{copy(language, 'errorGeneric')}</div>}
    {reviews.isLoading ? <div className="admin-review-list" aria-label={copy(language, 'loading')} data-testid="state-admin-reviews-loading">{[0,1,2].map((index) => <div className="review-skeleton" key={index}/>)}</div>
      : reviews.isError ? <div className="review-error" role="alert" data-testid="state-admin-reviews-error"><strong>{copy(language, 'adminError')}</strong><button className="btn-quiet" type="button" onClick={() => void reviews.refetch()} data-testid="button-retry-admin-reviews"><RefreshCw size={14}/>{copy(language, 'adminRetry')}</button></div>
        : !reviews.data?.items.length ? <div className="review-empty" data-testid={`state-admin-reviews-empty-${status}`}><BadgeCheck size={20}/><strong>{copy(language, status === 'pending' ? 'adminEmptyPending' : 'adminEmptyApproved')}</strong></div>
          : <div className="admin-review-list" data-testid="list-admin-reviews">
            {reviews.data.items.map((review) => <AdminReviewRow key={review.id} review={review} language={language} onApprove={approve} onDelete={remove} busy={busy}/>)}
          </div>}
    {!reviews.isError && Boolean(reviews.data?.items.length) && <div className="review-admin-page-controls review-pagination" data-testid="pagination-admin-reviews">
      <button type="button" onClick={() => setPage((value) => Math.max(1, value - 1))} disabled={page <= 1 || reviews.isFetching} data-testid="button-admin-reviews-previous"><ChevronLeft size={14}/>{copy(language, 'previous')}</button>
      <span data-testid="text-admin-reviews-page">{copy(language, 'adminPage')} {page} {copy(language, 'of')} {totalPages}</span>
      <button type="button" onClick={() => setPage((value) => Math.min(totalPages, value + 1))} disabled={page >= totalPages || reviews.isFetching} data-testid="button-admin-reviews-next">{copy(language, 'next')}<ChevronRight size={14}/></button>
    </div>}
  </div>;
}
