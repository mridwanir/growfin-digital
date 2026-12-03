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

const TRACK2_GLOBAL_RESTRICTED_PATHS = [
  {
    name: '@/lib/i18n/zod-error-map',
    message:
      'zod-error-map is deleted; use localized Zod v4 schema factories (build<Name>Schema(t)).',
  },
  {
    name: '@/features/storefront/utils/whatsapp',
    message:
      'Legacy storefront whatsapp.ts is deleted; use @/features/storefront/utils/whatsapp-client and @/features/storefront/utils/phone.',
  },
  {
    name: 'zod',
    importNames: ['locales'],
    message:
      'Do not import the zod locales barrel under Turbopack; use zod/v4/locales/<locale>.js subpaths only in external Route Handlers if needed.',
  },
]

const TRACK2_SET_REQUEST_LOCALE_PATHS = [
  {
    name: 'next-intl/server',
    importNames: ['setRequestLocale'],
    message:
      'Do not call deprecated setRequestLocale; use next/root-params in [locale] routes or getPlatformRequestLocale in cookie-driven routes.',
  },
]

const TRACK2_GLOBAL_RESTRICTED_PATTERNS = [
  {
    group: ['zod/locales', 'zod/locales/*', 'zod/locales/**'],
    message:
      'Do not import zod/locales* under Turbopack; use zod/v4/locales/<locale>.js subpaths only in external Route Handlers if needed.',
  },
]

const TRACK2_CLIENT_MESSAGE_RUNTIME_PATHS = [
  {
    name: '@/lib/i18n/messages',
    allowTypeImports: true,
    message:
      'Client and shared modules must not import server-only @/lib/i18n/messages at runtime; pass pre-translated RSC props or use next-intl hooks. Type-only imports are allowed.',
  },
]

const TRACK2_CLIENT_SERVER_INTL_PATHS = [
  {
    name: 'next-intl/server',
    allowTypeImports: true,
    message: 'Client modules and barrels must not import next-intl/server.',
  },
]

const TRACK2_CLIENT_I18N_PATHS = [
  ...TRACK2_CLIENT_MESSAGE_RUNTIME_PATHS,
  ...TRACK2_CLIENT_SERVER_INTL_PATHS,
]

const TRACK2_CLIENT_I18N_PATTERNS = [
  {
    group: ['@/lib/i18n/messages/*.json', '@/lib/i18n/messages/**/*.json'],
    message: 'Client modules and barrels must not import raw translation JSON catalogs directly.',
  },
]

const TRACK2_BARREL_RESTRICTED_PATHS = [
  {
    name: './i18n.server',
    message: 'Client barrels must not re-export server-only i18n modules.',
  },
  {
    name: './utils/seo',
    message: 'Client barrels must not re-export server-only SEO utilities.',
  },
  {
    name: './seo',
    message: 'Client barrels must not re-export server-only SEO utilities.',
  },
]

const TRACK2_BARREL_RESTRICTED_PATTERNS = [
  {
    group: ['@/features/*/i18n.server'],
    message: 'Client barrels must not re-export server-only i18n modules.',
  },
  {
    group: ['@/features/storefront/utils/seo'],
    message: 'Client barrels must not re-export server-only SEO utilities.',
  },
]

const TRACK2_CLIENT_NON_AUTH_FILES = [
  '**/src/features/*/schemas.ts',
  '**/src/features/*/hooks/**/*.{ts,tsx}',
  '**/src/features/*/utils/**/*.{ts,tsx}',
  '**/src/features/{billing,catalog,editor,storefront}/components/**/*.{ts,tsx}',
  '**/src/features/marketing/components/{navbar,faq-accordion}.tsx',
  '**/src/features/catalog/{categories,products}/**/*.{ts,tsx}',
  '**/src/features/storefront/{cart,catalog,intent,preview}/**/*.{ts,tsx}',
  '**/src/features/storefront/blocks/header-nav-triggers.tsx',
  '**/src/features/dashboard/components/{sidebar,settings}/**/*.{ts,tsx}',
  '**/src/features/dashboard/components/{catalog-retry-banner,tenant-badges}.tsx',
  '**/src/features/dashboard/components/overview/{export-csv-button,overview-csv,kpi-cards,overview-kpi-cards,overview-range-select,formatters}.{ts,tsx}',
  '**/src/components/shared/**/*.{ts,tsx}',
]

