/** How long the app may stay in the background before it asks for Face ID again. */
export const LOCK_AFTER_MS = 60_000;

/**
 * Whether the app should show the lock screen.
 * `since` is the last moment the app was known to be in use: when it was unlocked or signed in,
 * or when it went to the background. null means "never in this page", i.e. a cold start.
 */
export function shouldLock(enabled: boolean, since: number | null, now: number): boolean {
  if (!enabled) return false;
  if (since === null) return true;
  return now - since >= LOCK_AFTER_MS;
}
