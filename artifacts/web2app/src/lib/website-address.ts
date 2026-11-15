export type WebsiteAddressMode = 'https' | 'http' | 'ip';

function parseWebsiteAddressInput(value: string): {
  address: string;
  explicitMode: WebsiteAddressMode | null;
} {
  const trimmed = value.trim();
  const httpScheme = trimmed.match(/^(https?):\/\//i);
  if (httpScheme) {
    return {
      address: trimmed.slice(httpScheme[0].length),
      explicitMode: httpScheme[1].toLowerCase() as 'https' | 'http',
    };
  }
  if (/^[a-z][a-z\d+.-]*:\/\//i.test(trimmed)) {
    throw new Error('Use HTTPS, HTTP, or choose the IP address option.');
  }
  return { address: trimmed.replace(/^\/+/, ''), explicitMode: null };
}

export function normalizeWebsiteAddress(value: string, mode: WebsiteAddressMode): string {
  const { address, explicitMode } = parseWebsiteAddressInput(value);
  const selectedMode = explicitMode ?? mode;
  if (!address || /\s/.test(address)) {
    throw new Error('Enter a website address to continue.');
  }

  if (selectedMode === 'ip') {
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
    const parsed = new URL(`${selectedMode}://${address}`);
    if (!parsed.hostname || parsed.username || parsed.password) {
      throw new Error();
    }
    return parsed.toString();
  } catch {
    throw new Error('Enter a valid website address, such as example.com or www.example.com.');
  }
}
