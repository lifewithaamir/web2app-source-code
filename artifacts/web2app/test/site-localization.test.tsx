import { cleanup, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { LanguageProvider, LocalizedTree, useLanguage } from '../src/lib/i18n';
import { ENGLISH_MESSAGES } from '../src/lib/i18n/messages';

afterEach(() => {
  cleanup();
  window.localStorage.clear();
  window.history.replaceState({}, '', '/');
  document.documentElement.lang = 'en';
  document.documentElement.dir = 'ltr';
});

function LocalizedEstimate() {
  const { t } = useLanguage();
  const estimate = t(ENGLISH_MESSAGES.publicEstimatedWaitAtTime)
    .replace('{time}', '9:30')
    .replace('{minutes}', '12');
  return <p data-testid="localized-estimate">{estimate}</p>;
}

describe('offline public-site translations', () => {
  it.each([
    ['ur', 'اینڈرائیڈ ایپ بننے میں کتنا وقت لگتا ہے؟', 'سیدھے اور واضح جواب۔'],
    ['ar', 'كم يستغرق إنشاء تطبيق أندرويد؟', 'إجابات واضحة.'],
  ])('loads only the selected %s locale and applies RTL direction', async (language, translatedQuestion, translatedHeading) => {
    window.localStorage.setItem('webtoappcloud-language', language);
    render(
      <LanguageProvider>
        <LocalizedTree>
          <div>
            <h2>{ENGLISH_MESSAGES.homeFaqHeading}</h2>
            <p>{ENGLISH_MESSAGES.faqBuildTimeQuestion}</p>
          </div>
        </LocalizedTree>
      </LanguageProvider>,
    );

    expect(await screen.findByText(translatedQuestion)).toBeTruthy();
    expect(await screen.findByText(translatedHeading)).toBeTruthy();
    await waitFor(() => {
      expect(document.documentElement.lang).toBe(language);
      expect(document.documentElement.dir).toBe('rtl');
    });
  });

  it('uses a supported language link before the saved preference', async () => {
    window.localStorage.setItem('webtoappcloud-language', 'en');
    window.history.replaceState({}, '', '/?lang=ur');
    render(
      <LanguageProvider>
        <LocalizedTree>{ENGLISH_MESSAGES.homeFaqHeading}</LocalizedTree>
      </LanguageProvider>,
    );

    expect(await screen.findByText('سیدھے اور واضح جواب۔')).toBeTruthy();
  });

  it.each(['de', 'fr', 'es', 'it', 'nl', 'pt', 'pl', 'tr', 'ar', 'ur', 'ru', 'zh', 'ja', 'ko'])(
    'localizes build estimates and preserves placeholders in %s',
    async (language) => {
      window.localStorage.setItem('webtoappcloud-language', language);
      render(
        <LanguageProvider>
          <LocalizedEstimate />
        </LanguageProvider>,
      );

      const estimate = await screen.findByTestId('localized-estimate');
      await waitFor(() => expect(estimate.textContent).not.toContain('Estimated ready around'));
      expect(estimate.textContent).not.toContain('{time}');
      expect(estimate.textContent).not.toContain('{minutes}');
      expect(estimate.textContent).toContain('9:30');
      expect(estimate.textContent).toContain('12');
    },
  );
});
