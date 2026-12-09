/**
 * Explicit read-only sample mode guard (?demo=1).
 * Never activates silently on normal URLs or in production builds unless
 * VITE_ENABLE_DEMO_DATA === 'true' AND ?demo=1 is present in the URL.
 */

export function isDemoModeAllowed(): boolean {
  return Boolean(import.meta.env.DEV || import.meta.env.VITE_ENABLE_DEMO_DATA === 'true');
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
