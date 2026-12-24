/**
 * Validates if a URL is safe to render as a link.
 * Only allows http and https schemes.
 * Rejects javascript:, data:, and other potentially dangerous schemes.
 */
export function normalizeEvidenceUrl(value: string): string | null {
  const trimmed = value.trim()

  if (!trimmed) {
    return null
  }

  // Reject raw control characters (including newlines/tabs) that some
  // renderers mishandle. Allow percent-encoded control bytes (e.g. %0A).
  // Matching raw control bytes is intentional here.
  if (/[\x00-\x1f\x7f]/.test(trimmed)) {
    return null
  }

  try {
    const parsed = new URL(trimmed)
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      return null
    }
    // Reject userinfo-bearing URLs (e.g. https://trusted.com@evil.com or
    // https://user:pass@host). This includes credentials provided percent-
    // encoded; the URL parser exposes them on `username`/`password`.
    if (parsed.username || parsed.password) {
      return null
    }
    return trimmed
  } catch {
    return null
  }
}

export function isSafeEvidenceUrl(value: string): boolean {
  return normalizeEvidenceUrl(value) !== null
}

/** Private, loopback and link-local IPv4 ranges that a webhook must not target. */
const PRIVATE_IPV4_PATTERNS = [
  /^0\./,
  /^10\./,
  /^127\./,
  /^169\.254\./,
  /^192\.168\./,
  /^172\.(1[6-9]|2\d|3[01])\./,
]

function isPrivateHost(hostname: string): boolean {
  const host = hostname.toLowerCase().replace(/^\[|\]$/g, "")
  if (host === "" || host === "localhost" || host.endsWith(".localhost")) {
    return true
  }
  if (PRIVATE_IPV4_PATTERNS.some((pattern) => pattern.test(host))) {
    return true
  }
  // IPv6 loopback, unique-local (fc00::/7) and link-local (fe80::/10).
  if (host === "::1" || host === "::") return true
  if (/^f[cd][0-9a-f]{2}:/.test(host)) return true
  if (/^fe[89ab][0-9a-f]:/.test(host)) return true
  return false
}

/**
 * Validates a webhook destination. Only public `https://` URLs are accepted:
 * `http://`, credentials, localhost, loopback, private and link-local hosts are
 * rejected. Returns the trimmed URL when it is valid, otherwise `null`.
 */
export function normalizePublicHttpsUrl(value: string): string | null {
  const normalized = normalizeEvidenceUrl(value)
  if (normalized === null) return null

  let parsed: URL
  try {
    parsed = new URL(normalized)
  } catch {
    return null
  }
  if (parsed.protocol !== "https:") {
    return null
  }
  if (isPrivateHost(parsed.hostname)) {
    return null
  }
  return normalized
}

export function isPublicHttpsUrl(value: string): boolean {
  return normalizePublicHttpsUrl(value) !== null
}
