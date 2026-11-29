// Shared auth + API-error helpers.
//
// IMPORTANT: decoding the JWT here is for UI VISIBILITY ONLY. The backend is the sole
// authorization authority and re-checks every action. These helpers only decide which
// buttons are worth showing; they never grant anything.

export const API_BASE = 'http://localhost:8000';

// Exact role strings carried in the JWT "role" claim (backend RoleEnum values).
export const ROLE_IO = 'Investigating Officer';
export const ROLE_SO = 'Station Officer';
export const ROLE_SUPERVISOR = 'Department Supervisor';
export const ROLE_ADMIN = 'System Administrator';

export type Role =
  | typeof ROLE_IO
  | typeof ROLE_SO
  | typeof ROLE_SUPERVISOR
  | typeof ROLE_ADMIN;

const KNOWN_ROLES: readonly string[] = [ROLE_IO, ROLE_SO, ROLE_SUPERVISOR, ROLE_ADMIN];

function decodeJwtPayload(token: string): Record<string, unknown> | null {
  try {
    const part = token.split('.')[1];
    if (!part) return null;
    const b64 = part.replace(/-/g, '+').replace(/_/g, '/');
    const padded = b64 + '='.repeat((4 - (b64.length % 4)) % 4);
    const bytes = Uint8Array.from(atob(padded), (c) => c.charCodeAt(0));
    const parsed = JSON.parse(new TextDecoder().decode(bytes));
    return parsed && typeof parsed === 'object' ? (parsed as Record<string, unknown>) : null;
  } catch {
    return null;
  }
}

// Role from the stored token, or null when there is no token / it cannot be read / the
// role is not one the backend defines. null means "unknown" and never unlocks anything.
export function getCurrentRole(): Role | null {
  const token = localStorage.getItem('token');
  if (!token) return null;
  const role = decodeJwtPayload(token)?.role;
  return typeof role === 'string' && KNOWN_ROLES.includes(role) ? (role as Role) : null;
}

// ---- Visibility rules (mirror the backend; the backend still enforces them) ----

// POST /cases/{id}/approve and /reject: Station Officer or Department Supervisor.
// (The backend additionally blocks approving an FIR you created/submitted yourself.)
export function canApproveOrReject(role: Role | null): boolean {
  return role === ROLE_SO || role === ROLE_SUPERVISOR;
}

// POST /cases/{id}/start-investigation: an authorized SO/Supervisor, or the IO assigned to
// the case. The frontend cannot establish assignment, so every known IO is shown the
// button and the backend rejects an unassigned IO with 403. Unknown role -> hidden.
export function canStartInvestigation(role: Role | null): boolean {
  return role === ROLE_SO || role === ROLE_SUPERVISOR || role === ROLE_IO;
}

// POST /cases/{id}/evidence/{eid}/archive: Department Supervisor or System Administrator.
export function canArchiveEvidence(role: Role | null): boolean {
  return role === ROLE_SUPERVISOR || role === ROLE_ADMIN;
}

// POST /cases/{id}/evidence/{eid}/verify and POST /cases/{id}/verify-integrity: no role
// restriction beyond case access, so every known role may see them (the backend returns
// 404 for a case the user cannot access).
export function canVerifyIntegrity(role: Role | null): boolean {
  return role !== null;
}

// GET /audit/logs, GET /audit/verify, GET /audit-logs: Department Supervisor or System Administrator.
export function canViewAuditLogs(role: Role | null): boolean {
  return role === ROLE_SUPERVISOR || role === ROLE_ADMIN;
}

// ---- Request / error helpers ----

export function authHeaders(extra?: Record<string, string>): Record<string, string> {
  return { Authorization: `Bearer ${localStorage.getItem('token')}`, ...(extra ?? {}) };
}

// Turns a FastAPI error body into readable text. Handles a string detail, a 422 list of
// validation errors, and object details such as {code, message} / {status, message}.
export function formatApiError(body: unknown, fallback = 'Request failed'): string {
  const detail = (body as { detail?: unknown } | null | undefined)?.detail;
  if (typeof detail === 'string' && detail.trim()) return detail;
  if (Array.isArray(detail) && detail.length > 0) {
    return detail
      .map((d) => {
        if (d && typeof d === 'object' && typeof (d as { msg?: unknown }).msg === 'string') {
          const loc = Array.isArray((d as { loc?: unknown[] }).loc) ? (d as { loc: unknown[] }).loc : [];
          const field = loc.length > 0 ? String(loc[loc.length - 1]) : '';
          return field ? `${field}: ${(d as { msg: string }).msg}` : (d as { msg: string }).msg;
        }
        return typeof d === 'string' ? d : JSON.stringify(d);
      })
      .join('\n');
  }
  if (detail && typeof detail === 'object') {
    const msg = (detail as { message?: unknown }).message;
    if (typeof msg === 'string' && msg.trim()) return msg;
    return JSON.stringify(detail);
  }
  return fallback;
}

// Reads a failed Response and returns a meaningful message, including for 401/403/429 and
// for bodies that are not JSON.
export async function readApiError(res: Response, fallback = 'Request failed'): Promise<string> {
  let body: unknown = null;
  try {
    const text = await res.text();
    try {
      body = JSON.parse(text);
    } catch {
      body = text ? { detail: text.slice(0, 300) } : null;
    }
  } catch {
    body = null;
  }
  const msg = formatApiError(body, '');
  if (msg) return msg;
  if (res.status === 401) return 'Your session is invalid or has expired. Please log in again.';
  if (res.status === 403) return 'You do not have permission to perform this action.';
  if (res.status === 429) return 'Too many attempts. Please wait and try again.';
  return `${fallback} (HTTP ${res.status})`;
}

export const NETWORK_ERROR_MESSAGE = 'Network error: could not reach the PRAMANA server.';
