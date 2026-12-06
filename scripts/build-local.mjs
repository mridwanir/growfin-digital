import { PGlite } from '@electric-sql/pglite'
import { PGLiteSocketServer } from '@electric-sql/pglite-socket'
import { drizzle } from 'drizzle-orm/node-postgres'
import { migrate } from 'drizzle-orm/node-postgres/migrator'
import { spawn } from 'node:child_process'
import { Pool } from 'pg'

function runBuild(env) {
  return new Promise((resolve, reject) => {
    const child =
      process.platform === 'win32'
        ? spawn('pnpm run build:next', {
            env,
            shell: true,
            stdio: 'inherit',
          })
        : spawn('pnpm', ['run', 'build:next'], {
            env,
            stdio: 'inherit',
          })

    child.on('error', reject)
    child.on('close', (code, signal) => {
      if (signal) {
        reject(new Error(`pnpm run build:next terminated by signal ${signal}`))
        return
      }
      resolve(code ?? 1)
    })
  })
}

const pglite = new PGlite()
const server = new PGLiteSocketServer({
  db: pglite,
  host: '127.0.0.1',
  maxConnections: 10,
  port: 0,
})

let serverStarted = false

try {
  await server.start()
  serverStarted = true

  const databaseUrl = `postgresql://postgres:postgres@${server.getServerConn()}/postgres`
  const setupPool = new Pool({ connectionString: databaseUrl, max: 2 })

  try {
    const migrationDb = drizzle({ client: setupPool })
    await migrate(migrationDb, { migrationsFolder: './migrations' })
  } finally {
    await setupPool.end()
  }

  const exitCode = await runBuild({
    ...process.env,
    DATABASE_URL: databaseUrl,
    DATABASE_URL_UNPOOLED: databaseUrl,
  })

  process.exitCode = exitCode
} finally {
  if (serverStarted) {
    await server.stop()
  }
  await pglite.close()
}
