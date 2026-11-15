import { describe, expect, it } from 'vitest';
import { normalizeWebsiteAddress } from '../src/lib/website-address';

describe('normalizeWebsiteAddress', () => {
  it('adds the selected HTTPS scheme to a domain with or without www', () => {
    expect(normalizeWebsiteAddress('www.testapk.com', 'https')).toBe('https://www.testapk.com/');
    expect(normalizeWebsiteAddress('testapk.com', 'https')).toBe('https://testapk.com/');
  });

  it('uses the selected HTTP scheme even if the user pasted another HTTP scheme', () => {
    expect(normalizeWebsiteAddress('https://www.testapk.com/store', 'http')).toBe(
      'http://www.testapk.com/store',
    );
  });

  it('normalizes an IPv4 address with optional port and path to HTTP', () => {
    expect(normalizeWebsiteAddress('192.168.1.1', 'ip')).toBe('http://192.168.1.1/');
    expect(normalizeWebsiteAddress('192.168.1.1:8080/admin', 'ip')).toBe(
      'http://192.168.1.1:8080/admin',
    );
  });

  it('rejects invalid IPs, other schemes, and blank values', () => {
    expect(() => normalizeWebsiteAddress('999.168.1.1', 'ip')).toThrow(/valid IPv4/);
    expect(() => normalizeWebsiteAddress('ftp://example.com', 'https')).toThrow(/Use HTTPS/);
    expect(() => normalizeWebsiteAddress('   ', 'https')).toThrow(/Enter a website address/);
  });
});
