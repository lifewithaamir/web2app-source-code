import { cleanup, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { LanguageProvider, LocalizedTree } from '../src/lib/i18n';
import { ENGLISH_MESSAGES } from '../src/lib/i18n/messages';

afterEach(() => {
  cleanup();
  window.localStorage.clear();
  window.history.replaceState({}, '', '/');
  document.documentElement.lang = 'en';
  document.documentElement.dir = 'ltr';
});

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
});
