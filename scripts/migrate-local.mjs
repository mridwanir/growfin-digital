/**
 * Applies Drizzle migrations to the local PGlite server started by `pnpm dev`.
 *
 * `pglite-server --include-database-url` only sets `DATABASE_URL`, while `drizzle.config.ts`
 * prefers `DATABASE_URL_UNPOOLED`, which drizzle-kit would otherwise read from `.env`. Pinning both
 * variables here keeps local migrations off any remote database, whatever the env file holds.
 */
import { spawn } from 'node:child_process'
import { fileURLToPath } from 'node:url'

const localUrl = process.env.DATABASE_URL

if (!localUrl || !/^postgres(?:ql)?:\/\/[^@]*@(?:127\.0\.0\.1|localhost):\d+\//u.test(localUrl)) {
  console.error('migrate-local: DATABASE_URL must point to the local PGlite server.')
  process.exit(1)
}

const drizzleKit = fileURLToPath(new URL('../node_modules/drizzle-kit/bin.cjs', import.meta.url))

const child = spawn(process.execPath, [drizzleKit, 'migrate'], {
  env: { ...process.env, DATABASE_URL: localUrl, DATABASE_URL_UNPOOLED: localUrl },
  stdio: 'inherit',
})

child.on('close', code => {
  process.exit(code ?? 1)
})
