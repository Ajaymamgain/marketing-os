/**
 * Explicit read-only sample mode guard (?demo=1).
 * Never activates in production builds unless VITE_ENABLE_DEMO_DATA === 'true'.
 */

export const DEMO_MODE_EVENT = 'dm:demo-mode-change';

export function isDemoModeAllowed(): boolean {
  return Boolean(import.meta.env.DEV || import.meta.env.VITE_ENABLE_DEMO_DATA === 'true');
}

export function isDemoOptedOut(search?: string): boolean {
  try {
    const query = typeof search === 'string' ? search : window.location.search;
    return new URLSearchParams(query).get('demo') === '0';
  } catch {
    return false;
  }
}

export function isDemoMode(search?: string): boolean {
  if (!isDemoModeAllowed()) return false;
  try {
    const query = typeof search === 'string' ? search : window.location.search;
    return new URLSearchParams(query).get('demo') === '1';
  } catch {
    return false;
  }
}

export function setDemoModeInUrl(enabled: boolean): void {
  if (!isDemoModeAllowed()) return;
  try {
    const url = new URL(window.location.href);
    url.searchParams.set('demo', enabled ? '1' : '0');
    if (!enabled) {
      // Discard sample selection and in-memory results before fetching workspace data.
      for (const param of ['account', 'unit', 'intelligence_view']) url.searchParams.delete(param);
      window.location.replace(url.href);
      return;
    }
    window.history.replaceState(window.history.state, '', url);
    window.dispatchEvent(new CustomEvent(DEMO_MODE_EVENT, { detail: { enabled } }));
  } catch {
    // Ignore history errors in restricted frames
  }
}

export function buildWorkspaceHref(options: {
  hash: string;
  params?: Record<string, string | null | undefined>;
  preserveDemo?: boolean;
}): string {
  const cleanHash = options.hash.replace(/^#/, '');
  const search = new URLSearchParams();

  if (options.preserveDemo !== false && isDemoMode()) {
    search.set('demo', '1');
  }

  if (options.params) {
    for (const [key, value] of Object.entries(options.params)) {
      if (value !== null && value !== undefined && value !== '') {
        search.set(key, value);
      }
    }
  }

  const qs = search.toString();
  return `/${qs ? `?${qs}` : ''}#${cleanHash}`;
}
