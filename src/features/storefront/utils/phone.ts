export const INDONESIAN_MOBILE_REGEX = /^628\d{7,12}$/

export function isIndonesianMobileNumber(phone?: string | null): boolean {
  const normalized = normalizeWaNumber(phone)
  return INDONESIAN_MOBILE_REGEX.test(normalized)
}

export function stripIndonesianPhonePrefix(phone?: string | null): string {
  if (!phone) return ''
  let digits = phone.replace(/\D/g, '')
  if (digits.startsWith('620')) {
    digits = digits.slice(3)
  } else if (digits.startsWith('62')) {
    digits = digits.slice(2)
  } else if (digits.startsWith('0')) {
    digits = digits.slice(1)
  }
  return digits
}

/**
 * Normalizes phone numbers to international WhatsApp format without leading + sign or punctuation.
 * Converts local Indonesian formats (08..., +628..., 628..., +62 08...) to clean 628...
 * click-to-chat format.
 */
export function normalizeWaNumber(phone?: string | null): string {
  if (!phone) return ''
  let digits = phone.replace(/\D/g, '')
  if (!digits) return ''

  // Edge case: redundant 0 following Indonesian country code (+62 08...)
  if (digits.startsWith('620')) {
    digits = `62${digits.slice(3)}`
  } else if (digits.startsWith('0')) {
    digits = `62${digits.slice(1)}`
  } else if (digits.startsWith('8')) {
    digits = `62${digits}`
  }

  return digits
}

/**
 * Resolves and normalizes a tenant's WhatsApp contact number from branding content, explicit
 * waNumber, or fallback phone number.
 */
export function resolveTenantWhatsAppNumber(
  tenant?: {
    brandingContent?: unknown
    phone?: string | null
    waNumber?: string | null
  } | null,
): string {
  if (!tenant) return ''
  const branding = (tenant.brandingContent as Record<string, unknown> | null) || {}
  const socialLinks = branding.socialLinks as Record<string, { url?: string }> | undefined
  const candidates = [
    socialLinks?.whatsapp?.url,
    typeof branding.waNumber === 'string' ? branding.waNumber : undefined,
    tenant.waNumber,
    tenant.phone,
  ]
  for (const candidate of candidates) {
    if (typeof candidate !== 'string') continue
    const normalized = normalizeWaNumber(candidate)
    if (INDONESIAN_MOBILE_REGEX.test(normalized)) {
      return normalized
    }
  }
  return ''
}
