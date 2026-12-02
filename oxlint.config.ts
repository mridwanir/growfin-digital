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

const EMAIL_PACKAGE_RESTRICTED_PATHS = [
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

const EMAIL_PACKAGE_RESTRICTED_PATTERNS = [
  {
    group: ['@react-email/*'],
    message: '@react-email/* imports are isolated to src/emails/ and src/lib/email/.',
  },
]

const EMAIL_MODULE_RESTRICTED_PATHS = [
  {
    name: '@/lib/email/render',
    message:
      'Email rendering is isolated to Node-only email modules, invoice delivery, and Route Handlers.',
  },
  {
    name: '@/lib/email/auth',
    message:
      'Auth email delivery is isolated to src/lib/auth/server.ts, Node-only email modules, and Route Handlers.',
  },
  {
    name: '@/lib/email/resend',
    message:
      'Resend delivery wrapper is isolated to Node-only email modules, invoice delivery, and Route Handlers.',
  },
]

const EMAIL_MODULE_RESTRICTED_PATTERNS = [
  {
    group: ['@/emails/*'],
    message:
      'React Email templates in src/emails/ are isolated to Node-only email modules, invoice delivery, and Route Handlers.',
  },
]

const EMAIL_RESTRICTED_PATHS = [...EMAIL_PACKAGE_RESTRICTED_PATHS, ...EMAIL_MODULE_RESTRICTED_PATHS]

const EMAIL_RESTRICTED_PATTERNS = [
  ...EMAIL_PACKAGE_RESTRICTED_PATTERNS,
  ...EMAIL_MODULE_RESTRICTED_PATTERNS,
]

const SAFE_ACTION_RESTRICTED_PATHS = [
  {
    name: 'next-safe-action',
    importNames: ['createSafeActionClient'],
    message:
      'Import shared action clients from @/lib/safe-action instead of calling createSafeActionClient directly.',
  },
]

const UI_RESTRICTED_PATHS = [
  {
    name: '@/db',
    message: 'UI components in src/components/ui/ must not import database modules.',
  },
  {
    name: 'next',
    message:
      'UI components in src/components/ui/ must stay framework-agnostic and must not import Next.js modules.',
  },
]

const UI_RESTRICTED_PATTERNS = [
  {
    group: ['@/features/*'],
    message: 'UI components in src/components/ui/ must not import feature modules.',
  },
  {
    group: ['@/db/*'],
    message: 'UI components in src/components/ui/ must not import database modules.',
  },
  {
    group: ['@/i18n/*'],
    message: 'UI components in src/components/ui/ must not import i18n runtime modules.',
  },
  {
    group: ['next/*'],
    message:
      'UI components in src/components/ui/ must stay framework-agnostic and must not import Next.js modules.',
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

    ignorePatterns: ['migrations/**/*', '**/*.d.json.ts'],
  },
  {
    overrides: [
      {
        files: ['**/src/**/*.{ts,tsx}'],
        excludeFiles: [
          '**/src/db/**/*.{ts,tsx}',
          '**/src/lib/auth/**/*.{ts,tsx}',
          '**/src/features/auth/**/*.{ts,tsx}',
          '**/src/lib/email/**/*.{ts,tsx}',
          '**/src/emails/**/*.{ts,tsx}',
          '**/src/features/billing/invoice.ts',
          '**/src/app/api/**/*.{ts,tsx}',
          '**/src/lib/safe-action.ts',
          '**/src/features/*/index.ts',
          '**/src/components/ui/**/*.{ts,tsx}',
          '**/src/**/*.spec.{ts,tsx}',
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
        excludeFiles: ['**/src/lib/auth/server.ts', '**/src/**/*.spec.{ts,tsx}'],
        files: [
          '**/src/db/**/*.{ts,tsx}',
          '**/src/lib/auth/**/*.{ts,tsx}',
          '**/src/features/auth/**/*.{ts,tsx}',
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
        files: ['**/src/lib/auth/server.ts'],
        rules: {
          'eslint/no-restricted-imports': [
            'error',
            {
              paths: [...EMAIL_PACKAGE_RESTRICTED_PATHS, ...SAFE_ACTION_RESTRICTED_PATHS],
              patterns: EMAIL_PACKAGE_RESTRICTED_PATTERNS,
            },
          ],
        },
      },
      {
        excludeFiles: ['**/src/**/*.spec.{ts,tsx}'],
        files: ['**/src/features/billing/invoice.ts', '**/src/app/api/**/*.{ts,tsx}'],
        rules: {
          'eslint/no-restricted-imports': [
            'error',
            {
              patterns: EMAIL_PACKAGE_RESTRICTED_PATTERNS,
              paths: [
                ...ORGANIZATION_RESTRICTED_PATHS,
                ...EMAIL_PACKAGE_RESTRICTED_PATHS,
                ...SAFE_ACTION_RESTRICTED_PATHS,
              ],
            },
          ],
        },
      },
      {
        files: ['**/src/features/*/index.ts'],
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
          '**/src/lib/email/**/*.{ts,tsx}',
          '**/src/emails/**/*.{ts,tsx}',
          '**/src/**/*.spec.{ts,tsx}',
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
        files: ['**/src/lib/safe-action.ts'],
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
        files: ['**/src/components/ui/**/*.{ts,tsx}'],
        rules: {
          'eslint/no-restricted-imports': [
            'error',
            {
              patterns: [...EMAIL_RESTRICTED_PATTERNS, ...UI_RESTRICTED_PATTERNS],
              paths: [
                ...ORGANIZATION_RESTRICTED_PATHS,
                ...EMAIL_RESTRICTED_PATHS,
                ...SAFE_ACTION_RESTRICTED_PATHS,
                ...UI_RESTRICTED_PATHS,
              ],
            },
          ],
        },
      },
      {
        files: ['**/src/app/**/*.{ts,tsx}'],
        plugins: ['react'],
        rules: {
          'react/only-export-components': [
            'error',
            {
              allowConstantExport: true,
              allowExportNames: [
                'dynamic',
                'dynamicParams',
                'revalidate',
                'fetchCache',
                'runtime',
                'preferredRegion',
                'maxDuration',
                'generateStaticParams',
                'metadata',
                'generateMetadata',
                'viewport',
                'generateViewport',
                'generateImageMetadata',
                'generateSitemaps',
                'instant',
                'prefetch',
              ],
            },
          ],
        },
      },
      {
        files: ['**/src/components/ui/**/*.{ts,tsx}', '**/src/components/shared/**/*.{ts,tsx}'],
        plugins: ['react'],
        rules: {
          'react/only-export-components': [
            'error',
            {
              allowConstantExport: true,
              allowExportNames: [
                'badgeVariants',
                'buttonVariants',
                'tabsListVariants',
                'toggleVariants',
                'useSidebar',
                'useComboboxAnchor',
                'toast',
                'createToastManager',
                'useToastManager',
              ],
            },
          ],
        },
      },
      {
        files: ['**/src/emails/**/*.{ts,tsx}'],
        plugins: ['react'],
        rules: {
          'react/only-export-components': ['error', { allowExportNames: ['PreviewProps'] }],
        },
      },
      {
        files: ['**/tests/**/*.{ts,tsx}'],
        rules: {
          'eslint/no-restricted-imports': 'off',
        },
      },
    ],
  },
)
