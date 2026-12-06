/* oxlint-disable perfectionist/sort-objects -- Boundary policy objects and import/resolver order keys semantically */
import ashtrathLint from '@ashtrath/oxc-config/lint'

export default ashtrathLint(
  {
    type: 'app',
    nextjs: true,
    react: true,
    typescript: {
      typeAware: true,
    },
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
    jsPlugins: [
      'eslint-plugin-boundaries',
      { name: 'boundaries-ast', specifier: './scripts/oxlint-plugin-boundaries.mjs' },
    ],
    overrides: [
      {
        excludeFiles: ['**/src/**/*.spec.{ts,tsx}'],
        files: ['**/src/**/*.{ts,tsx}'],
        rules: {
          'boundaries-ast/no-client-server-imports': 'error',
        },
      },
      {
        files: [
          '**/src/features/*/index.ts',
          '**/src/features/*/utils/index.ts',
          '**/src/features/*/components/index.ts',
        ],
        rules: {
          'boundaries-ast/no-client-barrel-server-reexports': 'error',
        },
      },
      {
        files: ['**/src/**/*.spec.tsx'],
        rules: {
          'boundaries-ast/no-browser-server-only-mock': 'error',
        },
      },
      {
        files: ['**/src/**/*.spec.{ts,tsx}', '**/tests/**/*.spec.{ts,tsx}'],
        rules: {
          'boundaries-ast/no-wall-clock-debounce-wait': 'error',
        },
      },
      {
        excludeFiles: ['**/src/**/*.spec.{ts,tsx}', '**/src/features/storefront/cart/store.ts'],
        files: ['**/src/features/**/*.{ts,tsx}', '**/src/app/api/**/*.{ts,tsx}'],
        rules: {
          'boundaries-ast/no-feature-module-level-map-state': 'error',
        },
      },
      {
        files: ['**/src/**/*.{ts,tsx}'],
        rules: {
          'boundaries-ast/no-deprecated-zod-flatten': 'error',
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
    ],
    rules: {
      'boundaries/dependencies': [
        'error',
        {
          default: 'allow',
          checkAllOrigins: true,
          checkInternals: true,
          policies: [
            // 1. Cross-feature deep import isolation
            {
              from: { element: { type: 'feature' } },
              disallow: { to: { element: { type: 'feature' } } },
              message:
                'Features must not deep-import another feature; use its public entry points (index.ts, server.ts, i18n.server.ts, search-params.ts).',
            },
            {
              from: { element: { type: 'feature' } },
              allow: {
                to: [
                  {
                    element: {
                      type: 'feature',
                      captured: { feature: '{{ from.element.captured.feature }}' },
                    },
                  },
                  {
                    element: {
                      type: 'feature',
                      fileInternalPath: [
                        'index.ts',
                        'server.ts',
                        'i18n.server.ts',
                        'search-params.ts',
                      ],
                    },
                  },
                ],
              },
            },
            {
              from: {
                element: { type: 'feature' },
                file: { categories: { anyOf: ['test', 'test-fixture'] } },
              },
              allow: { to: { element: { type: 'feature' } } },
            },

            // 1b. Production code must not import test files or __fixtures__
            {
              disallow: {
                to: { file: { categories: { anyOf: ['test', 'test-fixture'] } } },
              },
              message: 'Production modules must not import test files or __fixtures__.',
            },
            {
              from: { file: { categories: { anyOf: ['test', 'test-fixture'] } } },
              allow: {
                to: { file: { categories: { anyOf: ['test', 'test-fixture'] } } },
              },
            },

            // 2. UI primitive isolation (src/components/ui/**, non-test)
            {
              from: { element: { type: 'ui' } },
              disallow: {
                to: [
                  { element: { type: 'feature' } },
                  { element: { type: 'db' } },
                  { element: { type: 'i18n-runtime' } },
                  { module: { origin: 'external', source: 'next' } },
                ],
              },
              message:
                'UI components in src/components/ui/ must stay framework-agnostic and must not import features, database, i18n runtime, or Next.js modules.',
            },
            {
              from: { element: { type: 'ui' }, file: { categories: { anyOf: ['test'] } } },
              allow: {
                to: [
                  { element: { type: 'feature' } },
                  { element: { type: 'db' } },
                  { element: { type: 'i18n-runtime' } },
                  { module: { origin: 'external', source: 'next' } },
                ],
              },
            },

            // 3. Client barrel restrictions
            {
              from: { file: { categories: { anyOf: ['client-barrel'] } } },
              disallow: {
                to: {
                  element: {
                    type: 'feature',
                    captured: { feature: '!{{ from.element.captured.feature }}' },
                  },
                },
              },
              message: 'Client barrels must not re-export from external features.',
            },
            {
              from: { file: { categories: { anyOf: ['client-barrel'] } } },
              disallow: [
                {
                  to: { element: { type: 'db' } },
                  dependency: { kind: ['value', 'typeof'] },
                },
                {
                  to: {
                    file: {
                      categories: {
                        anyOf: [
                          'feature-server',
                          'storefront-seo',
                          'auth-server',
                          'safe-action',
                          'i18n-messages',
                        ],
                      },
                    },
                  },
                  dependency: { kind: ['value', 'typeof'] },
                },
                {
                  to: { file: { categories: { anyOf: ['i18n-json'] } } },
                },
                {
                  to: {
                    module: { origin: 'external', source: 'next-intl', internalPath: 'server' },
                  },
                  dependency: { kind: ['value', 'typeof'] },
                },
                {
                  to: { module: { origin: 'external', source: ['drizzle-orm', 'server-only'] } },
                  dependency: { kind: ['value', 'typeof'] },
                },
                {
                  to: { module: { origin: 'core' } },
                  dependency: { kind: ['value', 'typeof'] },
                },
              ],
              message:
                'Client barrels must not import or re-export server-only modules, raw translation JSON, or Node builtins.',
            },

            // 4. Client / shared / browser-test i18n runtime isolation
            {
              from: {
                file: {
                  categories: {
                    anyOf: ['shared-pure'],
                    noneOf: ['test', 'client-barrel', 'storefront-seo', 'auth-server'],
                  },
                },
              },
              disallow: [
                {
                  to: { file: { categories: { anyOf: ['i18n-messages'] } } },
                  dependency: { kind: ['value', 'typeof'] },
                },
                {
                  to: { file: { categories: { anyOf: ['i18n-json'] } } },
                },
                {
                  to: {
                    module: { origin: 'external', source: 'next-intl', internalPath: 'server' },
                  },
                  dependency: { kind: ['value', 'typeof'] },
                },
              ],
              message:
                'Client and shared modules must not import server-only @/lib/i18n/messages, raw translation JSON catalogs, or next-intl/server at runtime.',
            },
            {
              from: { element: { type: 'feature', captured: { feature: 'auth' } } },
              disallow: [
                {
                  to: { file: { categories: { anyOf: ['i18n-messages'] } } },
                  dependency: { kind: ['value', 'typeof'] },
                },
                {
                  to: { file: { categories: { anyOf: ['i18n-json'] } } },
                },
                {
                  to: {
                    module: { origin: 'external', source: 'next-intl', internalPath: 'server' },
                  },
                  dependency: { kind: ['value', 'typeof'] },
                },
              ],
              message:
                'Client and shared auth modules must not import server-only @/lib/i18n/messages, raw translation JSON catalogs, or next-intl/server at runtime.',
            },
            {
              from: {
                element: { type: 'feature', captured: { feature: 'auth' } },
                file: { categories: { anyOf: ['auth-server', 'unit-test'] } },
              },
              allow: [
                { to: { file: { categories: { anyOf: ['i18n-messages', 'i18n-json'] } } } },
                {
                  to: {
                    module: { origin: 'external', source: 'next-intl', internalPath: 'server' },
                  },
                },
              ],
            },
            {
              from: { element: { type: 'ui' } },
              disallow: [
                {
                  to: { file: { categories: { anyOf: ['i18n-messages'] } } },
                  dependency: { kind: ['value', 'typeof'] },
                },
                {
                  to: { file: { categories: { anyOf: ['i18n-json'] } } },
                },
                {
                  to: {
                    module: { origin: 'external', source: 'next-intl', internalPath: 'server' },
                  },
                  dependency: { kind: ['value', 'typeof'] },
                },
              ],
              message:
                'UI components in src/components/ui/ must not import server-only @/lib/i18n/messages, raw translation JSON catalogs, or next-intl/server at runtime.',
            },
            {
              from: { element: { type: 'ui' }, file: { categories: { anyOf: ['test'] } } },
              allow: [
                { to: { file: { categories: { anyOf: ['i18n-messages', 'i18n-json'] } } } },
                {
                  to: {
                    module: { origin: 'external', source: 'next-intl', internalPath: 'server' },
                  },
                },
              ],
            },
            {
              from: {
                file: { categories: { anyOf: ['marketing-component'], noneOf: ['test'] } },
              },
              disallow: [
                {
                  to: { file: { categories: { anyOf: ['i18n-messages'] } } },
                  dependency: { kind: ['value', 'typeof'] },
                },
                {
                  to: { file: { categories: { anyOf: ['i18n-json'] } } },
                },
              ],
              message:
                'Marketing components must not import server-only @/lib/i18n/messages or raw translation JSON catalogs at runtime.',
            },
            {
              from: { file: { categories: { anyOf: ['browser-test'] } } },
              disallow: [
                {
                  to: { file: { categories: { anyOf: ['i18n-messages'] } } },
                  dependency: { kind: ['value', 'typeof'] },
                },
                {
                  to: { file: { categories: { anyOf: ['i18n-json'] } } },
                },
              ],
              message:
                'Browser component specs (*.spec.tsx) must not import server-only @/lib/i18n/messages or raw translation JSON catalogs at runtime.',
            },

            // 5. Email isolation
            {
              disallow: { to: { module: { origin: 'external', source: 'resend' } } },
              message:
                'Transactional email delivery is isolated to Node-only modules under src/lib/email/.',
            },
            {
              from: [
                { element: { type: 'email-lib' } },
                { file: { categories: { anyOf: ['unit-test'] } } },
              ],
              allow: { to: { module: { origin: 'external', source: 'resend' } } },
            },
            {
              disallow: {
                to: {
                  module: [
                    { origin: 'external', source: 'react-email' },
                    { origin: 'external', source: '@react-email/*' },
                    { origin: 'external', source: 'react-dom', internalPath: 'server' },
                  ],
                },
              },
              message:
                'react-email, @react-email/*, and react-dom/server are isolated to src/emails/ and src/lib/email/.',
            },
            {
              from: [
                { element: { types: ['emails', 'email-lib'] } },
                { file: { categories: { anyOf: ['unit-test'] } } },
              ],
              allow: {
                to: {
                  module: [
                    { origin: 'external', source: 'react-email' },
                    { origin: 'external', source: '@react-email/*' },
                    { origin: 'external', source: 'react-dom', internalPath: 'server' },
                  ],
                },
              },
            },
            {
              disallow: {
                to: [
                  { element: { type: 'emails' } },
                  { file: { categories: { anyOf: ['email-internal'] } } },
                ],
              },
              message:
                'Email rendering, delivery wrappers, and React Email templates are isolated to src/lib/email/, src/emails/, src/lib/auth/server.ts, invoice delivery, and Route Handlers.',
            },
            {
              from: [
                { element: { types: ['email-lib', 'emails', 'app-api'] } },
                {
                  element: { type: 'auth-lib' },
                  file: { categories: { anyOf: ['auth-server'] } },
                },
                { file: { categories: { anyOf: ['email-caller', 'unit-test'] } } },
              ],
              allow: {
                to: [
                  { element: { type: 'emails' } },
                  { file: { categories: { anyOf: ['email-internal'] } } },
                ],
              },
            },

            // 6. Better Auth organization isolation
            {
              disallow: {
                to: { file: { categories: { anyOf: ['org-schema'] } } },
                dependency: { specifiers: ['organization', 'Organization', 'NewOrganization'] },
              },
              message:
                'Features and routes outside auth/db boundary must use Tenant from @/db/schema or @/features/auth.',
            },
            {
              from: [
                { element: { types: ['db', 'auth-lib'] } },
                { file: { categories: { anyOf: ['auth-boundary', 'test'] } } },
              ],
              allow: {
                to: { file: { categories: { anyOf: ['org-schema'] } } },
                dependency: { specifiers: ['organization', 'Organization', 'NewOrganization'] },
              },
            },

            // 7. Safe action isolation
            {
              disallow: {
                to: { module: { origin: 'external', source: 'next-safe-action' } },
                dependency: { specifiers: ['createSafeActionClient'] },
              },
              message:
                'Import shared action clients from @/lib/safe-action instead of calling createSafeActionClient directly.',
            },
            {
              from: { file: { categories: { anyOf: ['safe-action'] } } },
              allow: {
                to: { module: { origin: 'external', source: 'next-safe-action' } },
                dependency: { specifiers: ['createSafeActionClient'] },
              },
            },

            // 8. Track 2 global bans
            {
              disallow: {
                to: { module: { origin: 'external', source: 'next-intl', internalPath: 'server' } },
                dependency: { specifiers: ['setRequestLocale'] },
              },
              message:
                'Do not call deprecated setRequestLocale; use next/root-params in [locale] routes or getPlatformRequestLocale in cookie-driven routes.',
            },
            {
              from: { file: { categories: { anyOf: ['cookie-locale-caller'] } } },
              allow: {
                to: { module: { origin: 'external', source: 'next-intl', internalPath: 'server' } },
                dependency: { specifiers: ['setRequestLocale'] },
              },
            },
            {
              disallow: { dependency: { source: '@/lib/i18n/zod-error-map' } },
              message:
                'zod-error-map is deleted; use localized Zod v4 schema factories (build<Name>Schema(t)).',
            },
            {
              disallow: { dependency: { source: '@/features/storefront/utils/whatsapp' } },
              message:
                'Legacy storefront whatsapp.ts is deleted; use @/features/storefront/utils/whatsapp-client and @/features/storefront/utils/phone.',
            },
            {
              disallow: { dependency: { source: '@/db/schema/tenants' } },
              message:
                'The legacy tenants schema shim is retired. Use Tenant exports from @/db/schema or @/features/auth.',
            },
            {
              disallow: {
                to: { module: { origin: 'external', source: 'zod' } },
                dependency: { specifiers: ['locales'] },
              },
              message:
                'Do not import the zod locales barrel under Turbopack; use zod/v4/locales/<locale>.js subpaths only in external Route Handlers if needed.',
            },
            {
              disallow: {
                to: {
                  module: {
                    origin: 'external',
                    source: 'zod',
                    internalPath: ['locales', 'locales/**'],
                  },
                },
              },
              message:
                'Do not import zod/locales* under Turbopack; use zod/v4/locales/<locale>.js subpaths only in external Route Handlers if needed.',
            },

            // 9. Track 3 global bans
            {
              disallow: {
                to: { module: { origin: 'external', source: 'undici' } },
              },
              message:
                'Do not import undici; use @/lib/http/client (native fetch) or first-party vendor resolution APIs (ADR-0017).',
            },
            {
              disallow: {
                to: { module: { origin: 'external', source: 'undici', internalPath: '**' } },
              },
              message:
                'Do not import undici subpaths; use @/lib/http/client (native fetch) or first-party vendor resolution APIs (ADR-0017).',
            },
            {
              disallow: { dependency: { source: '@/features/generator/maps-url-expand' } },
              message:
                'maps-url-expand is deleted; resolve Maps links through @/features/generator/server (resolveMapsUrls).',
            },
            {
              disallow: {
                dependency: {
                  specifiers: [
                    'expandMapsUrlSafely',
                    'isBlockedIpAddress',
                    'OPENAI_STOREFRONT_SEED_JSON_SCHEMA',
                  ],
                },
              },
              message:
                'Deleted Track 3 symbol: use resolveMapsUrls or STOREFRONT_SEED_JSON_SCHEMA (z.toJSONSchema) instead (ADR-0017).',
            },
          ],
        },
      ],
    },
    settings: {
      'boundaries/root-path': import.meta.dirname,
      'boundaries/include': ['src/**/*.{ts,tsx,json}'],
      'boundaries/ignore': ['src/**/*.d.ts', 'src/**/*.d.json.ts'],
      'boundaries/legacy-warnings': false,
      'import/resolver': {
        oxc: { tsconfig: { configFile: './tsconfig.json', references: 'auto' } },
        node: true,
      },
      'boundaries/elements': [
        { type: 'feature', pattern: 'src/features/*', capture: ['feature'], partialMatch: false },
        { type: 'app-api', pattern: 'src/app/api', partialMatch: false },
        { type: 'app-route', pattern: 'src/app', partialMatch: false },
        { type: 'ui', pattern: 'src/components/ui', partialMatch: false },
        { type: 'shared-component', pattern: 'src/components/{brand,shared}', partialMatch: false },
        { type: 'db', pattern: 'src/db', partialMatch: false },
        { type: 'emails', pattern: 'src/emails', partialMatch: false },
        { type: 'email-lib', pattern: 'src/lib/email', partialMatch: false },
        { type: 'auth-lib', pattern: 'src/lib/auth', partialMatch: false },
        { type: 'i18n-lib', pattern: 'src/lib/i18n', partialMatch: false },
        { type: 'lib', pattern: 'src/lib', partialMatch: false },
        { type: 'i18n-runtime', pattern: 'src/i18n', partialMatch: false },
        { type: 'hooks', pattern: 'src/hooks', partialMatch: false },
        { type: 'styles', pattern: 'src/styles', partialMatch: false },
      ],
      'boundaries/files': [
        { pattern: 'src/**/*.spec.{ts,tsx}', category: 'test' },
        { pattern: 'src/**/*.spec.ts', category: 'unit-test' },
        { pattern: 'src/**/*.spec.tsx', category: 'browser-test' },
        { pattern: 'src/**/__fixtures__/**/*.{ts,tsx}', category: 'test-fixture' },
        {
          pattern: [
            'src/features/*/index.ts',
            'src/features/*/utils/index.ts',
            'src/features/*/components/index.ts',
          ],
          category: 'client-barrel',
        },
        {
          pattern: ['src/db/index.ts', 'src/db/schema/index.ts', 'src/db/schema/auth.ts'],
          category: 'org-schema',
        },
        {
          pattern: ['src/lib/auth/server.ts', 'src/features/auth/{actions,server}.ts'],
          category: 'auth-server',
        },
        {
          pattern: ['src/features/auth/{actions,server,types}.ts'],
          category: 'auth-boundary',
        },
        { pattern: 'src/lib/safe-action.ts', category: 'safe-action' },
        { pattern: 'src/lib/i18n/messages.ts', category: 'i18n-messages' },
        { pattern: 'src/lib/i18n/messages/**/*.json', category: 'i18n-json' },
        { pattern: 'src/lib/i18n/server.ts', category: 'i18n-server' },
        {
          pattern: ['src/lib/email/render.ts', 'src/lib/email/auth.tsx', 'src/lib/email/resend.ts'],
          category: 'email-internal',
        },
        { pattern: 'src/features/billing/invoice.ts', category: 'email-caller' },
        { pattern: 'src/features/*/{server,i18n.server}.ts', category: 'feature-server' },
        { pattern: 'src/features/*/search-params.ts', category: 'feature-search-params' },
        { pattern: 'src/features/storefront/utils/seo.ts', category: 'storefront-seo' },
        {
          pattern: 'src/features/marketing/components/**/*.{ts,tsx}',
          category: 'marketing-component',
        },
        {
          pattern: [
            'src/app/\\(auth\\)/layout.tsx',
            'src/app/\\(dashboard\\)/layout.tsx',
            'src/lib/i18n/server.ts',
          ],
          category: 'cookie-locale-caller',
        },
        {
          pattern: [
            'src/features/**/{schemas,schema,labels,formatters,normalize,i18n,types,constants,filters,csv,kpis,serializers,search-params,plans,policy,utils,overview-csv}.ts',
            'src/features/*/utils/*.ts',
            'src/features/storefront/{blocks,sections,cart,catalog,engine,intent,preview,theme}/**/*.{ts,tsx}',
            'src/components/{brand,shared}/**/*.{ts,tsx}',
          ],
          category: 'shared-pure',
        },
        { pattern: 'src/proxy.ts', category: 'proxy' },
      ],
    },
  },
)
