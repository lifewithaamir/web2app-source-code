import fs from 'node:fs/promises';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

const appSource = await fs.readFile(path.join(process.cwd(), 'src/App.tsx'), 'utf8');

describe('customer PWA install-banner guidance', () => {
  it('documents the native signal and hides only explicitly marked install UI', () => {
    expect(appSource).toContain('data-testid="pwa-banner-guidance"');
    expect(appSource).toContain('window.__WEBTOAPPCLOUD_NATIVE_APP__');
    expect(appSource).toContain('data-webtoapp-pwa-install');
    expect(appSource).toContain(
      '.webtoappcloud-native-app [data-webtoapp-pwa-install]',
    );
    expect(appSource).toContain('Your regular navigation, buttons, and other website features remain visible.');
    expect(appSource).toContain('Can I hide my website’s own install banner in the app?');
  });
});
