import { env } from '@/lib/env'

import 'server-only'

type EnvRecord = typeof env
type StringEnvKey = {
  [K in keyof EnvRecord]-?: Exclude<EnvRecord[K], undefined> extends string ? K : never
}[keyof EnvRecord]

export function getServerEnvString(key: StringEnvKey): string | undefined {
  if (process.env.NODE_ENV === 'test') {
    const val = process.env[key]?.trim()
    return val ? val : undefined
  }
  return env[key]?.trim() || undefined
}
