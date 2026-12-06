import type { AuthSession } from "../types";
import { normalizeRole } from "../types";

const DEFAULT_EXPIRY_SKEW_MS = 5_000;

function decodeBase64Url(segment: string): string {
  const normalized = segment.replace(/-/g, "+").replace(/_/g, "/");
  const padLen = (4 - (normalized.length % 4)) % 4;
  const padded = normalized + "=".repeat(padLen);

  const binary = atob(padded);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return new TextDecoder().decode(bytes);
}

/** Decode JWT `exp` claim in milliseconds, or return `null` for non-JWT / tokens without `exp`. */
export function parseJwtExpMs(token: string): number | null {
  const parts = token.trim().split(".");
  if (parts.length !== 3 || !parts[1]) return null;
  try {
    const payload = JSON.parse(decodeBase64Url(parts[1])) as { exp?: unknown };
    if (typeof payload?.exp === "number" && Number.isFinite(payload.exp)) {
      return payload.exp * 1000;
    }
    return null;
  } catch {
    return null;
  }
}

/** Return true if a JWT has an `exp` claim that is expired (within `skewMs`), false for non-JWT tokens. */
export function isTokenExpired(
  token: string,
  nowMs = Date.now(),
  skewMs = DEFAULT_EXPIRY_SKEW_MS
): boolean {
  const expMs = parseJwtExpMs(token);
  if (expMs === null) return false;
  return expMs <= nowMs + skewMs;
}

/** Return remaining milliseconds before JWT expiration (minus `skewMs`), or `null` if no `exp` claim. */
export function getTokenRemainingMs(
  token: string,
  nowMs = Date.now(),
  skewMs = DEFAULT_EXPIRY_SKEW_MS
): number | null {
  const expMs = parseJwtExpMs(token);
  if (expMs === null) return null;
  return Math.max(0, expMs - nowMs - skewMs);
}

/** Read and validate the persisted auth session from localStorage; remove expired or malformed entries. */
export function readStoredAuthSession(
  storageKey: string,
  nowMs = Date.now()
): { session: AuthSession | null; expired: boolean } {
  try {
    const raw = localStorage.getItem(storageKey);
    if (!raw) return { session: null, expired: false };
    const parsed = JSON.parse(raw) as Partial<AuthSession> | null;
    if (!parsed?.token || typeof parsed.token !== "string") {
      localStorage.removeItem(storageKey);
      return { session: null, expired: false };
    }
    if (isTokenExpired(parsed.token, nowMs)) {
      localStorage.removeItem(storageKey);
      return { session: null, expired: true };
    }
    return {
      session: {
        token: parsed.token,
        username: typeof parsed.username === "string" ? parsed.username : "",
        role: normalizeRole(parsed.role),
      },
      expired: false,
    };
  } catch {
    try {
      localStorage.removeItem(storageKey);
    } catch {
      // Ignore storage errors
    }
    return { session: null, expired: false };
  }
}
