/**
 * Normalizes a user-supplied Host server address into a clean origin URL.
 * Supports entering bare IP:port or IP/hostname (e.g. "192.168.1.10:3005" or "192.168.1.10")
 * without manually typing "http://" or "https://".
 */
export function normalizeHostUrl(raw: string, defaultPort = 3005): string {
  const trimmed = raw.trim().replace(/\/+$/, '');
  if (!trimmed) return '';

  const hasScheme = /^https?:\/\//i.test(trimmed);
  const candidate = hasScheme ? trimmed : `http://${trimmed}`;

  try {
    const parsed = new URL(candidate);
    if (!parsed.hostname) {
      return candidate;
    }
    if (!hasScheme && !parsed.port) {
      parsed.port = String(defaultPort);
    }
    return parsed.origin;
  } catch {
    return candidate;
  }
}
