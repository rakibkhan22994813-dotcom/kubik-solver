export const NO_INTERNET_MESSAGE = 'Internet is unavailable';
export const NO_INTERNET_TOAST_MS = 3000;

export function isLoopbackHostname(hostname: string): boolean {
  const clean = hostname.trim().toLowerCase();
  return (
    clean === 'localhost' ||
    clean === '127.0.0.1' ||
    clean === '0.0.0.0' ||
    clean === '::1' ||
    clean === '[::1]'
  );
}

/**
 * Mobile browsers, embedded iframes, and VPN transitions frequently report
 * navigator.onLine === false even while HTTPS traffic to the app host works.
 * When hosted on a non-loopback domain, reaching /api/health proves real internet.
 */
export function shouldProbeServerForOnlineStatus(args: {
  hostname: string;
  navigatorOnLine: boolean;
}): boolean {
  if (args.navigatorOnLine) return false;
  return !isLoopbackHostname(args.hostname);
}

export function isFetchNetworkFailure(err: unknown): boolean {
  if (!(err instanceof Error)) return false;
  const name = err.name.toLowerCase();
  const msg = err.message.toLowerCase();
  return (
    name === 'typeerror' ||
    msg.includes('failed to fetch') ||
    msg.includes('networkerror') ||
    msg.includes('load failed') ||
    msg.includes('err_internet_disconnected') ||
    msg.includes('network request failed')
  );
}

export async function probeRemoteHealth(timeoutMs: number = 2500): Promise<boolean> {
  if (typeof fetch !== 'function') return false;
  const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
  const timer =
    controller && typeof window !== 'undefined'
      ? window.setTimeout(() => controller.abort(), timeoutMs)
      : null;
  try {
    const res = await fetch(`/api/health?_t=${Date.now()}`, {
      method: 'GET',
      cache: 'no-store',
      signal: controller?.signal,
    });
    if (!res.ok) return false;
    const data = (await res.json().catch(() => null)) as { ok?: boolean } | null;
    return Boolean(data?.ok);
  } catch {
    return false;
  } finally {
    if (timer !== null && typeof window !== 'undefined') {
      window.clearTimeout(timer);
    }
  }
}
