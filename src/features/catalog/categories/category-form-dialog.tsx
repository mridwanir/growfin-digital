'use client'

import type { CatalogCategory } from '../types'

import { AlertCircle } from 'lucide-react'
import { useTranslations } from 'next-intl'
import { useId, useRef, useState, useTransition } from 'react'

import { Alert, AlertDescription } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogBody,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Field, FieldDescription, FieldError, FieldGroup, FieldLabel } from '@/components/ui/field'
import { Input } from '@/components/ui/input'

import { createProductCategoryAction, updateProductCategoryAction } from '../actions'
import { CATEGORY_SLUG_REGEX, slugifyCategoryName } from '../schemas'

export interface CategoryFormDialogProps {
  category?: CatalogCategory
  mode: 'create' | 'edit'
  onOpenChange: (open: boolean) => void
  onSaved: (saved: CatalogCategory) => void
  open: boolean
  sortOrder?: number
}

interface CategoryFormBodyProps {
  category?: CatalogCategory
  mode: 'create' | 'edit'
  onClose: () => void
  onSaved: (saved: CatalogCategory) => void
  sortOrder?: number
}

function extractValidationFieldErrors(
  fieldErrors: Record<string, string[] | undefined> | undefined,
): Record<string, string[]> {
  const result: Record<string, string[]> = {}
  if (!fieldErrors) {
    return result
  }
  for (const [key, messages] of Object.entries(fieldErrors)) {
    if (messages && messages.length > 0) {
      result[key] = messages
    }
  }
  return result
}

