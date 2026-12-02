import ashtrathLint from '@ashtrath/oxc-config/lint'

const ORGANIZATION_RESTRICTED_PATHS = [
  {
    name: '@/db/schema',
    importNames: ['organization', 'Organization', 'NewOrganization'],
    message:
      'Features and routes outside auth/db boundary must use Tenant from @/db/schema or @/features/auth.',
  },
  {
    name: '@/db/schema/auth',
    importNames: ['organization', 'Organization', 'NewOrganization'],
    message:
      'Features and routes outside auth/db boundary must use Tenant from @/db/schema or @/features/auth.',
  },
  {
    name: '@/db',
    importNames: ['organization', 'Organization', 'NewOrganization'],
    message:
      'Features and routes outside auth/db boundary must use Tenant from @/db/schema or @/features/auth.',
  },
  {
    name: '@/db/schema/tenants',
    message:
      'The legacy tenants schema shim is retired. Use Tenant exports from @/db/schema or @/features/auth.',
  },
]

const EMAIL_RESTRICTED_PATHS = [
  {
    name: 'resend',
    message: 'Transactional email delivery is isolated to Node-only modules under src/lib/email/.',
  },
  {
    name: 'react-email',
    message: 'react-email templates and rendering are isolated to src/emails/ and src/lib/email/.',
  },
  {
    name: 'react-dom/server',
    message:
      'react-dom/server is isolated from react-server modules; render emails inside src/lib/email/.',
  },
]

const EMAIL_RESTRICTED_PATTERNS = [
  {
    group: ['@react-email/*'],
    message: '@react-email/* imports are isolated to src/emails/ and src/lib/email/.',
  },
]

const SAFE_ACTION_RESTRICTED_PATHS = [
  {
    name: 'next-safe-action',
    importNames: ['createSafeActionClient'],
    message:
      'Import shared action clients from @/lib/safe-action instead of calling createSafeActionClient directly.',
  },
]

export default ashtrathLint(
  {
    type: 'app',
    nextjs: true,
    react: true,
    typescript: true,
    antislop: {
      slop: false,
      sonarjs: true,
    },
    tailwindcss: {
      entryPoint: 'src/styles/globals.css',
    },

    ignorePatterns: [
      'migrations/**/*',
      'src/db/migrations/**/*',
      'src/components/demo/**/*',
      'src/lib/themes.ts',
      'src/lib/template-resolver.ts',
      'src/lib/catalog.ts',
      '**/*.d.json.ts',
    ],
  },
  {
    overrides: [
      {
        files: ['src/**/*.{ts,tsx}'],
        excludeFiles: [
          'src/db/**/*.{ts,tsx}',
          'src/lib/auth/**/*.{ts,tsx}',
          'src/features/auth/**/*.{ts,tsx}',
          'src/lib/email/**/*.{ts,tsx}',
          'src/emails/**/*.{ts,tsx}',
          'src/lib/safe-action.ts',
          'src/features/*/index.ts',
          'src/**/*.spec.{ts,tsx}',
        ],
        rules: {
          'eslint/no-restricted-imports': [
            'error',
            {
              patterns: EMAIL_RESTRICTED_PATTERNS,
              paths: [
                ...ORGANIZATION_RESTRICTED_PATHS,
                ...EMAIL_RESTRICTED_PATHS,
                ...SAFE_ACTION_RESTRICTED_PATHS,
              ],
            },
          ],
        },
      },
      {
        excludeFiles: ['src/**/*.spec.{ts,tsx}'],
        files: [
          'src/db/**/*.{ts,tsx}',
          'src/lib/auth/**/*.{ts,tsx}',
          'src/features/auth/**/*.{ts,tsx}',
        ],
        rules: {
          'eslint/no-restricted-imports': [
            'error',
            {
              paths: [...EMAIL_RESTRICTED_PATHS, ...SAFE_ACTION_RESTRICTED_PATHS],
              patterns: EMAIL_RESTRICTED_PATTERNS,
            },
          ],
        },
      },
      {
        files: ['src/features/*/index.ts'],
        rules: {
          'eslint/no-restricted-imports': [
            'error',
            {
              paths: [
                ...ORGANIZATION_RESTRICTED_PATHS,
                ...EMAIL_RESTRICTED_PATHS,
                ...SAFE_ACTION_RESTRICTED_PATHS,
              ],
              patterns: [
                {
                  group: ['node:*'],
                  message: 'Client barrels must not import node built-ins.',
                },
                {
                  group: ['@/features/*'],
                  message: 'Client barrels must not re-export from external features.',
                },
                ...EMAIL_RESTRICTED_PATTERNS,
              ],
            },
          ],
        },
      },
      {
        files: [
          'src/lib/email/**/*.{ts,tsx}',
          'src/emails/**/*.{ts,tsx}',
          'src/**/*.spec.{ts,tsx}',
        ],
        rules: {
          'eslint/no-restricted-imports': [
            'error',
            {
              paths: [...ORGANIZATION_RESTRICTED_PATHS, ...SAFE_ACTION_RESTRICTED_PATHS],
            },
          ],
        },
      },
      {
        files: ['src/lib/safe-action.ts'],
        rules: {
          'eslint/no-restricted-imports': [
            'error',
            {
              paths: [...ORGANIZATION_RESTRICTED_PATHS, ...EMAIL_RESTRICTED_PATHS],
              patterns: EMAIL_RESTRICTED_PATTERNS,
            },
          ],
        },
      },
      {
        files: ['src/emails/**/*.{ts,tsx}'],
        rules: {
          'react/only-export-components': ['error', { allowExportNames: ['PreviewProps'] }],
        },
      },
      {
        files: ['tests/**/*.{ts,tsx}'],
        rules: {
          'eslint/no-restricted-imports': 'off',
        },
      },
    ],
  },
)
