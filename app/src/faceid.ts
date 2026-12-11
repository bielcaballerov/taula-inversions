// Face ID, Touch ID or the device code, through passkeys (WebAuthn).
// Sign-in is verified by Supabase Auth. The app lock is a local check that hides the screen:
// what protects the data is still the Supabase session and RLS.
import { supabase } from './data';

const LOCK_KEY = 'inversions:lock';

export const passkeysSupported = () =>
  typeof window !== 'undefined' && window.isSecureContext && 'PublicKeyCredential' in window;

export const lockEnabled = () => localStorage.getItem(LOCK_KEY) === '1';
export const setLockEnabled = (on: boolean) => (on ? localStorage.setItem(LOCK_KEY, '1') : localStorage.removeItem(LOCK_KEY));

/** Last moment the app was unlocked or signed in, so signing in does not ask for Face ID twice. */
let lastUnlock: number | null = null;
export const markUnlocked = () => { lastUnlock = Date.now(); };
export const unlockedAt = () => lastUnlock;

type ErrLike = { code?: string; name?: string; message?: string; cause?: { name?: string } } | null | undefined;

/** True when the person closed the Face ID sheet: not an error worth a message. */
function cancelled(e: ErrLike) {
  return e?.code === 'ERROR_CEREMONY_ABORTED' || e?.name === 'NotAllowedError' || e?.cause?.name === 'NotAllowedError' || e?.name === 'AbortError';
}

/** Catalan message for a failed passkey call, or null if the person just cancelled. */
export function passkeyError(err: unknown): string | null {
  const e = err as (ErrLike & { error_code?: string; status?: number }) | null;
  if (!e || cancelled(e)) return null;
  const code = e.error_code ?? e.code ?? '';
  const bio = bioName();
  if (code === 'passkey_disabled') return `${cap(bio)} encara no està activat a Supabase (Authentication › Passkeys).`;
  if (code === 'ERROR_AUTHENTICATOR_PREVIOUSLY_REGISTERED' || e.cause?.name === 'InvalidStateError') return `Aquest dispositiu ja té ${bio} activat per a aquesta app.`;
  if (code === 'ERROR_INVALID_DOMAIN' || code === 'ERROR_INVALID_RP_ID' || e.cause?.name === 'SecurityError') return `${cap(bio)} només funciona des de l'adreça publicada de l'app, no des d'aquesta.`;
  if (code === 'webauthn_challenge_expired') return 'Ha passat massa estona. Torna-ho a provar.';
  if (e.message?.includes('does not support WebAuthn')) return 'Aquest navegador no admet passkeys.';
  if (e.status && e.status >= 400 && e.status < 500) return `Supabase no ha reconegut aquesta passkey. Entra amb la contrasenya i torna a activar ${bio} a Ajustos.`;
  return `No s'ha pogut fer servir ${bio}. Comprova la connexió i torna-ho a provar.`;
}

export async function signInWithFaceId(): Promise<string | null> {
  const { error } = await supabase!.auth.signInWithPasskey();
  if (error) return passkeyError(error);
  markUnlocked();
  return null;
}

/**
 * Asks the device to confirm it's you with any passkey saved for this site (Face ID, Touch ID or the code).
 * Works offline: nothing is sent, the response only tells us the person was verified.
 */
export async function verifyOnDevice(): Promise<boolean> {
  if (!passkeysSupported()) return false;
  try {
    const cred = (await navigator.credentials.get({
      publicKey: { challenge: crypto.getRandomValues(new Uint8Array(32)), userVerification: 'required', timeout: 60_000 },
    })) as PublicKeyCredential | null;
    if (!cred) return false;
    const flags = new Uint8Array((cred.response as AuthenticatorAssertionResponse).authenticatorData)[32] ?? 0;
    const verified = (flags & 0x04) !== 0; // UV flag: the person was verified, not just present
    if (verified) markUnlocked();
    return verified;
  } catch {
    return false;
  }
}

const cap = (t: string) => t[0]!.toUpperCase() + t.slice(1);

/** What the device calls it, for button labels. */
export function bioName(): string {
  const ua = navigator.userAgent;
  if (/iPhone|iPad/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1)) return 'Face ID';
  if (/Macintosh/.test(ua)) return 'Touch ID';
  return 'la passkey';
}
