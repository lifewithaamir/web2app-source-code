export type WebsiteAddressMode = 'https' | 'http' | 'ip';

function stripHttpScheme(value: string): string {
  const trimmed = value.trim();
  if (/^https?:\/\//i.test(trimmed)) return trimmed.replace(/^https?:\/\//i, '');
  if (/^[a-z][a-z\d+.-]*:\/\//i.test(trimmed)) {
    throw new Error('Use HTTPS, HTTP, or choose the IP address option.');
  }
  return trimmed.replace(/^\/+/, '');
}

export function normalizeWebsiteAddress(value: string, mode: WebsiteAddressMode): string {
  const address = stripHttpScheme(value);
  if (!address || /\s/.test(address)) {
    throw new Error('Enter a website address to continue.');
  }

  if (mode === 'ip') {
    const authority = address.split(/[/?#]/, 1)[0] ?? '';
    const ipHost = authority.replace(/:\d+$/, '');
    const octets = ipHost.split('.');
    if (
      octets.length !== 4 ||
      !octets.every((part) => /^\d{1,3}$/.test(part) && Number(part) >= 0 && Number(part) <= 255)
    ) {
      throw new Error('Enter a valid IPv4 address, such as 192.168.1.1.');
    }
    try {
      return new URL(`http://${address}`).toString();
    } catch {
      throw new Error('Check the IP address and optional port or path.');
    }
  }

  try {
    const parsed = new URL(`${mode}://${address}`);
    if (!parsed.hostname || parsed.username || parsed.password) {
      throw new Error();
    }
    return parsed.toString();
  } catch {
    throw new Error('Enter a valid website address, such as example.com or www.example.com.');
  }
}
