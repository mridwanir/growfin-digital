export interface ActionValidationErrorsLike {
  fieldErrors?: Record<string, string[] | undefined>
  formErrors?: string[]
}

export interface ActionResultLike {
  serverError?: string
  validationErrors?: ActionValidationErrorsLike
}

export interface FormServerErrorIssue {
  message: string
}

export interface FormServerErrors {
  fields: Record<string, FormServerErrorIssue[]>
  form?: string
}

const ARRAY_INDEX_SEGMENT_REGEX = /^(?:0|[1-9]\d*)$/

export function toBracketFieldPath(dotPath: string): string {
  if (!dotPath || !dotPath.includes('.')) {
    return dotPath
  }

  const segments = dotPath.split('.')
  let bracketPath = ''
  for (const segment of segments) {
    if (ARRAY_INDEX_SEGMENT_REGEX.test(segment)) {
      bracketPath += `[${segment}]`
    } else {
      bracketPath += bracketPath.length > 0 ? `.${segment}` : segment
    }
  }

  return bracketPath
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

export function toFormServerErrors(result: ActionResultLike | null | undefined): FormServerErrors {
  const fields: Record<string, FormServerErrorIssue[]> = {}
  const rawFieldErrors = getActionFieldErrors(result)

  for (const [dotPath, messages] of Object.entries(rawFieldErrors)) {
    const bracketPath = toBracketFieldPath(dotPath)
    const issues = messages.map(message => ({ message }))
    const existing = fields[bracketPath]
    fields[bracketPath] = existing ? [...existing, ...issues] : issues
  }

  const formError =
    (result?.serverError && result.serverError.length > 0 ? result.serverError : undefined) ??
    result?.validationErrors?.formErrors?.find(Boolean)

  return formError ? { fields, form: formError } : { fields }
}

export function toFormFieldErrorsFromIssues(
  issues: ReadonlyArray<{ message: string; path: ReadonlyArray<PropertyKey> }>,
): Record<string, FormServerErrorIssue[]> {
  const fields: Record<string, FormServerErrorIssue[]> = {}
  for (const issue of issues) {
    if (issue.path.length === 0) {
      continue
    }
    const bracketPath = toBracketFieldPath(issue.path.map(String).join('.'))
    const entry: FormServerErrorIssue = { message: issue.message }
    const existing = fields[bracketPath]
    fields[bracketPath] = existing ? [...existing, entry] : [entry]
  }
  return fields
}
