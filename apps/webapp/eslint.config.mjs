import { defineConfig, globalIgnores } from 'eslint/config';
import nextVitals from 'eslint-config-next/core-web-vitals';
import nextTs from 'eslint-config-next/typescript';

const eslintConfig = defineConfig([
  ...nextVitals,
  ...nextTs,
  {
    files: ['**/*.{ts,tsx,js,jsx}'],
    rules: {
      'no-console': ['warn', { allow: ['warn', 'error'] }],
      'no-debugger': 'error',
      eqeqeq: ['error', 'always', { null: 'ignore' }],
      curly: ['warn', 'all'],
      'no-duplicate-imports': ['warn', { allowSeparateTypeImports: true }],
    },
  },

  {
    files: [
      'app/**/*.{ts,tsx}',
      'components/**/*.{ts,tsx}',
      'server/**/*.{ts,tsx}',
      'lib/**/*.{ts,tsx}',
    ],
    ignores: ['**/__tests__/**'],
    rules: {
      complexity: ['error', 60],
      'max-depth': ['error', 4],
      'max-params': ['error', 7],
      'max-statements': ['error', 75],
      'max-lines-per-function': [
        'error',
        { max: 500, skipBlankLines: true, skipComments: true, IIFEs: false },
      ],
      'max-lines': ['error', { max: 1000, skipBlankLines: true, skipComments: true }],
    },
  },

  {
    files: ['**/__tests__/**/*.{ts,tsx}', '**/*.test.{ts,tsx}'],
    rules: {
      'no-restricted-syntax': [
        'error',
        {
          selector: 'TSAsExpression[typeAnnotation.type="TSAnyKeyword"]',
          message:
            'Do not use `as any`; use a proper type, typed test double, or builder instead.',
        },
        {
          selector: 'TSAsExpression[typeAnnotation.type="TSNeverKeyword"]',
          message:
            'Do not use `as never`; implement the interface or use a typed test double/builder instead.',
        },
        {
          selector: 'TSAsExpression[typeAnnotation.type="TSUnknownKeyword"]',
          message:
            'Do not use `as unknown` casts; use a proper type, typed test double, or builder instead.',
        },
        {
          selector:
            'TSAsExpression[typeAnnotation.type="TSTypeReference"][typeAnnotation.typeName.name="const"]',
          message:
            'Do not use `as const` assertions; annotate values with the real type or use a builder instead.',
        },
      ],
    },
  },

  {
    files: ['cypress/**/*.mjs'],
    languageOptions: {
      ecmaVersion: 2023,
      sourceType: 'module',
      globals: {
        console: 'readonly',
        process: 'readonly',
        fetch: 'readonly',
        setTimeout: 'readonly',
        clearTimeout: 'readonly',
        URL: 'readonly',
      },
    },
    rules: {
      'no-console': ['warn', { allow: ['log', 'warn', 'error'] }],
      'no-unused-vars': ['error', { argsIgnorePattern: '^_' }],
      eqeqeq: ['error', 'always', { null: 'ignore' }],
      curly: ['warn', 'all'],
    },
  },

  globalIgnores([
    '.next/**',
    'out/**',
    'build/**',
    'coverage/**',
    'next-env.d.ts',
    'cypress/screenshots/**',
    'cypress/videos/**',
    'cypress/downloads/**',
  ]),
]);

export default eslintConfig;
