/**
 * Builds the CORS origin check from CORS_ORIGIN (comma-separated).
 * Exact origins match as-is; an entry with one "*" matches any run of
 * characters except "/" (used for Vercel preview deployments).
 */
export function parseCorsOrigins(raw: string): (string | RegExp)[] {
  return raw
    .split(',')
    .map((origin) => origin.trim().replace(/\/+$/, ''))
    .filter((origin) => origin.length > 0)
    .map((origin) => {
      if (!origin.includes('*')) {
        return origin;
      }
      const escaped = origin
        .split('*')
        .map((part) => part.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'))
        .join('[^/]*');
      return new RegExp(`^${escaped}$`);
    });
}

export function isOriginAllowed(
  origin: string | undefined,
  allowed: (string | RegExp)[],
): boolean {
  if (!origin) {
    // Same-origin requests, curl, Render health checks
    return true;
  }
  return allowed.some((entry) =>
    typeof entry === 'string' ? entry === origin : entry.test(origin),
  );
}
