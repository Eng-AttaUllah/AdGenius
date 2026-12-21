export function authErrorMessage(code: string | null | undefined): string | null {
  if (!code) return null;
  switch (code) {
    case "google_not_configured":
      return "Google sign-in isn't configured on this server yet. Add Google OAuth credentials to enable it.";
    case "account_link_required":
    case "google_account_link_required":
      return "An account with this email already exists. Sign in with your email and password, then link Google from Account Settings.";
    case "google_email_unverified":
      return "Google didn't confirm that this email address is verified, so we couldn't sign you in.";
    case "google_account_conflict":
      return "This Google account is already connected to a different AdGenius account.";
    case "google_email_mismatch":
      return "Use the same Google account email as your signed-in account when linking Google.";
    case "google_state_invalid":
      return "Your Google sign-in session expired or couldn't be verified. Please try again.";
    case "google_link_session_mismatch":
      return "Sign in again to the account you want to link before connecting Google.";
    case "google_server_not_configured":
      return "Authentication isn't fully configured on this server yet. Set SESSION_SECRET in the backend environment.";
    case "google_cancelled":
      return "Google sign-in was cancelled. You can try again whenever you're ready.";
    case "google_auth_failed":
      return "We couldn't complete Google sign-in. Please try again.";
    case "account_disabled":
      return "This account has been disabled. Contact support if you believe this is a mistake.";
    case "INVALID_CREDENTIALS":
      return "Incorrect email or username, or password.";
    case "EMAIL_IN_USE":
      return "An account with this email already exists.";
    case "USERNAME_IN_USE":
      return "That username is already taken. Please try another one.";
    case "RATE_LIMITED":
    case "LOGIN_RATE_LIMITED":
      return "Too many attempts. Please wait a few minutes and try again.";
    case "EMAIL_NOT_VERIFIED":
      return "Verify your email address before signing in.";
    case "EMAIL_CHANGE_REQUIRES_VERIFICATION":
      return "Changing your sign-in email requires verification and isn't available here.";
    case "EMAIL_NOT_CONFIGURED":
      return "Email delivery isn't configured on this server yet.";
    default:
      return null;
  }
}

export const PASSWORD_HELP = "At least 10 characters with at least one letter and one number.";
export const PASSWORD_PATTERN = /^(?=.*[A-Za-z])(?=.*\d).{10,}$/;
export const EMAIL_PATTERN = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;
export const USERNAME_PATTERN = /^[a-z0-9_.-]{3,30}$/;

export function safeNextPath(value: string | null): string {
  const candidate = value?.trim();
  if (
    !candidate ||
    !candidate.startsWith("/") ||
    candidate.startsWith("//") ||
    candidate.includes("\\") ||
    candidate.includes("://") ||
    candidate.includes("\r") ||
    candidate.includes("\n") ||
    candidate.length > 512 ||
    candidate.startsWith("/api/")
  ) {
    return "/dashboard";
  }
  if (candidate.startsWith("/login") || candidate.startsWith("/register")) {
    return "/dashboard";
  }
  return candidate;
}
