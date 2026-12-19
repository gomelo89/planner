import { isAuthError, isAuthRetryableFetchError } from "@supabase/supabase-js";

/**
 * Auth errors that mean the stored session is unusable (revoked or expired
 * refresh token, malformed JWT, missing session). These should sign the user
 * out rather than crash the request. Retryable network failures are excluded
 * so a transient Supabase outage does not log everyone out.
 */
export function isInvalidSessionError(error: unknown) {
  return isAuthError(error) && !isAuthRetryableFetchError(error);
}

export function isSupabaseAuthCookie(name: string) {
  return name.startsWith("sb-") && name.includes("-auth-token");
}
