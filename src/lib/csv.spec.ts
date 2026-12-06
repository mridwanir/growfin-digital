import { describe, expect, it } from 'vitest'

import { createCsvStream, encodeCsvRow, sanitizeCsvCell, serializeCsv } from './csv'

describe('sanitizeCsvCell', () => {
  it('converts null and undefined to empty string and quotes RFC 4180 special characters', () => {
    expect(sanitizeCsvCell(null)).toBe('')
    expect(sanitizeCsvCell(undefined)).toBe('')
    expect(sanitizeCsvCell('Espresso')).toBe('Espresso')
    expect(sanitizeCsvCell(true)).toBe('true')

    expect(sanitizeCsvCell('Kopi, Susu')).toBe('"Kopi, Susu"')
    expect(sanitizeCsvCell('Arabica "Gayo"')).toBe('"Arabica ""Gayo"""')
    expect(sanitizeCsvCell('Line 1\nLine 2')).toBe('"Line 1\nLine 2"')
    expect(sanitizeCsvCell('Line 1\rLine 2')).toBe('"Line 1\rLine 2"')
    expect(sanitizeCsvCell('Line 1\r\nLine 2')).toBe('"Line 1\r\nLine 2"')
  })

  it('preserves finite numeric primitives including negative numbers and bigints', () => {
    expect(sanitizeCsvCell(0)).toBe('0')
    expect(sanitizeCsvCell(25000)).toBe('25000')
    expect(sanitizeCsvCell(-5000)).toBe('-5000')
    expect(sanitizeCsvCell(-12.5)).toBe('-12.5')
    expect(sanitizeCsvCell(-5000n)).toBe('-5000')
    expect(sanitizeCsvCell(42n)).toBe('42')
    expect(sanitizeCsvCell(Number.NEGATIVE_INFINITY)).toBe("'-Infinity")
    expect(sanitizeCsvCell(Number.POSITIVE_INFINITY)).toBe('Infinity')
    expect(sanitizeCsvCell(Number.NaN)).toBe('NaN')
  })

  it('neutralizes OWASP CWE-1236 formula triggers including newline, full-width, and leading spaces', () => {
    expect(sanitizeCsvCell('=CMD("calc")')).toBe(`"'=CMD(""calc"")"`)
    expect(sanitizeCsvCell('+1+2')).toBe("'+1+2")
    expect(sanitizeCsvCell('-5000')).toBe("'-5000")
    expect(sanitizeCsvCell('-1+1')).toBe("'-1+1")
    expect(sanitizeCsvCell('@SUM(A1:A2)')).toBe("'@SUM(A1:A2)")
    expect(sanitizeCsvCell('\t=1+1')).toBe("'\t=1+1")
    expect(sanitizeCsvCell('\r=1+1')).toBe(`"'\r=1+1"`)
    expect(sanitizeCsvCell('\n=1+1')).toBe(`"'\n=1+1"`)

    // Full-width triggers
    expect(sanitizeCsvCell('\uFF1D1+1')).toBe("'\uFF1D1+1")
    expect(sanitizeCsvCell('\uFF0B1+1')).toBe("'\uFF0B1+1")
    expect(sanitizeCsvCell('\uFF0D1+1')).toBe("'\uFF0D1+1")
    expect(sanitizeCsvCell('\uFF20SUM(A1)')).toBe("'\uFF20SUM(A1)")

    // Leading ASCII spaces before formula triggers
    expect(sanitizeCsvCell(' =CMD()')).toBe("' =CMD()")
    expect(sanitizeCsvCell('  +1+1')).toBe("'  +1+1")
    expect(sanitizeCsvCell('   -1+1')).toBe("'   -1+1")
    expect(sanitizeCsvCell(' @SUM(A1)')).toBe("' @SUM(A1)")
    expect(sanitizeCsvCell(' \uFF1D1+1')).toBe("' \uFF1D1+1")

    // Ordinary leading spaces without formula triggers stay untouched
    expect(sanitizeCsvCell(' Espresso')).toBe(' Espresso')

    // escapeFormulas: false disables prefixing while preserving quoting
    expect(sanitizeCsvCell('=CMD("calc")', { escapeFormulas: false })).toBe('"=CMD(""calc"")"')
  })
})

