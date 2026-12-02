import type { CreateEmailResponse } from 'resend'

import { Resend } from 'resend'

import { SUPPORT_CONFIG } from '@/lib/config/support'
import { env } from '@/lib/env'

import { sanitizeEmailHref, sanitizeEmailSubject } from './sanitize'

import 'server-only'

export { sanitizeEmailHref, sanitizeEmailSubject }

export const resend = new Resend(env.RESEND_API_KEY || 're_mock_test_key')

export const DEFAULT_EMAIL_FROM = env.EMAIL_FROM || `MeracikWeb <noreply@${SUPPORT_CONFIG.domain}>`

export interface TransactionalEmailPayload {
  from?: string
  html: string
  replyTo?: string | string[]
  subject: string
  text?: string
  to: string | string[]
}

export interface SendTransactionalEmailOptions {
  idempotencyKey?: string
  throwOnError?: boolean
}

/**
 * Sends a pre-rendered HTML email through Resend, strips subject newlines, optionally forwards
 * `idempotencyKey`, and inspects `{ data, error }` on every response.
 */
export async function sendTransactionalEmail(
  payload: TransactionalEmailPayload,
  options?: SendTransactionalEmailOptions,
): Promise<CreateEmailResponse> {
  const emailPayload = {
    from: payload.from || DEFAULT_EMAIL_FROM,
    html: payload.html,
    ...(payload.replyTo ? { replyTo: payload.replyTo } : {}),
    subject: sanitizeEmailSubject(payload.subject),
    ...(payload.text ? { text: payload.text } : {}),
    to: payload.to,
  }

  const response = options?.idempotencyKey
    ? await resend.emails.send(emailPayload, { idempotencyKey: options.idempotencyKey })
    : await resend.emails.send(emailPayload)

  if (response.error && options?.throwOnError !== false) {
    throw new Error(`Failed to send transactional email: ${response.error.message}`, {
      cause: response.error,
    })
  }

  return response
}