function CategoryFormBody({ category, mode, onClose, onSaved, sortOrder }: CategoryFormBodyProps) {
  const t = useTranslations('catalog.categoryFormDialog')

  const nameInputId = useId()
  const nameErrorId = useId()
  const slugInputId = useId()
  const slugHintId = useId()
  const slugErrorId = useId()

  const nameInputRef = useRef<HTMLInputElement>(null)
  const slugInputRef = useRef<HTMLInputElement>(null)

  const [name, setName] = useState(mode === 'edit' && category ? category.name : '')
  const [slug, setSlug] = useState(mode === 'edit' && category ? category.slug : '')
  const [isSlugManuallyEdited, setIsSlugManuallyEdited] = useState(mode === 'edit')
  const [formError, setFormError] = useState<string | null>(null)
  const [fieldErrors, setFieldErrors] = useState<Record<string, string[]>>({})
  const [isPending, startTransition] = useTransition()

  function handleNameChange(nextName: string) {
    setName(nextName)
    if (mode === 'create' && !isSlugManuallyEdited) {
      setSlug(slugifyCategoryName(nextName))
    }
    if (fieldErrors.name) {
      setFieldErrors(prev => {
        const { name: _removed, ...rest } = prev
        return rest
      })
    }
  }

  function handleSlugChange(nextSlug: string) {
    setIsSlugManuallyEdited(true)
    setSlug(nextSlug)
    if (fieldErrors.slug) {
      setFieldErrors(prev => {
        const { slug: _removed, ...rest } = prev
        return rest
      })
    }
  }

  function focusFirstInvalidField(errors: Record<string, string[]>) {
    if (errors.name?.length) {
      nameInputRef.current?.focus()
      return
    }
    if (errors.slug?.length) {
      slugInputRef.current?.focus()
    }
  }

  function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()

    const trimmedName = name.trim()
    const trimmedSlug = slug.trim()
    const clientErrors: Record<string, string[]> = {}

    if (!trimmedName) {
      clientErrors.name = [t('nameRequiredError')]
    }
    if (trimmedSlug.length > 0 && !CATEGORY_SLUG_REGEX.test(trimmedSlug)) {
      clientErrors.slug = [t('slugInvalidError')]
    }

    if (Object.keys(clientErrors).length > 0) {
      setFieldErrors(clientErrors)
      setFormError(null)
      focusFirstInvalidField(clientErrors)
      return
    }

    setFieldErrors({})
    setFormError(null)

    startTransition(async () => {
      const payload = {
        name: trimmedName,
        ...(trimmedSlug.length > 0 ? { slug: trimmedSlug } : {}),
        ...(mode === 'create' && sortOrder !== undefined ? { sortOrder } : {}),
      }

      const result =
        mode === 'edit' && category
          ? await updateProductCategoryAction({ categoryId: category.id, ...payload })
          : await createProductCategoryAction(payload)

      if (result.data === undefined) {
        const nextFieldErrors = extractValidationFieldErrors(result.validationErrors?.fieldErrors)
        setFieldErrors(nextFieldErrors)
        const hasVisibleFieldError = Boolean(
          nextFieldErrors.name?.length || nextFieldErrors.slug?.length,
        )
        const firstFieldError = Object.values(nextFieldErrors).flat()[0]
        setFormError(
          result.serverError ??
            result.validationErrors?.formErrors?.[0] ??
            (hasVisibleFieldError ? null : (firstFieldError ?? t('saveFailedFallback'))),
        )
        focusFirstInvalidField(nextFieldErrors)
        return
      }

      onSaved(result.data)
      onClose()
    })
  }

  const nameError = fieldErrors.name?.[0]
  const slugError = fieldErrors.slug?.[0]

  return (
    <form noValidate className="flex flex-col" onSubmit={handleSubmit}>
      <DialogHeader>
        <DialogTitle>{mode === 'edit' ? t('editTitle') : t('createTitle')}</DialogTitle>
        <DialogDescription>
          {mode === 'edit' ? t('editDescription') : t('createDescription')}
        </DialogDescription>
      </DialogHeader>

      <DialogBody className="flex flex-col gap-4">
        {formError && (
          <Alert variant="destructive">
            <AlertCircle aria-hidden="true" />
            <AlertDescription>{formError}</AlertDescription>
          </Alert>
        )}

        <FieldGroup>
          <Field data-invalid={Boolean(nameError)}>
            <FieldLabel htmlFor={nameInputId}>{t('nameLabel')}</FieldLabel>
            <Input
              ref={nameInputRef}
              required
              aria-describedby={nameError ? nameErrorId : undefined}
              aria-invalid={Boolean(nameError)}
              autoComplete="off"
              id={nameInputId}
              name="name"
              placeholder={t('namePlaceholder')}
              value={name}
              onChange={event => handleNameChange(event.target.value)}
            />
            <FieldError id={nameErrorId}>{nameError}</FieldError>
          </Field>

          <Field data-invalid={Boolean(slugError)}>
            <FieldLabel htmlFor={slugInputId}>{t('slugLabel')}</FieldLabel>
            <Input
              ref={slugInputRef}
              aria-describedby={slugError ? `${slugHintId} ${slugErrorId}` : slugHintId}
              aria-invalid={Boolean(slugError)}
              autoCapitalize="none"
              autoComplete="off"
              autoCorrect="off"
              className="font-mono"
              id={slugInputId}
              name="slug"
              placeholder={t('slugPlaceholder')}
              spellCheck={false}
              value={slug}
              onChange={event => handleSlugChange(event.target.value)}
            />
            <FieldDescription id={slugHintId}>{t('slugHint')}</FieldDescription>
            <FieldError id={slugErrorId}>{slugError}</FieldError>
          </Field>
        </FieldGroup>
      </DialogBody>

      <DialogFooter>
        <Button disabled={isPending} type="button" variant="outline" onClick={onClose}>
          {t('cancel')}
        </Button>
        <Button disabled={isPending} type="submit" variant="default">
          {isPending ? t('submitting') : mode === 'edit' ? t('submitEdit') : t('submitCreate')}
        </Button>
      </DialogFooter>
    </form>
  )
}

export function CategoryFormDialog({
  category,
  mode,
  onOpenChange,
  onSaved,
  open,
  sortOrder,
}: CategoryFormDialogProps) {
  const tCommon = useTranslations('common')

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent closeLabel={tCommon('actions.close')}>
        <CategoryFormBody
          key={`${mode}:${category?.id ?? 'new'}:${open ? 'open' : 'closed'}`}
          category={category}
          mode={mode}
          sortOrder={sortOrder}
          onClose={() => onOpenChange(false)}
          onSaved={onSaved}
        />
      </DialogContent>
    </Dialog>
  )
}
