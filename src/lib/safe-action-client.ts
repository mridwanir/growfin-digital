export interface ActionValidationErrorsLike {
  fieldErrors?: Record<string, string[] | undefined>
  formErrors?: string[]
}

export interface ActionResultLike {
  serverError?: string
  validationErrors?: ActionValidationErrorsLike
}

export function getActionFieldErrors(
  result: ActionResultLike | null | undefined,
): Record<string, string[]> {
  const normalized: Record<string, string[]> = {}
  const fieldErrors = result?.validationErrors?.fieldErrors
  if (!fieldErrors) {
    return normalized
  }

  for (const [key, messages] of Object.entries(fieldErrors)) {
    const filtered = messages?.filter(Boolean)
    if (filtered && filtered.length > 0) {
      normalized[key] = filtered
    }
  }

  return normalized
}

export function getActionErrorMessage(
  result: ActionResultLike | null | undefined,
  fallback: string,
): string {
  if (result?.serverError) {
    return result.serverError
  }

  const formError = result?.validationErrors?.formErrors?.find(Boolean)
  if (formError) {
    return formError
  }

  const fieldError = Object.values(result?.validationErrors?.fieldErrors ?? {})
    .flat()
    .find(Boolean)
  return fieldError ?? fallback
}
