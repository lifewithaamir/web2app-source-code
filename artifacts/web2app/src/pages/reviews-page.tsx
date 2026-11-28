import { useEffect, useMemo, useState } from 'react';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import { zodResolver } from '@hookform/resolvers/zod';
import { useQueryClient } from '@tanstack/react-query';
import { Link } from 'wouter';
import { ArrowLeft, ArrowRight, BadgeCheck, ChevronLeft, ChevronRight, Diamond, RefreshCw, ShieldCheck, Star } from 'lucide-react';
import {
  getListAdminReviewsQueryKey,
  getListPublicReviewsQueryKey,
  useCreateCaptcha,
  useListPublicReviews,
  useSubmitCustomerReview,
  type CustomerReview,
} from '@workspace/api-client-react';
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from '@/components/ui/form';
import { useLanguage } from '@/lib/i18n';
import { REVIEW_COPY, type ReviewCopyKey } from '@/lib/review-copy';

const PAGE_SIZE = 10;
const HANDOFF_KEY = 'webtoapp:review-pin-handoff';
function createReviewSchema(language: string) {
  return z.object({
    pin: z.string().min(6, { message: message(language, 'errorInvalidPin') }).max(12, { message: message(language, 'errorInvalidPin') }).regex(/^(?:[A-Za-z0-9_~-]{6}|[A-Z0-9]{12})$/, { message: message(language, 'errorInvalidPin') }),
    rating: z.number({ required_error: message(language, 'errorGeneric'), invalid_type_error: message(language, 'errorGeneric') }).min(1, { message: message(language, 'errorGeneric') }).max(5, { message: message(language, 'errorGeneric') }),
    badge: z.enum(['silver', 'gold', 'diamond']),
    comment: z.string().max(500, { message: message(language, 'errorGeneric') }),
    captchaAnswer: z.string().regex(/^\d{4}$/, { message: message(language, 'errorCaptcha') }),
  });
}
type ReviewFormValues = z.infer<ReturnType<typeof createReviewSchema>>;

export function ReviewCard({ review }: { review: CustomerReview }) {
  const { language } = useLanguage();
  const countryCode = review.countryCode && /^[A-Z]{2}$/.test(review.countryCode)
    ? review.countryCode
    : null;
  const countryFlag = countryCode
    ? String.fromCodePoint(...[...countryCode].map((letter) => 127397 + letter.charCodeAt(0)))
    : null;
  return <article className="review-card" data-testid={`review-card-${review.id}`}>
    <div className="review-card-top">
      <div>
        <h3 className="review-app-name" data-testid={`review-app-name-${review.id}`}>{review.maskedAppName}</h3>
        <div className="review-card-meta">
          <span className="review-stars" aria-label={`${review.rating} / 5`} data-testid={`review-rating-${review.rating}`}>
            {Array.from({ length: 5 }, (_, index) => <Star key={index} size={13} fill={index < review.rating ? 'currentColor' : 'none'} className={index < review.rating ? '' : 'empty-star'}/>)}
          </span>
          <span className={`review-badge ${review.badge}`}><Diamond size={11}/>{message(language, review.badge === 'silver' ? 'badgeSilver' : review.badge === 'gold' ? 'badgeGold' : 'badgeDiamond').split(' ·')[0]}</span>
        </div>
      </div>
      <div className="review-card-top-meta">
        {countryFlag && countryCode && <span className="review-country" title={countryCode} aria-label={countryCode} data-testid={`review-country-${review.id}`}>{countryFlag}</span>}
        <time dateTime={review.createdAt}>{new Date(review.createdAt).toLocaleDateString(language, { year: 'numeric', month: 'short', day: 'numeric' })}</time>
      </div>
    </div>
    {review.comment && <p className="review-comment" data-testid={`review-comment-${review.id}`}>{review.comment}</p>}
  </article>;
}

function message(language: string, key: ReviewCopyKey) {
  return REVIEW_COPY[language as keyof typeof REVIEW_COPY]?.[key] ?? REVIEW_COPY.en[key];
}

