/**
 * Client API — replacement for the SDK createActionClient.
 *
 * Old (Muse Space):  createActionClient from '@hatch/space-sdk'
 *                      POST ./actions via SDK RPC, viewer from SDK.
 * New (standalone):   plain fetch('/actions', {action, args}),
 *                      session token in Authorization header (set on
 *                      login/register) and cookie `edie_session`.
 *
 * Usage (after the client build is exported and api.ts is swapped):
 *   import { callAction } from './client-api';
 *   const me = await callAction('me', {});
 *   const shop = await callAction('getshop', {});
 *
 * Response shape mirrors the server: { ok: true, result } on success,
 * { error } otherwise. 501 action_not_wired means the handler has not
 * been wired yet (Step 1b) — the UI must surface that, not fake data.
 */
export async function callAction<T = unknown>(
  action: string,
  args: Record<string, unknown> = {},
): Promise<T> {
  const token =
    typeof localStorage !== "undefined"
      ? localStorage.getItem("edie_session")
      : null;
  const res = await fetch("/actions", {
    method: "POST",
    headers: {
      "content-type": "application/json",
      ...(token ? { authorization: `Bearer ${token}` } : {}),
    },
    body: JSON.stringify({ action, args }),
  });
  const body = (await res.json()) as {
    ok?: boolean;
    result?: T;
    error?: string;
    action?: string;
    hint?: string;
  };
  if (!res.ok || body.error) {
    const err = new Error(
      body.error === "action_not_wired"
        ? `Action ${action} is not wired yet (migration Step 1b pending).`
        : `Action ${action} failed: ${body.error ?? res.status}`,
    );
    (err as Error & { code?: string }).code = body.error;
    throw err;
  }
  return body.result as T;
}

export function saveSessionToken(token: string): void {
  localStorage.setItem("edie_session", token);
  document.cookie = `edie_session=${encodeURIComponent(token)}; path=/; max-age=${60 * 60 * 24 * 30}; samesite=lax`;
}

export function clearSessionToken(): void {
  localStorage.removeItem("edie_session");
  document.cookie = "edie_session=; path=/; max-age=0";
}
