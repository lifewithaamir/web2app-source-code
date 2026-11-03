/**
 * Creates a small, first-party signal for repeat-request abuse prevention.
 * No browser identifier is stored locally; the server receives only this
 * digest and stores a secret-keyed digest of it, never the source attributes.
 */
export async function createDeviceFingerprint(): Promise<string | undefined> {
  if (typeof window === "undefined" || !globalThis.crypto?.subtle) {
    return undefined;
  }

  try {
    const nav = window.navigator as Navigator & {
      deviceMemory?: number;
    };
    const signal = JSON.stringify({
      version: 1,
      platform: nav.platform || "unknown",
      language: nav.language || "unknown",
      languages: nav.languages?.slice(0, 3) ?? [],
      timezone: Intl.DateTimeFormat().resolvedOptions().timeZone || "unknown",
      screen: [
        window.screen.width,
        window.screen.height,
        window.screen.colorDepth,
      ],
      cores: nav.hardwareConcurrency || 0,
      memory: nav.deviceMemory || 0,
      touchPoints: nav.maxTouchPoints || 0,
    });
    const digest = await globalThis.crypto.subtle.digest(
      "SHA-256",
      new TextEncoder().encode(signal),
    );
    return Array.from(new Uint8Array(digest), (byte) =>
      byte.toString(16).padStart(2, "0"),
    ).join("");
  } catch {
    // IP and the signed first-party cookie remain as fallback protections.
    return undefined;
  }
}
