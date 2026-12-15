// The diary window's password. Only a salted PBKDF2 hash is kept, in a local file of this PC (never synced).
// The diary files themselves stay plain: agents must read and write them. So this keeps the window shut, nothing more.

/** When the diary window asks: every time it opens, or once per day (this PC's date). */
export type Ask = "always" | "daily";

export interface DiaryLock {
  salt: string;
  hash: string;
  iter: number;
  ask?: "daily"; // missing = "always"
  openedOn?: string; // YYYY-MM-DD of the last unlock, kept only for "daily"
}

/** Anyone who can edit files on this PC can already delete the lock, so trusting openedOn adds no hole. */
export const mustAsk = (lock: DiaryLock, today: string) => lock.ask !== "daily" || lock.openedOn !== today;

/** In the app data folder, beside settings.json but apart from it: the main window rewrites settings.json whole. */
export const LOCK_FILE = "diary-lock.json";
export const MIN_PASSWORD = 4;

const b64 = (u: Uint8Array) => btoa(String.fromCharCode(...u));
const unb64 = (s: string) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));

async function derive(pw: string, salt: Uint8Array<ArrayBuffer>, iter: number): Promise<Uint8Array> {
  // NFC: a Korean IME may hand over the same syllables decomposed.
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(pw.normalize("NFC")), "PBKDF2", false, ["deriveBits"]);
  return new Uint8Array(await crypto.subtle.deriveBits({ name: "PBKDF2", hash: "SHA-256", salt, iterations: iter }, key, 256));
}

/** 600,000 rounds: OWASP's figure for PBKDF2-SHA256. */
export async function makeLock(pw: string, iter = 600_000): Promise<DiaryLock> {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  return { salt: b64(salt), hash: b64(await derive(pw, salt, iter)), iter };
}

export async function checkLock(pw: string, lock: DiaryLock): Promise<boolean> {
  const got = await derive(pw, unb64(lock.salt), lock.iter);
  const want = unb64(lock.hash);
  let diff = got.length ^ want.length;
  for (let i = 0; i < got.length; i++) diff |= got[i] ^ want[i];
  return diff === 0;
}

/** The lock file's text; anything that is not a lock (missing, "null", damaged) means no password. */
export function parseLock(text: string | null): DiaryLock | null {
  try {
    const v = JSON.parse(text ?? "");
    const ok = v && typeof v.salt === "string" && typeof v.hash === "string" && Number.isInteger(v.iter) && v.iter > 0;
    if (!ok) return null;
    const lock: DiaryLock = { salt: v.salt, hash: v.hash, iter: v.iter };
    if (v.ask === "daily") lock.ask = "daily";
    if (typeof v.openedOn === "string" && /^\d{4}-\d{2}-\d{2}$/.test(v.openedOn)) lock.openedOn = v.openedOn;
    return lock;
  } catch {
    return null;
  }
}
