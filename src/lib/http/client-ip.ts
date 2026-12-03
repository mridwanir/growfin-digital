import { env } from '@/lib/env'

import 'server-only'

const DEFAULT_FALLBACK_IP = '127.0.0.1'
const DEFAULT_IP_HEADERS = ['x-vercel-forwarded-for', 'x-real-ip', 'x-forwarded-for'] as const

type ParsedIp =
  | { int: bigint; octets: [number, number, number, number]; version: 4 }
  | {
      groups: [number, number, number, number, number, number, number, number]
      int: bigint
      version: 6
    }

interface ParsedCidr {
  version: 4 | 6
  network: bigint
  mask: bigint
}

function getEnvString(key: 'TRUSTED_PROXIES' | 'TRUSTED_PROXY_HEADER'): string | undefined {
  if (process.env.NODE_ENV === 'test') {
    const val = process.env[key]?.trim()
    return val ? val : undefined
  }
  return env[key]?.trim() || undefined
}

function parsePort(portStr: string): boolean {
  if (!/^\d{1,5}$/.test(portStr)) return false
  const port = Number(portStr)
  return port >= 0 && port <= 65535
}

function stripBracketedHostAndPort(value: string): string | null {
  const closeIdx = value.indexOf(']')
  if (closeIdx <= 1) return null
  const remainder = value.slice(closeIdx + 1)
  if (remainder !== '' && (!remainder.startsWith(':') || !parsePort(remainder.slice(1)))) {
    return null
  }
  return value.slice(1, closeIdx)
}

function stripUnbracketedIpv4Port(value: string): string | null {
  const firstColon = value.indexOf(':')
  if (firstColon === -1 || firstColon !== value.lastIndexOf(':')) return value
  return parsePort(value.slice(firstColon + 1)) ? value.slice(0, firstColon) : null
}

function stripPortAndQuotes(raw: string): string | null {
  let value = raw.trim()
  if (value.startsWith('"') && value.endsWith('"') && value.length >= 2) {
    value = value.slice(1, -1).trim()
  }
  if (!value) return null

  const host = value.startsWith('[')
    ? stripBracketedHostAndPort(value)
    : stripUnbracketedIpv4Port(value)
  if (!host) return null

  const zoneIdx = host.indexOf('%')
  const cleaned = zoneIdx === -1 ? host : host.slice(0, zoneIdx)
  return cleaned || null
}

function parseIpv4Octets(ip: string): [number, number, number, number] | null {
  const parts = ip.split('.')
  if (parts.length !== 4) return null
  const octets: number[] = []
  for (const part of parts) {
    if (!/^(?:0|[1-9]\d{0,2})$/.test(part)) return null
    const num = Number(part)
    if (num < 0 || num > 255) return null
    octets.push(num)
  }
  return [octets[0], octets[1], octets[2], octets[3]]
}

function ipv4OctetsToBigInt(octets: [number, number, number, number]): bigint {
  return (
    (BigInt(octets[0]) << 24n) |
    (BigInt(octets[1]) << 16n) |
    (BigInt(octets[2]) << 8n) |
    BigInt(octets[3])
  )
}

function parseIpv6Side(segment: string, allowEmbeddedIpv4: boolean): number[] | null {
  if (!segment) return []
  const parts = segment.split(':')
  const groups: number[] = []

  for (let i = 0; i < parts.length; i++) {
    const part = parts[i]
    if (allowEmbeddedIpv4 && i === parts.length - 1 && part.includes('.')) {
      const v4 = parseIpv4Octets(part)
      if (!v4) return null
      groups.push((v4[0] << 8) | v4[1], (v4[2] << 8) | v4[3])
      continue
    }
    if (!/^[0-9a-f]{1,4}$/i.test(part)) return null
    groups.push(Number.parseInt(part, 16))
  }
  return groups
}

function parseIpv6Groups(
  ip: string,
): [number, number, number, number, number, number, number, number] | null {
  if (!ip.includes(':')) return null
  const doubleColonParts = ip.split('::')
  if (doubleColonParts.length > 2) return null

  if (doubleColonParts.length === 1) {
    const groups = parseIpv6Side(doubleColonParts[0], true)
    if (!groups || groups.length !== 8) return null
    return groups as [number, number, number, number, number, number, number, number]
  }

  const left = parseIpv6Side(doubleColonParts[0], false)
  const right = parseIpv6Side(doubleColonParts[1], true)
  if (!left || !right) return null

  const zeroFillCount = 8 - (left.length + right.length)
  if (zeroFillCount < 1) return null

  const groups = [...left, ...Array.from<number>({ length: zeroFillCount }).fill(0), ...right]
  return groups as [number, number, number, number, number, number, number, number]
}

function parseIp(raw: string): ParsedIp | null {
  const cleaned = stripPortAndQuotes(raw)
  if (!cleaned) return null

  const v4 = parseIpv4Octets(cleaned)
  if (v4) {
    return { int: ipv4OctetsToBigInt(v4), octets: v4, version: 4 }
  }

  const v6 = parseIpv6Groups(cleaned)
  if (!v6) return null

  // Unwrap IPv4-mapped IPv6 (::ffff:0:0/96)
  if (v6[0] === 0 && v6[1] === 0 && v6[2] === 0 && v6[3] === 0 && v6[4] === 0 && v6[5] === 0xffff) {
    const octets: [number, number, number, number] = [
      (v6[6] >> 8) & 0xff,
      v6[6] & 0xff,
      (v6[7] >> 8) & 0xff,
      v6[7] & 0xff,
    ]
    return { int: ipv4OctetsToBigInt(octets), octets, version: 4 }
  }

  let int = 0n
  for (const group of v6) {
    int = (int << 16n) | BigInt(group)
  }
  return { groups: v6, int, version: 6 }
}