const TRACK2_CLIENT_AUTH_FILES = [
  '**/src/features/auth/schemas.ts',
  '**/src/features/auth/components/**/*.{ts,tsx}',
  '**/src/features/auth/hooks/**/*.{ts,tsx}',
  '**/src/features/auth/utils/**/*.{ts,tsx}',
]

const TRACK2_COOKIE_LOCALE_FILES = [
  '**/src/app/(auth)/layout.tsx',
  '**/src/app/(dashboard)/layout.tsx',
  '**/src/lib/i18n/server.ts',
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
          '**/src/features/*/utils/index.ts',
          '**/src/components/ui/**/*.{ts,tsx}',
          '**/src/features/marketing/components/**/*.{ts,tsx}',
          ...TRACK2_CLIENT_NON_AUTH_FILES,
          ...TRACK2_COOKIE_LOCALE_FILES,
          '**/src/**/*.spec.{ts,tsx}',
        ],
        rules: {
          'eslint/no-restricted-imports': [
            'error',
            {
              patterns: [...EMAIL_RESTRICTED_PATTERNS, ...TRACK2_GLOBAL_RESTRICTED_PATTERNS],
              paths: [
                ...ORGANIZATION_RESTRICTED_PATHS,
                ...EMAIL_RESTRICTED_PATHS,
                ...SAFE_ACTION_RESTRICTED_PATHS,
                ...TRACK2_GLOBAL_RESTRICTED_PATHS,
                ...TRACK2_SET_REQUEST_LOCALE_PATHS,
              ],
            },
          ],
        },
      },
      {
        files: TRACK2_COOKIE_LOCALE_FILES,
        rules: {
          'eslint/no-restricted-imports': [
            'error',
            {
              patterns: [...EMAIL_RESTRICTED_PATTERNS, ...TRACK2_GLOBAL_RESTRICTED_PATTERNS],
              paths: [
                ...ORGANIZATION_RESTRICTED_PATHS,
                ...EMAIL_RESTRICTED_PATHS,
                ...SAFE_ACTION_RESTRICTED_PATHS,
                ...TRACK2_GLOBAL_RESTRICTED_PATHS,
              ],
            },
          ],
        },
      },
      {
        excludeFiles: [
          '**/src/lib/auth/server.ts',
          '**/src/features/auth/index.ts',
          ...TRACK2_CLIENT_AUTH_FILES,
          '**/src/**/*.spec.{ts,tsx}',
        ],
        files: [
          '**/src/db/**/*.{ts,tsx}',
          '**/src/lib/auth/**/*.{ts,tsx}',
          '**/src/features/auth/**/*.{ts,tsx}',
        ],
        rules: {
          'eslint/no-restricted-imports': [
            'error',
            {
              patterns: [...EMAIL_RESTRICTED_PATTERNS, ...TRACK2_GLOBAL_RESTRICTED_PATTERNS],
              paths: [
                ...EMAIL_RESTRICTED_PATHS,
                ...SAFE_ACTION_RESTRICTED_PATHS,
                ...TRACK2_GLOBAL_RESTRICTED_PATHS,
                ...TRACK2_SET_REQUEST_LOCALE_PATHS,
              ],
            },
          ],
        },
      },
      {
        excludeFiles: ['**/src/**/*.spec.{ts,tsx}'],
        files: TRACK2_CLIENT_AUTH_FILES,
        rules: {
          'eslint/no-restricted-imports': [
            'error',
            {
              paths: [
                ...EMAIL_RESTRICTED_PATHS,
                ...SAFE_ACTION_RESTRICTED_PATHS,
                ...TRACK2_GLOBAL_RESTRICTED_PATHS,
                ...TRACK2_SET_REQUEST_LOCALE_PATHS,
                ...TRACK2_CLIENT_I18N_PATHS,
              ],
              patterns: [
                ...EMAIL_RESTRICTED_PATTERNS,
                ...TRACK2_GLOBAL_RESTRICTED_PATTERNS,
                ...TRACK2_CLIENT_I18N_PATTERNS,
              ],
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
              paths: [
                ...EMAIL_PACKAGE_RESTRICTED_PATHS,
                ...SAFE_ACTION_RESTRICTED_PATHS,
                ...TRACK2_GLOBAL_RESTRICTED_PATHS,
                ...TRACK2_SET_REQUEST_LOCALE_PATHS,
              ],
              patterns: [
                ...EMAIL_PACKAGE_RESTRICTED_PATTERNS,
                ...TRACK2_GLOBAL_RESTRICTED_PATTERNS,
              ],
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
              paths: [
                ...ORGANIZATION_RESTRICTED_PATHS,
                ...EMAIL_PACKAGE_RESTRICTED_PATHS,
                ...SAFE_ACTION_RESTRICTED_PATHS,
                ...TRACK2_GLOBAL_RESTRICTED_PATHS,
                ...TRACK2_SET_REQUEST_LOCALE_PATHS,
              ],
              patterns: [
                ...EMAIL_PACKAGE_RESTRICTED_PATTERNS,
                ...TRACK2_GLOBAL_RESTRICTED_PATTERNS,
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
                ...TRACK2_GLOBAL_RESTRICTED_PATHS,
                ...TRACK2_SET_REQUEST_LOCALE_PATHS,
                ...TRACK2_CLIENT_I18N_PATHS,
                ...TRACK2_BARREL_RESTRICTED_PATHS,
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
                ...TRACK2_GLOBAL_RESTRICTED_PATTERNS,
                ...TRACK2_CLIENT_I18N_PATTERNS,
                ...TRACK2_BARREL_RESTRICTED_PATTERNS,
              ],
            },
          ],
        },
      },
      {
        files: ['**/src/features/*/utils/index.ts'],
        rules: {
          'eslint/no-restricted-imports': [
            'error',
            {
              paths: [
                ...ORGANIZATION_RESTRICTED_PATHS,
                ...EMAIL_RESTRICTED_PATHS,
                ...SAFE_ACTION_RESTRICTED_PATHS,
                ...TRACK2_GLOBAL_RESTRICTED_PATHS,
                ...TRACK2_SET_REQUEST_LOCALE_PATHS,
                ...TRACK2_CLIENT_I18N_PATHS,
                ...TRACK2_BARREL_RESTRICTED_PATHS,
              ],
              patterns: [
                {
                  group: ['node:*'],
                  message: 'Client utility barrels must not import node built-ins.',
                },
                ...EMAIL_RESTRICTED_PATTERNS,
                ...TRACK2_GLOBAL_RESTRICTED_PATTERNS,
                ...TRACK2_CLIENT_I18N_PATTERNS,
                ...TRACK2_BARREL_RESTRICTED_PATTERNS,
              ],
            },
          ],
        },
      },
      {
        files: ['**/src/features/marketing/components/**/*.{ts,tsx}'],
        excludeFiles: [
          '**/src/features/marketing/components/{navbar,faq-accordion}.tsx',
          '**/src/**/*.spec.{ts,tsx}',
        ],
        rules: {
          'eslint/no-restricted-imports': [
            'error',
            {
              paths: [
                ...ORGANIZATION_RESTRICTED_PATHS,
                ...EMAIL_RESTRICTED_PATHS,
                ...SAFE_ACTION_RESTRICTED_PATHS,
                ...TRACK2_GLOBAL_RESTRICTED_PATHS,
                ...TRACK2_SET_REQUEST_LOCALE_PATHS,
                ...TRACK2_CLIENT_MESSAGE_RUNTIME_PATHS,
              ],
              patterns: [
                ...EMAIL_RESTRICTED_PATTERNS,
                ...TRACK2_GLOBAL_RESTRICTED_PATTERNS,
                ...TRACK2_CLIENT_I18N_PATTERNS,
              ],
            },
          ],
        },
      },
      {
        files: TRACK2_CLIENT_NON_AUTH_FILES,
        excludeFiles: [
          '**/src/features/auth/**/*',
          '**/src/features/*/utils/index.ts',
          '**/src/features/storefront/utils/seo.ts',
          '**/src/**/*.spec.{ts,tsx}',
        ],
        rules: {
          'eslint/no-restricted-imports': [
            'error',
            {
              paths: [
                ...ORGANIZATION_RESTRICTED_PATHS,
                ...EMAIL_RESTRICTED_PATHS,
                ...SAFE_ACTION_RESTRICTED_PATHS,
                ...TRACK2_GLOBAL_RESTRICTED_PATHS,
                ...TRACK2_SET_REQUEST_LOCALE_PATHS,
                ...TRACK2_CLIENT_I18N_PATHS,
              ],
              patterns: [
                ...EMAIL_RESTRICTED_PATTERNS,
                ...TRACK2_GLOBAL_RESTRICTED_PATTERNS,
                ...TRACK2_CLIENT_I18N_PATTERNS,
              ],
            },
          ],
        },
      },
      {
        files: [
          '**/src/lib/email/**/*.{ts,tsx}',
          '**/src/emails/**/*.{ts,tsx}',
          '**/src/**/*.spec.ts',
        ],
        rules: {
          'eslint/no-restricted-imports': [
            'error',
            {
              patterns: [...TRACK2_GLOBAL_RESTRICTED_PATTERNS],
              paths: [
                ...ORGANIZATION_RESTRICTED_PATHS,
                ...SAFE_ACTION_RESTRICTED_PATHS,
                ...TRACK2_GLOBAL_RESTRICTED_PATHS,
                ...TRACK2_SET_REQUEST_LOCALE_PATHS,
              ],
            },
          ],
        },
      },
      {
        files: ['**/src/**/*.spec.tsx'],
        rules: {
          'eslint/no-restricted-imports': [
            'error',
            {
              patterns: [...TRACK2_GLOBAL_RESTRICTED_PATTERNS],
              paths: [
                ...ORGANIZATION_RESTRICTED_PATHS,
                ...SAFE_ACTION_RESTRICTED_PATHS,
                ...TRACK2_GLOBAL_RESTRICTED_PATHS,
                ...TRACK2_SET_REQUEST_LOCALE_PATHS,
                ...TRACK2_CLIENT_MESSAGE_RUNTIME_PATHS,
              ],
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
              patterns: [...EMAIL_RESTRICTED_PATTERNS, ...TRACK2_GLOBAL_RESTRICTED_PATTERNS],
              paths: [
                ...ORGANIZATION_RESTRICTED_PATHS,
                ...EMAIL_RESTRICTED_PATHS,
                ...TRACK2_GLOBAL_RESTRICTED_PATHS,
                ...TRACK2_SET_REQUEST_LOCALE_PATHS,
              ],
            },
          ],
        },
      },
      {
        excludeFiles: ['**/src/**/*.spec.{ts,tsx}'],
        files: ['**/src/components/ui/**/*.{ts,tsx}'],
        rules: {
          'eslint/no-restricted-imports': [
            'error',
            {
              paths: [
                ...ORGANIZATION_RESTRICTED_PATHS,
                ...EMAIL_RESTRICTED_PATHS,
                ...SAFE_ACTION_RESTRICTED_PATHS,
                ...UI_RESTRICTED_PATHS,
                ...TRACK2_GLOBAL_RESTRICTED_PATHS,
                ...TRACK2_SET_REQUEST_LOCALE_PATHS,
                ...TRACK2_CLIENT_I18N_PATHS,
              ],
              patterns: [
                ...EMAIL_RESTRICTED_PATTERNS,
                ...UI_RESTRICTED_PATTERNS,
                ...TRACK2_GLOBAL_RESTRICTED_PATTERNS,
                ...TRACK2_CLIENT_I18N_PATTERNS,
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
