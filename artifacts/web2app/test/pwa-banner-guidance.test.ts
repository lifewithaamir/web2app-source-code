import fs from 'node:fs/promises';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

const appSource = await fs.readFile(path.join(process.cwd(), 'src/App.tsx'), 'utf8');
const messageSource = await fs.readFile(path.join(process.cwd(), 'src/lib/i18n/messages.ts'), 'utf8');

describe('customer PWA install help placement', () => {
  it('keeps technical guidance off the request form and preserves a short FAQ answer', () => {
    expect(appSource).not.toContain('data-testid="pwa-banner-guidance"');
    expect(appSource).not.toContain('data-webtoapp-pwa-install');
    expect(appSource).not.toContain('expand the install-banner guidance below the website address');
    expect(messageSource).toContain('Can I hide my website’s own install banner in the app?');
  });
});