function findLongestZeroRun(groups: readonly number[]): { length: number; start: number } {
  let bestStart = -1
  let bestLength = 0
  let currentStart = -1
  let currentLength = 0

  for (let i = 0; i < groups.length; i++) {
    if (groups[i] === 0) {
      if (currentStart === -1) {
        currentStart = i
        currentLength = 1
      } else {
        currentLength++
      }
      if (currentLength > bestLength) {
        bestStart = currentStart
        bestLength = currentLength
      }
    } else {
      currentStart = -1
      currentLength = 0
    }
  }

  return bestLength >= 2 ? { length: bestLength, start: bestStart } : { length: 0, start: -1 }
}

function formatIpv6(groups: readonly number[]): string {
  const { start, length } = findLongestZeroRun(groups)
  if (start === -1) {
    return groups.map(g => g.toString(16)).join(':')
  }

  const left = groups
    .slice(0, start)
    .map(g => g.toString(16))
    .join(':')
  const right = groups
    .slice(start + length)
    .map(g => g.toString(16))
    .join(':')
  return `${left}::${right}`
}

function formatParsedIp(parsed: ParsedIp): string {
  return parsed.version === 4 ? parsed.octets.join('.') : formatIpv6(parsed.groups)
}

function createBitMask(totalBits: number, prefixLength: number): bigint {
  if (prefixLength <= 0) return 0n
  return ((1n << BigInt(prefixLength)) - 1n) << BigInt(totalBits - prefixLength)
}

function parseTrustedCidr(entry: string): ParsedCidr | null {
  const trimmed = entry.trim()
  if (!trimmed) return null

  const slashIdx = trimmed.indexOf('/')
  if (slashIdx === -1) {
    const parsed = parseIp(trimmed)
    if (!parsed) return null
    const bits = parsed.version === 4 ? 32 : 128
    return {
      mask: createBitMask(bits, bits),
      network: parsed.int,
      version: parsed.version,
    }
  }

  const ipPart = trimmed.slice(0, slashIdx)
  const prefixPart = trimmed.slice(slashIdx + 1)
  if (!/^\d{1,3}$/.test(prefixPart)) return null

  const parsed = parseIp(ipPart)
  if (!parsed) return null

  const maxBits = parsed.version === 4 ? 32 : 128
  const prefix = Number(prefixPart)
  if (prefix < 0 || prefix > maxBits) return null

  const mask = createBitMask(maxBits, prefix)
  return {
    mask,
    network: parsed.int & mask,
    version: parsed.version,
  }
}

function isTrustedProxy(parsed: ParsedIp, cidrs: readonly ParsedCidr[]): boolean {
  for (const cidr of cidrs) {
    if (cidr.version === parsed.version && (parsed.int & cidr.mask) === cidr.network) {
      return true
    }
  }
  return false
}

function extractRightmostUntrustedIp(
  headerValue: string,
  trustedCidrs: readonly ParsedCidr[],
): ParsedIp | null {
  const parts = headerValue.split(',')
  for (let i = parts.length - 1; i >= 0; i--) {
    const parsed = parseIp(parts[i])
    if (!parsed) continue
    if (!isTrustedProxy(parsed, trustedCidrs)) {
      return parsed
    }
  }
  return null
}

export function canonicalizeClientIp(raw: string): string | null {
  const parsed = parseIp(raw)
  return parsed ? formatParsedIp(parsed) : null
}

export function normalizeIpForRateLimit(ip: string): string {
  const parsed = parseIp(ip)
  if (!parsed) return ip.trim()
  if (parsed.version === 4) {
    return parsed.octets.join('.')
  }
  const masked = [
    parsed.groups[0],
    parsed.groups[1],
    parsed.groups[2],
    parsed.groups[3],
    0,
    0,
    0,
    0,
  ]
  return `${formatIpv6(masked)}/64`
}

export function getTrustedProxyConfig(): {
  ipAddressHeaders: string[]
  ipv6Subnet: 64
  trustedProxies: string[]
} {
  const customHeader = getEnvString('TRUSTED_PROXY_HEADER')?.toLowerCase()
  const rawProxies = getEnvString('TRUSTED_PROXIES')

  const ipAddressHeaders = customHeader
    ? [customHeader, ...DEFAULT_IP_HEADERS.filter(h => h !== customHeader)]
    : [...DEFAULT_IP_HEADERS]

  const trustedProxies = rawProxies
    ? rawProxies
        .split(',')
        .map(s => s.trim())
        .filter(Boolean)
    : []

  return {
    ipAddressHeaders,
    ipv6Subnet: 64,
    trustedProxies,
  }
}

export function getTrustedClientIp(headers: Headers): { rateLimitIp: string; rawIp: string } {
  const config = getTrustedProxyConfig()
  const trustedCidrs = config.trustedProxies
    .map(parseTrustedCidr)
    .filter((c): c is ParsedCidr => c !== null)

  for (const headerName of config.ipAddressHeaders) {
    const value = headers.get(headerName)
    if (!value) continue

    const parsed =
      headerName === 'x-forwarded-for' || value.includes(',')
        ? extractRightmostUntrustedIp(value, trustedCidrs)
        : parseIp(value)

    if (parsed) {
      const rawIp = formatParsedIp(parsed)
      return {
        rateLimitIp: normalizeIpForRateLimit(rawIp),
        rawIp,
      }
    }
  }

  return {
    rateLimitIp: DEFAULT_FALLBACK_IP,
    rawIp: DEFAULT_FALLBACK_IP,
  }
}
