import { ArrowRight, BadgeCheck } from 'lucide-react';
import { Link } from 'wouter';
import { getListPublicReviewsQueryKey, useListPublicReviews } from '@workspace/api-client-react';
import { ReviewCard } from '@/pages/reviews-page';
import { useLanguage } from '@/lib/i18n';
import { REVIEW_COPY } from '@/lib/review-copy';

export function HomeReviews() {
  const { language } = useLanguage();
  const strings = REVIEW_COPY[language as keyof typeof REVIEW_COPY] ?? REVIEW_COPY.en;
  const params = { page: 1, pageSize: 5 };
  const reviews = useListPublicReviews(params, { query: { queryKey: getListPublicReviewsQueryKey(params), staleTime: 30_000 } });
  return <section className="home-reviews shell" aria-labelledby="home-reviews-title" data-testid="home-latest-reviews">
    <div className="home-reviews-heading">
      <div><div className="reviews-kicker">{strings.verified}</div><h2 id="home-reviews-title">{strings.listTitle}</h2><p>{strings.newestFirst}</p></div>
      <Link href="/reviews" className="btn-quiet" data-testid="link-home-all-reviews">{strings.allReviews}<ArrowRight size={15}/></Link>
    </div>
    {reviews.isLoading ? <div className="home-review-skeletons" aria-label={strings.loading} data-testid="state-home-reviews-loading">{[0,1,2].map((index) => <span className="review-skeleton" key={index}/>)}</div>
      : reviews.isError ? <div className="home-review-message" role="status" data-testid="state-home-reviews-error"><BadgeCheck size={17}/><span>{strings.loadErrorCopy}</span><button type="button" onClick={() => void reviews.refetch()} data-testid="button-retry-home-reviews">{strings.retry}</button></div>
        : !reviews.data?.items.length ? <div className="home-review-message" data-testid="state-home-reviews-empty"><BadgeCheck size={17}/><span>{strings.emptyTitle}</span></div>
          : <div className="home-review-list" data-testid="list-home-reviews">{reviews.data.items.slice(0, 5).map((review) => <ReviewCard key={review.id} review={review}/>)}</div>}
  </section>;
}
