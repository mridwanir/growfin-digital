import type { NextConfig } from 'next'

import createNextIntlPlugin from 'next-intl/plugin'
import path from 'node:path'

import '@/lib/env'

const cloudinaryCloudName = process.env.CLOUDINARY_CLOUD_NAME?.trim()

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
        hostname: 'images.unsplash.com',
        protocol: 'https',
      },
      // Only our own Cloudinary cloud, so the optimizer cannot be used for anyone else's images.
      ...(cloudinaryCloudName
        ? [
            {
              hostname: 'res.cloudinary.com',
              pathname: `/${cloudinaryCloudName}/image/upload/**`,
              protocol: 'https' as const,
            },
          ]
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
