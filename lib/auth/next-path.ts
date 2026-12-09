const MAX_PATH_LENGTH = 2048;

/**
 * Only allow same-site paths after sign-in. Rejects protocol-relative URLs,
 * backslash tricks, control characters, and the login page itself.
 */
export function safeNextPath(value: unknown): string {
  if (typeof value !== "string") return "/";
  if (value.length === 0 || value.length > MAX_PATH_LENGTH) return "/";
  if (!value.startsWith("/")) return "/";
  if (value.startsWith("//") || value.startsWith("/\\")) return "/";
  if (value.includes("\\") || /[\u0000-\u001f\u007f]/.test(value)) return "/";
  if (value === "/login" || value.startsWith("/login?")) return "/";
  return value;
}
