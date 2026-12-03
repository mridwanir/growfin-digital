'use client'

import type { CatalogRetryBannerLabels } from './labels'

import { AlertCircle, CheckCircle2, Sparkles } from 'lucide-react'
import { useRouter } from 'next/navigation'
import { useState } from 'react'

import { Alert, AlertDescription } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { Spinner } from '@/components/ui/spinner'

interface GenerateErrorResponse {
  error?: string
}

export type { CatalogRetryBannerLabels }

export interface CatalogRetryBannerProps {
  labels: CatalogRetryBannerLabels
}

export function CatalogRetryBanner({ labels }: CatalogRetryBannerProps) {
  const router = useRouter()

  const [isPending, setIsPending] = useState(false)
  const [errorMessage, setErrorMessage] = useState<string | null>(null)
  const [succeeded, setSucceeded] = useState(false)

  const handleRetry = async () => {
    setIsPending(true)
    setErrorMessage(null)

    try {
      const response = await fetch('/api/generate', {
        body: JSON.stringify({ replaceEmptyOnly: true }),
        headers: { 'Content-Type': 'application/json' },
        method: 'POST',
      })

      if (!response.ok) {
        let serverError: string | undefined
        try {
          const payload = (await response.json()) as GenerateErrorResponse
          serverError = typeof payload.error === 'string' ? payload.error : undefined
        } catch {
          serverError = undefined
        }
        setErrorMessage(serverError || labels.error)
        return
      }

      setSucceeded(true)
      router.refresh()
    } catch {
      setErrorMessage(labels.error)
    } finally {
      setIsPending(false)
    }
  }

  return (
    <Card className="border-spark-border bg-spark-subtle">
      <CardContent className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-start gap-3">
          <div className="bg-card text-spark-text border-spark-border flex size-10 shrink-0 items-center justify-center rounded-lg border">
            <Sparkles aria-hidden="true" className="size-5" />
          </div>
          <div className="flex flex-col gap-1">
            <h2 className="text-primary text-sm font-semibold">{labels.title}</h2>
            <p className="text-secondary text-xs text-pretty">{labels.description}</p>
            {errorMessage && (
              <Alert className="mt-1" variant="destructive">
                <AlertCircle aria-hidden="true" className="size-4" />
                <AlertDescription>{errorMessage}</AlertDescription>
              </Alert>
            )}
            {succeeded && (
              <p
                aria-live="polite"
                className="text-success-text mt-1 inline-flex items-center gap-1.5 text-xs font-medium"
                role="status"
              >
                <CheckCircle2 aria-hidden="true" className="size-3.5 shrink-0" />
                {labels.success}
              </p>
            )}
          </div>
        </div>

        <div className="shrink-0">
          <Button disabled={isPending || succeeded} type="button" onClick={handleRetry}>
            {isPending ? (
              <>
                <Spinner aria-hidden="true" className="mr-2" />
                {labels.loading}
              </>
            ) : (
              <>
                <Sparkles aria-hidden="true" className="mr-2 size-4" />
                {labels.button}
              </>
            )}
          </Button>
        </div>
      </CardContent>
    </Card>
  )
}