describe('encodeCsvRow & serializeCsv', () => {
  it('encodes rows including empty separator rows and passes escapeFormulas option', () => {
    expect(encodeCsvRow(['Espresso', -5000, '=SUM(1,2)'])).toBe(`Espresso,-5000,"'=SUM(1,2)"`)
    expect(encodeCsvRow([])).toBe('')
    expect(encodeCsvRow(['=1+1'], { escapeFormulas: false })).toBe('=1+1')
  })

  it('emits UTF-8 BOM and CRLF line endings by default and supports custom options and iterables', () => {
    function* generateRows() {
      yield ['Name', 'Delta']
      yield ['Kopi, Susu', -5000]
      yield []
      yield ['=CMD()', null]
    }

    const defaultCsv = serializeCsv(generateRows())
    expect(defaultCsv).toBe(`\uFEFFName,Delta\r\n"Kopi, Susu",-5000\r\n\r\n'=CMD(),`)

    const customCsv = serializeCsv(
      [
        ['=1+1', 'a'],
        ['b', 'c'],
      ],
      {
        bom: false,
        escapeFormulas: false,
        lineEnding: '\n',
      },
    )
    expect(customCsv).toBe('=1+1,a\nb,c')

    expect(serializeCsv([])).toBe('\uFEFF')
    expect(serializeCsv([], { bom: false })).toBe('')
  })
})

async function collectStreamBytes(stream: ReadableStream<Uint8Array>): Promise<Uint8Array> {
  const reader = stream.getReader()
  const chunks: Uint8Array[] = []

  while (true) {
    const { done, value } = await reader.read()
    if (done) {
      break
    }
    chunks.push(value)
  }

  const totalLength = chunks.reduce((sum, chunk) => sum + chunk.byteLength, 0)
  const merged = new Uint8Array(totalLength)
  let offset = 0
  for (const chunk of chunks) {
    merged.set(chunk, offset)
    offset += chunk.byteLength
  }
  return merged
}

describe('createCsvStream', () => {
  it('streams UTF-8 BOM and CRLF-delimited encoded rows for sync and async iterables', async () => {
    async function* generateAsyncRows() {
      yield ['Item', 'Price']
      yield ['=CMD()', -5000]
      yield ['Kopi, Susu', 15000]
    }

    const bytes = await collectStreamBytes(createCsvStream(generateAsyncRows()))
    expect(Array.from(bytes.slice(0, 3))).toEqual([0xef, 0xbb, 0xbf])

    const decoded = new TextDecoder('utf-8', { ignoreBOM: true }).decode(bytes)
    expect(decoded).toBe(`\uFEFFItem,Price\r\n'=CMD(),-5000\r\n"Kopi, Susu",15000`)

    const syncBytes = await collectStreamBytes(
      createCsvStream(
        [
          ['=1+1', 'x'],
          ['y', 'z'],
        ],
        {
          bom: false,
          escapeFormulas: false,
          lineEnding: '\n',
        },
      ),
    )
    expect(new TextDecoder().decode(syncBytes)).toBe('=1+1,x\ny,z')
  })

  it('emits only UTF-8 BOM on empty iterable when bom is enabled and zero bytes when disabled', async () => {
    const withBom = await collectStreamBytes(createCsvStream([]))
    expect(Array.from(withBom)).toEqual([0xef, 0xbb, 0xbf])

    const withoutBom = await collectStreamBytes(createCsvStream([], { bom: false }))
    expect(withoutBom.byteLength).toBe(0)
  })

  it('calls iterator.return() when stream reader is cancelled', async () => {
    let returned = false
    async function* infiniteRows() {
      try {
        let i = 0
        while (true) {
          yield [`Row ${i}`, i]
          i += 1
        }
      } finally {
        returned = true
      }
    }

    const stream = createCsvStream(infiniteRows())
    const reader = stream.getReader()
    const firstChunk = await reader.read()
    expect(firstChunk.done).toBe(false)

    await reader.cancel('aborted')
    expect(returned).toBe(true)
  })
})
