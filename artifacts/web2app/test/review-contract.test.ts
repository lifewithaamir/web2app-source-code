import { describe, expect, it } from 'vitest';
import { SubmitCustomerReviewBody } from '../../../lib/api-zod/src/generated/api';

describe('customer review input contract', () => {
  it('accepts the star rating without a separate badge selection', () => {
    const result = SubmitCustomerReviewBody.safeParse({
      pin: 'ABC123',
      rating: 4,
      captchaId: 'review-challenge',
      captchaAnswer: '1234',
    });

    expect(result.success).toBe(true);
  });
});
