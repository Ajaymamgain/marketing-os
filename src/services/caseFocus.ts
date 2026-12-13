// A short-lived handoff covers both the mounted desk and a lazy route change.
// No case data or credentials are persisted to the browser.
export type CaseFocus = { filter: 'all' | 'review' | 'failed'; job?: string };
let pending: CaseFocus | undefined;
const listeners = new Set<() => void>();
export function requestCaseFocus(focus: CaseFocus) {
  pending = focus;
  listeners.forEach((consume) => consume());
  window.setTimeout(() => {
    if (pending === focus) pending = undefined;
  }, 15000);
}
export function onCaseFocus(apply: (focus: CaseFocus) => void) {
  const consume = () => {
    const value = pending;
    pending = undefined;
    if (value) apply(value);
  };
  listeners.add(consume);
  consume();
  return () => {
    listeners.delete(consume);
  };
}
