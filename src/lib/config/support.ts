export const SUPPORT_EMAIL = 'support@meracikweb.id'
export const SUPPORT_WHATSAPP_NUMBER = '6289630352370'
export const SUPPORT_DOMAIN = 'meracikweb.id'

export const SUPPORT_CONFIG = {
  domain: SUPPORT_DOMAIN,
  email: SUPPORT_EMAIL,
  whatsappNumber: SUPPORT_WHATSAPP_NUMBER,
} as const

export function buildSupportWhatsAppUrl(message?: string): string {
  const baseUrl = `https://wa.me/${SUPPORT_WHATSAPP_NUMBER}`
  if (!message) {
    return baseUrl
  }
  return `${baseUrl}?text=${encodeURIComponent(message)}`
}
