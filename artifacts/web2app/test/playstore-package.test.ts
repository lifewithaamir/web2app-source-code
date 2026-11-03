import { describe, expect, it } from 'vitest';
import { createPlayStoreSigningBundle, suggestPlayStorePackageName } from '../src/lib/playstore-package';

describe('Play Store package helpers', () => {
  it('suggests a valid package name from the app name and website domain', () => {
    expect(suggestPlayStorePackageName('Play Store test app', 'https://www.example.com'))
      .toBe('com.example.playstoretestapp');
    expect(suggestPlayStorePackageName('WebToAppCloud', 'https://webtoappcloud.com'))
      .toBe('com.webtoappcloud.app');
  });

  it('creates a private ZIP containing the PKCS#12 key and its credentials', async () => {
    const keyBytes = new Uint8Array([1, 2, 3]);
    const keyFile = {
      name: 'upload-key.p12',
      size: keyBytes.length,
      arrayBuffer: async () => keyBytes.buffer,
    } as unknown as File;

    const zip = await createPlayStoreSigningBundle(keyFile, {
      alias: 'upload-alias',
      keystorePassword: 'store-secret',
      keyPassword: 'key-secret',
    });
    const bytes = new Uint8Array(await zip.arrayBuffer());
    const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    const decoder = new TextDecoder();
    expect(zip.type).toBe('application/zip');
    expect(view.getUint32(0, true)).toBe(0x04034b50);

    const firstNameLength = view.getUint16(26, true);
    const firstDataLength = view.getUint32(18, true);
    const firstName = decoder.decode(bytes.subarray(30, 30 + firstNameLength));
    expect(firstName).toBe('signing/upload-key.p12');
    expect(view.getUint32(14, true)).toBe(0x55bc801d);
    expect(Array.from(bytes.subarray(30 + firstNameLength, 30 + firstNameLength + firstDataLength)))
      .toEqual([1, 2, 3]);

    const secondHeaderOffset = 30 + firstNameLength + firstDataLength;
    expect(view.getUint32(secondHeaderOffset, true)).toBe(0x04034b50);
    const archiveText = decoder.decode(bytes);
    expect(archiveText).toContain('signing/UPLOAD-KEY-CREDENTIALS.txt');
    expect(archiveText).toContain('Key alias: upload-alias');
    expect(archiveText).toContain('Keystore password: store-secret');
    expect(archiveText).toContain('Key password: key-secret');
    expect(view.getUint32(bytes.length - 22, true)).toBe(0x06054b50);
  });

  it('rejects a key file type that cannot be reused by the Play Store workflow', async () => {
    const keyFile = {
      name: 'source.zip',
      size: 1,
      arrayBuffer: async () => new Uint8Array([1]).buffer,
    } as unknown as File;

    await expect(createPlayStoreSigningBundle(keyFile, {
      alias: 'alias',
      keystorePassword: 'store-secret',
      keyPassword: 'key-secret',
    })).rejects.toThrow('.p12 or .pfx');
  });
});
