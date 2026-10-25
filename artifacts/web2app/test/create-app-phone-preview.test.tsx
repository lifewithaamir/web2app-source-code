import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import CreateAppPhonePreview from '../src/components/create-app-phone-preview';

afterEach(cleanup);

const previewProps = {
  appName: 'First app',
  websiteUrl: 'https://example.com',
  themeId: 'dark-luxury' as const,
  logoPreviewUrl: null,
  logoRatio: '1:1',
  selectedLanguages: ['English'],
  defaultLanguage: 'en',
  defaultLanguageName: 'English',
};

describe('CreateAppPhonePreview', () => {
  it('switches between app, launcher, and splash mockups and reflects updated branding', () => {
    const { rerender } = render(<CreateAppPhonePreview {...previewProps} />);

    expect(screen.getByTestId('preview-panel-screen')).toBeTruthy();
    expect(screen.getByTestId('text-preview-embed-note').textContent).toContain('not a built APK');

    fireEvent.click(screen.getByRole('tab', { name: 'Launcher icon' }));
    expect(screen.getByTestId('preview-panel-launcher')).toBeTruthy();
    expect(screen.getByTestId('text-preview-launcher-ratio').textContent).toContain('Dark Luxury');

    rerender(
      <CreateAppPhonePreview
        {...previewProps}
        appName="Northside Bakery"
        themeId="modern-ocean"
        logoPreviewUrl="data:image/png;base64,AA=="
        logoRatio="16:9"
      />,
    );

    expect(screen.getByTestId('preview-launcher-icon').getAttribute('data-logo-ratio')).toBe('16:9');
    expect(screen.getByTestId('img-preview-launcher-icon').getAttribute('alt')).toBe('Northside Bakery launcher icon');
    expect(screen.getByTestId('text-preview-launcher-ratio').textContent).toContain('Modern Ocean');
    expect(screen.getByTestId('text-preview-launcher-ratio').textContent).toContain('16:9');

    fireEvent.click(screen.getByRole('tab', { name: 'Splash screen' }));
    expect(screen.getByTestId('preview-panel-splash')).toBeTruthy();
    expect(screen.getByTestId('text-preview-splash-app-name').textContent).toBe('Northside Bakery');
    expect(screen.getByTestId('preview-splash-logo').getAttribute('data-logo-ratio')).toBe('16:9');
    expect(screen.getByTestId('img-preview-splash-logo').getAttribute('src')).toBe('data:image/png;base64,AA==');
  });

  it('supports arrow-key navigation through preview tabs', () => {
    render(<CreateAppPhonePreview {...previewProps} />);
    const screenTab = screen.getByRole('tab', { name: 'App screen' });

    fireEvent.keyDown(screenTab, { key: 'ArrowRight' });

    const launcherTab = screen.getByRole('tab', { name: 'Launcher icon' });
    expect(launcherTab.getAttribute('aria-selected')).toBe('true');
    expect(document.activeElement).toBe(launcherTab);
    expect(screen.getByTestId('preview-panel-launcher')).toBeTruthy();

    fireEvent.keyDown(launcherTab, { key: 'End' });
    expect(screen.getByRole('tab', { name: 'Splash screen' }).getAttribute('aria-selected')).toBe('true');
  });
});
