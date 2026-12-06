import nextEnv from '@next/env'
import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { playwright } from '@vitest/browser-playwright'
import { fileURLToPath } from 'node:url'
import { defaultExclude, defineConfig } from 'vitest/config'

const { loadEnvConfig } = nextEnv

export default defineConfig({
  plugins: [tailwindcss(), react()],
  oxc: {
    jsx: {
      importSource: 'react',
      runtime: 'automatic',
    },
  },
  resolve: {
    dedupe: ['react', 'react-dom'],
    tsconfigPaths: true,
  },
  test: {
    env: loadEnvConfig(process.cwd()).parsedEnv,
    fsModuleCache: true,
    reporters: ['default', process.env.CI ? 'github-actions' : {}],
    coverage: {
      exclude: ['src/**/*.stories.{js,jsx,ts,tsx}'],
      include: ['src/**/*.{ts,tsx}'],
    },
    projects: [
      {
        test: {
          name: 'unit',
          environment: 'node',
          exclude: [...defaultExclude, 'src/**/*.spec.tsx'],
          include: ['src/**/*.spec.ts'],
        },
      },
      {
        define: {
          'process.env': {},
        },
        optimizeDeps: {
          include: ['@tanstack/react-form', 'nuqs', 'nuqs/server', 'nuqs/adapters/testing'],
        },
        resolve: {
          alias: {
            'next/image': fileURLToPath(
              new URL('./src/features/storefront/__fixtures__/mock-image.tsx', import.meta.url),
            ),
          },
        },
        test: {
          name: 'components',
          include: ['src/**/*.spec.tsx'],
          browser: {
            enabled: true,
            headless: true,
            instances: [{ browser: 'chromium' }],
            provider: playwright(),
          },
        },
      },
      {
        test: {
          name: 'integration',
          environment: 'node',
          fileParallelism: false,
          globalSetup: ['./tests/integration/global-setup.ts'],
          hookTimeout: 15000,
          include: ['tests/integration/**/*.spec.ts', 'tests/fixtures/**/*.spec.ts'],
          setupFiles: ['./tests/integration/setup.ts'],
        },
      },
    ],
    server: {
      deps: {
        inline: ['next-intl', 'nuqs'],
      },
    },
  },
})
