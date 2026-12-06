import type { NextConfig } from 'next'

import createNextIntlPlugin from 'next-intl/plugin'
import path from 'node:path'

import '@/lib/env'

const nextConfig: NextConfig = {
  agentRules: false,
  poweredByHeader: false,
  devIndicators: {
    position: 'bottom-right',
  },

  cacheComponents: true,
  partialPrefetching: true,
  reactCompiler: true,
  reactStrictMode: true,
  serverExternalPackages: ['react-email', '@react-email/render'],

  experimental: {
    globalNotFound: true,
  },

  images: {
    qualities: [90, 100],
    remotePatterns: [
      {
        hostname: '**.neon.tech',
        protocol: 'https',
      },
      {
        hostname: '**.amazonaws.com',
        protocol: 'https',
      },
      {
        hostname: 'images.unsplash.com',
        protocol: 'https',
      },
      {
        hostname: 'res.cloudinary.com',
        protocol: 'https',
      },
      ...(process.env.AWS_ENDPOINT_URL_S3
        ? [
            (() => {
              try {
                const url = new URL(process.env.AWS_ENDPOINT_URL_S3)
                return {
                  hostname: url.hostname,
                  protocol: url.protocol.replace(':', '') as 'http' | 'https',
                }
              } catch {
                return null
              }
            })(),
          ].filter((p): p is { hostname: string; protocol: 'http' | 'https' } => p !== null)
        : []),
    ],
  },

  turbopack: {
    root: process.cwd().includes('worktrees') ? path.resolve(process.cwd(), '../..') : undefined,
    rules: {
      '*.css': {
        as: '*.css',
        loaders: ['@tailwindcss/turbopack'],
      },
    },
  },
}

const withNextIntl = createNextIntlPlugin('./src/i18n/request.ts')

export default withNextIntl(nextConfig)
