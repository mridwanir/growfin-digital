const ALLOWED_EMAIL_PROTOCOLS: Record<string, true> = {
  'http:': true,
  'https:': true,
  'mailto:': true,
}

/**
 * Validates a URL used inside transactional email markup, permitting only `http:`, `https:`, and
 * `mailto:` schemes so `javascript:`, `data:`, `vbscript:`, and malformed links are rejected.
 */
export function sanitizeEmailHref(url: string): string {
  const trimmed = url.trim()
  if (!trimmed) {
    throw new Error('Invalid email URL: value must not be empty')
  }

  let parsed: URL
  try {
    parsed = new URL(trimmed)
  } catch {
    throw new Error(`Invalid email URL: ${url}`)
  }

  if (!ALLOWED_EMAIL_PROTOCOLS[parsed.protocol]) {
    throw new Error(`Unsafe email link protocol: ${parsed.protocol}`)
  }

  return parsed.href
}

/**
 * Strips carriage-return and line-feed control characters from email subjects to block SMTP/HTTP
 * header injection.
 */
export function sanitizeEmailSubject(subject: string): string {
  return subject.replaceAll(/[\r\n]/g, '')
}
