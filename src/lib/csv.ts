const FORMULA_PREFIX_REGEX = /^[\t\r\n ]*[=+\-@\uFF1D\uFF0B\uFF0D\uFF20]|^[\t\r\n]/
const NEEDS_QUOTING_REGEX = /[",\n\r]/
const UTF8_BOM = '\uFEFF'

export interface SerializeCsvOptions {
  bom?: boolean
  escapeFormulas?: boolean
  lineEnding?: '\r\n' | '\n'
}

export function sanitizeCsvCell(
  value: unknown,
  options: { escapeFormulas?: boolean } = {},
): string {
  if (value === null || value === undefined) {
    return ''
  }

  const escapeFormulas = options.escapeFormulas ?? true
  const isNumericPrimitive =
    (typeof value === 'number' && Number.isFinite(value)) || typeof value === 'bigint'

  let text = String(value)
  if (escapeFormulas && !isNumericPrimitive && FORMULA_PREFIX_REGEX.test(text)) {
    text = `'${text}`
  }
  if (NEEDS_QUOTING_REGEX.test(text)) {
    return `"${text.replaceAll('"', '""')}"`
  }

  return text
}

export function encodeCsvRow(
  cells: readonly unknown[],
  options?: { escapeFormulas?: boolean },
): string {
  return cells.map(cell => sanitizeCsvCell(cell, options)).join(',')
}

export function serializeCsv(
  rows: Iterable<readonly unknown[]>,
  options: SerializeCsvOptions = {},
): string {
  const { bom = true, escapeFormulas = true, lineEnding = '\r\n' } = options
  const encodedRows: string[] = []

  for (const row of rows) {
    encodedRows.push(encodeCsvRow(row, { escapeFormulas }))
  }

  const body = encodedRows.join(lineEnding)
  return bom ? `${UTF8_BOM}${body}` : body
}

export function createCsvStream(
  rows: Iterable<readonly unknown[]> | AsyncIterable<readonly unknown[]>,
  options: SerializeCsvOptions = {},
): ReadableStream<Uint8Array> {
  const { bom = true, escapeFormulas = true, lineEnding = '\r\n' } = options
  const encoder = new TextEncoder()
  const iterator =
    Symbol.asyncIterator in rows ? rows[Symbol.asyncIterator]() : rows[Symbol.iterator]()

  let sentBom = !bom
  let isFirstRow = true

  return new ReadableStream<Uint8Array>({
    async cancel() {
      await iterator.return?.()
    },
    async pull(controller) {
      const { done, value } = await iterator.next()
      if (done) {
        if (!sentBom) {
          controller.enqueue(encoder.encode(UTF8_BOM))
        }
        controller.close()
        return
      }

      const prefix = `${sentBom ? '' : UTF8_BOM}${isFirstRow ? '' : lineEnding}`
      sentBom = true
      isFirstRow = false
      controller.enqueue(encoder.encode(`${prefix}${encodeCsvRow(value, { escapeFormulas })}`))
    },
  })
}
