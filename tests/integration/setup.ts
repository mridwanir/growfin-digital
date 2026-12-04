import { setupServer } from 'msw/node'
import fs from 'node:fs'
import path from 'node:path'
import { afterAll, afterEach, beforeAll, vi } from 'vitest'

import { handlers } from './msw/handlers'

const nextCacheMocks = vi.hoisted(() => ({
  cacheLife: vi.fn(),
  cacheTag: vi.fn(),
  revalidatePath: vi.fn(),
  revalidateTag: vi.fn(),
  updateTag: vi.fn(),
}))

vi.mock('server-only', () => ({}))

vi.mock('next/cache', () => nextCacheMocks)

try {
  const dbUrl = fs.readFileSync(path.join(process.cwd(), '.temp/test-db-url'), 'utf-8').trim()
  if (dbUrl) {
    process.env.DATABASE_URL = dbUrl
    process.env.DATABASE_URL_UNPOOLED = dbUrl
  }
} catch {}
export const server = setupServer(...handlers)

beforeAll(() => {
  server.listen({ onUnhandledFrame: 'bypass' })
})

afterEach(() => {
  server.resetHandlers()
  nextCacheMocks.cacheLife.mockClear()
  nextCacheMocks.cacheTag.mockClear()
  nextCacheMocks.revalidatePath.mockClear()
  nextCacheMocks.revalidateTag.mockClear()
  nextCacheMocks.updateTag.mockClear()
})

afterAll(() => {
  server.close()
})
