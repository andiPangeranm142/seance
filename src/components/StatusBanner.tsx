/**
 * StatusBanner component for Séance.
 * 
 * Displays loading stages, errors, and fallback notices with
 * accessibility support (aria-live polite, role status).
 */

/**
 * Status states for the banner.
 */
export type StatusBannerStatus = "idle" | "loading" | "success" | "error" | "fallback";

/**
 * Props for StatusBanner component.
 * 
 * @param status - Current status: idle (nothing shown), loading, error, or fallback
 * @param message - Error message or fallback notice
 * @param stage - Loading stage text (e.g., "Consulting the archives…")
 */
export interface StatusBannerProps {
  status: StatusBannerStatus;
  message?: string;
  stage?: string;
}

/**
 * StatusBanner component - displays loading, error, and fallback states.
 * 
 * Features:
 * - Idle: returns null (nothing rendered)
 * - Loading: shows stage text
 * - Error: shows message with error styling
 * - Fallback: shows fallback notice
 * - Root has aria-live="polite" and role="status" for screen reader announcements
 */
export default function StatusBanner({
  status,
  message,
  stage,
}: StatusBannerProps): React.ReactNode {
  if (status === "idle") {
    return null;
  }

  return (
    <div
      className={`status-banner status-banner-${status}`}
      role="status"
      aria-live="polite"
    >
      {status === "loading" && stage && <p>{stage}</p>}
      {status === "success" && message && (
        <p className="status-banner-message status-banner-message-success">{message}</p>
      )}
      {status === "error" && message && (
        <p className="status-banner-message" role="alert">
          {message}
        </p>
      )}
      {status === "fallback" && message && (
        <p className="status-banner-message status-banner-message-fallback">
          {message}
        </p>
      )}
    </div>
  );
}