function localizedApiError(error: unknown, language: string) {
  const record = error as { data?: { code?: string }; message?: string } | null;
  const code = record?.data?.code;
  const keyByCode: Record<string, ReviewCopyKey> = {
    invalid_pin: 'errorInvalidPin', captcha_invalid: 'errorCaptcha', build_not_complete: 'errorNotComplete',
    build_failed: 'errorBuildFailed', download_required: 'errorDownloadRequired',
    already_submitted: 'errorAlreadySubmitted', rate_limited: 'errorRateLimited',
  };
  return code && keyByCode[code] ? message(language, keyByCode[code]) : message(language, 'errorGeneric');
}

export default function ReviewsPage() {
  const { language } = useLanguage();
  const queryClient = useQueryClient();
  const [page, setPage] = useState(1);
  const [result, setResult] = useState(false);
  const params = useMemo(() => ({ page, pageSize: PAGE_SIZE }), [page]);
  const reviews = useListPublicReviews(params, { query: { queryKey: getListPublicReviewsQueryKey(params), staleTime: 30_000 } });
  const captcha = useCreateCaptcha();
  const submitReview = useSubmitCustomerReview();
  const form = useForm<ReviewFormValues>({
    resolver: zodResolver(createReviewSchema(language)),
    defaultValues: { pin: '', rating: undefined, badge: 'silver', comment: '', captchaAnswer: '' },
  });
  const { watch, setValue, reset, handleSubmit } = form;
  const rating = watch('rating');
  const comment = watch('comment');
  useEffect(() => {
    const title = `${message(language, 'listTitle')} — WebToApp Cloud`;
    const descriptionText = message(language, 'intro');
    const canonicalUrl = 'https://webtoappcloud.com/reviews';
    document.title = title;
    const setMeta = (key: string, content: string, property = false) => {
      const selector = property ? `meta[property="${key}"]` : `meta[name="${key}"]`;
      let node = document.head.querySelector<HTMLMetaElement>(selector);
      if (!node) {
        node = document.createElement('meta');
        property ? node.setAttribute('property', key) : node.setAttribute('name', key);
        document.head.appendChild(node);
      }
      node.content = content;
    };
    const setLink = (rel: string, href: string, hreflang?: string) => {
      const selector = hreflang
        ? `link[rel="${rel}"][hreflang="${hreflang}"]`
        : `link[rel="${rel}"]`;
      let node = document.head.querySelector<HTMLLinkElement>(selector);
      if (!node) {
        node = document.createElement('link');
        node.rel = rel;
        if (hreflang) node.hreflang = hreflang;
        document.head.appendChild(node);
      }
      node.href = href;
    };
    setMeta('description', descriptionText);
    setMeta('robots', 'index, follow');
    setMeta('og:title', title, true);
    setMeta('og:description', descriptionText, true);
    setMeta('og:type', 'website', true);
    setMeta('og:url', canonicalUrl, true);
    setMeta('twitter:title', title);
    setMeta('twitter:description', descriptionText);
    setLink('canonical', canonicalUrl);
    setLink('alternate', canonicalUrl, 'en');
    setLink('alternate', canonicalUrl, 'x-default');
  }, [language]);
  useEffect(() => {
    try {
      const handedOffPin = window.sessionStorage.getItem(HANDOFF_KEY);
      if (handedOffPin) {
        window.sessionStorage.removeItem(HANDOFF_KEY);
        setValue('pin', handedOffPin, { shouldValidate: true });
      }
    } catch {
      // Manual PIN entry remains available when session storage is blocked.
    }
    captcha.mutate();
  }, []);

  const submit = handleSubmit((values) => {
    const challenge = captcha.data;
    if (!challenge) return;
    setResult(false);
    submitReview.mutate({ data: {
      pin: values.pin.trim(),
      rating: values.rating,
      badge: values.badge,
      comment: values.comment.trim() || null,
      captchaId: challenge.id,
      captchaAnswer: values.captchaAnswer,
    } }, {
      onSuccess: () => {
        setResult(true);
        reset({ pin: '', rating: undefined, badge: 'silver', comment: '', captchaAnswer: '' });
        captcha.mutate();
        void queryClient.invalidateQueries({ queryKey: getListAdminReviewsQueryKey({ status: 'pending', page: 1, pageSize: 10 }) });
      },
      onError: () => {
        setValue('captchaAnswer', '');
        captcha.mutate();
      },
    });
  });

  const data = reviews.data;
  const pageCount = Math.max(1, Math.ceil((data?.total ?? 0) / PAGE_SIZE));

  return <main className="reviews-page page-enter" dir={language === 'ar' || language === 'ur' ? 'rtl' : undefined}>
      <div className="reviews-hero">
        <div>
          <div className="reviews-kicker">{message(language, 'eyebrow')}</div>
          <h1>{message(language, 'heading')} <em>{message(language, 'headingEmphasis')}</em></h1>
          <p>{message(language, 'intro')}</p>
        </div>
        <div className="reviews-proof"><strong><ShieldCheck size={18}/> {message(language, 'verified')}</strong><span>{message(language, 'verifiedCopy')}</span></div>
      </div>
      <div className="reviews-layout">
        <section className="review-submit-card card-surface" aria-labelledby="review-form-title">
          <h2 id="review-form-title">{message(language, 'formTitle')}</h2>
          <p>{message(language, 'formIntro')}</p>
          {result ? <div className="review-success" role="status" data-testid="status-review-pending">
            <strong>{message(language, 'pendingTitle')}</strong>
            <span>{message(language, 'pendingCopy')}</span>
            <button className="btn-quiet" type="button" onClick={() => setResult(false)} data-testid="button-review-another">{message(language, 'writeAnother')}</button>
          </div> : <Form {...form}>
            <form className="review-form" onSubmit={submit} noValidate data-testid="form-submit-review">
              <FormField control={form.control} name="pin" render={({ field }) => <FormItem>
                <FormLabel className="review-field-label">{message(language, 'pinLabel')}</FormLabel>
                <FormControl><input {...field} className="field font-mono" autoComplete="off" maxLength={12} placeholder={message(language, 'pinPlaceholder')} data-testid="input-review-pin"/></FormControl>
                <FormMessage/>
              </FormItem>}/>
              <FormField control={form.control} name="rating" render={({ field }) => <FormItem>
                <FormLabel className="review-field-label">{message(language, 'ratingLabel')}</FormLabel>
                <div className="review-rating-select" role="radiogroup" aria-label={message(language, 'ratingLabel')}>
                  {[1, 2, 3, 4, 5].map((value) => <button key={value} type="button" role="radio" aria-checked={field.value === value} aria-label={`${value} ${message(language, 'stars')}`} className={`review-star-button ${value <= rating ? 'is-lit' : ''}`} onClick={() => field.onChange(value)} data-testid={`button-review-rating-${value}`}><Star size={17} fill={value <= rating ? 'currentColor' : 'none'}/></button>)}
                </div>
                <FormMessage/>
              </FormItem>}/>
              <FormField control={form.control} name="badge" render={({ field }) => <FormItem>
                <FormLabel className="review-field-label">{message(language, 'badgeLabel')}</FormLabel>
                <FormControl><select {...field} className="field" data-testid="select-review-badge">
                  <option value="silver">{message(language, 'badgeSilver')}</option><option value="gold">{message(language, 'badgeGold')}</option><option value="diamond">{message(language, 'badgeDiamond')}</option>
                </select></FormControl><FormMessage/>
              </FormItem>}/>
              <FormField control={form.control} name="comment" render={({ field }) => <FormItem>
                <FormLabel className="review-field-label">{message(language, 'commentLabel')}</FormLabel>
                <FormControl><textarea {...field} className="field" maxLength={500} placeholder={message(language, 'commentPlaceholder')} data-testid="textarea-review-comment"/></FormControl>
                <span className="field-help" data-testid="text-review-character-count">{comment.length}/500</span><FormMessage/>
              </FormItem>}/>
              <div>
                <label className="review-field-label" htmlFor="review-captcha-answer">{message(language, 'captchaLabel')}</label>
                <div className="review-captcha-row">
                  {captcha.data ? <img src={captcha.data.imageDataUrl} alt={message(language, 'captchaAlt')} data-testid="img-review-captcha"/> : <span className="review-captcha-placeholder" aria-live="polite">{message(language, captcha.isPending ? 'captchaLoading' : 'captchaUnavailable')}</span>}
                  <input id="review-captcha-answer" className="field font-mono" inputMode="numeric" autoComplete="off" maxLength={4} {...form.register('captchaAnswer')} placeholder="0000" data-testid="input-review-captcha"/>
                  <button className="review-captcha-refresh" type="button" onClick={() => { setValue('captchaAnswer', ''); captcha.mutate(); }} disabled={captcha.isPending} aria-label={message(language, 'captchaRefresh')} data-testid="button-refresh-review-captcha"><RefreshCw size={15}/></button>
                </div>
              </div>
              <div className="review-note"><ShieldCheck size={15}/><span>{message(language, 'privacyNote')}</span></div>
              {submitReview.isError && <div className="error-box" role="alert" data-testid="status-review-error"><b>{message(language, 'errorLabel')}</b> {localizedApiError(submitReview.error, language)}</div>}
              <button className="btn-primary" type="submit" disabled={submitReview.isPending || captcha.isPending || !captcha.data} data-testid="button-submit-review">
                {submitReview.isPending ? message(language, 'submitting') : message(language, 'submit')} <ArrowRight size={15}/>
              </button>
            </form>
          </Form>}
        </section>
        <section className="review-list-column" aria-labelledby="approved-reviews-title">
          <div className="reviews-list-heading">
            <div><h2 id="approved-reviews-title">{message(language, 'listTitle')}</h2><p>{message(language, 'newestFirst')}</p></div>
            <span className="review-count" data-testid="text-review-total">{data?.total ?? '—'} {message(language, 'reviewsCount')}</span>
          </div>
          {reviews.isLoading ? <div className="review-list" aria-label={message(language, 'loading')} data-testid="state-reviews-loading">{[0,1,2].map((item) => <div className="review-skeleton" key={item}/>)}</div>
            : reviews.isError ? <div className="review-error" role="alert" data-testid="state-reviews-error"><strong>{message(language, 'loadErrorTitle')}</strong><p>{message(language, 'loadErrorCopy')}</p><button className="btn-quiet" type="button" onClick={() => void reviews.refetch()} data-testid="button-retry-reviews">{message(language, 'retry')}</button></div>
              : !data?.items.length ? <div className="review-empty" data-testid="state-reviews-empty"><BadgeCheck size={20}/><strong>{message(language, 'emptyTitle')}</strong><p>{message(language, 'emptyCopy')}</p></div>
                : <div className="review-list" data-testid="list-approved-reviews">{data.items.map((review) => <ReviewCard key={review.id} review={review}/>)}</div>}
          {!reviews.isError && Boolean(data?.items.length) && <div className="review-pagination" aria-label={message(language, 'pagination')} data-testid="pagination-reviews">
            <button type="button" onClick={() => setPage((value) => Math.max(1, value - 1))} disabled={page <= 1 || reviews.isFetching} data-testid="button-reviews-previous"><ChevronLeft size={14}/>{message(language, 'previous')}</button>
            <span data-testid="text-reviews-page">{message(language, 'page')} {page} {message(language, 'of')} {pageCount}</span>
            <button type="button" onClick={() => setPage((value) => Math.min(pageCount, value + 1))} disabled={page >= pageCount || reviews.isFetching} data-testid="button-reviews-next">{message(language, 'next')}<ChevronRight size={14}/></button>
          </div>}
          <Link href="/" className="back-link" data-testid="link-reviews-home"><ArrowLeft size={14}/>{message(language, 'backHome')}</Link>
        </section>
      </div>
    </main>;
}
