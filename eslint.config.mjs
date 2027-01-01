import tseslint from '@typescript-eslint/eslint-plugin';
import tsParser from '@typescript-eslint/parser';
import prettier from 'eslint-plugin-prettier';
import prettierConfig from 'eslint-config-prettier';

const baseRules = {
  '@typescript-eslint/no-explicit-any': 'error',
  '@typescript-eslint/no-unused-vars': ['error', { argsIgnorePattern: '^_' }],
  '@typescript-eslint/consistent-type-imports': ['warn', { prefer: 'type-imports' }],
  'prettier/prettier': 'error',
  'no-console': ['warn', { allow: ['warn', 'error'] }],
  'no-debugger': 'error',
  eqeqeq: ['error', 'always', { null: 'ignore' }],
  curly: ['warn', 'all'],
  'no-duplicate-imports': ['warn', { allowSeparateTypeImports: true }],
  ...prettierConfig.rules,
};

const forbiddenTypeEscapeSelectors = [
  {
    selector: 'TSAsExpression[typeAnnotation.type="TSAnyKeyword"]',
    message: 'Do not use `as any`; use a proper type, typed test double, or builder instead.',
  },
  {
    selector: 'TSAsExpression[typeAnnotation.type="TSNeverKeyword"]',
    message:
      'Do not use `as never`; implement the interface or use a typed test double/builder instead.',
  },
];

const forbiddenTestTypeEscapes = [
  ...forbiddenTypeEscapeSelectors,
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
];

export default [
  {
    ignores: [
      '**/dist/**',
      '**/node_modules/**',
      '**/.next/**',
      '**/coverage/**',
      '**/stryker-setup-*.js',
    ],
  },
  {
    files: ['**/src/**/*.ts'],
    ignores: ['**/*.d.ts'],
    languageOptions: {
      parser: tsParser,
      parserOptions: {
        ecmaVersion: 2020,
        sourceType: 'module',
        project: true,
      },
    },
    plugins: {
      '@typescript-eslint': tseslint,
      prettier,
    },
    rules: {
      ...baseRules,
      '@typescript-eslint/explicit-function-return-type': 'warn',
      '@typescript-eslint/no-floating-promises': 'error',
      'no-restricted-syntax': ['error', ...forbiddenTypeEscapeSelectors],
    },
  },
  {
    files: ['**/src/**/*.ts'],
    ignores: ['**/__tests__/**/*.ts', '**/*.test.ts', '**/*.d.ts'],
    rules: {
      complexity: ['error', 23],
      'max-depth': ['error', 4],
      'max-params': ['error', 12],
      'max-statements': ['error', 120],
      'max-lines-per-function': [
        'error',
        { max: 900, skipBlankLines: true, skipComments: true, IIFEs: false },
      ],
      'max-lines': ['error', { max: 2400, skipBlankLines: true, skipComments: true }],
    },
  },
  {
    files: ['**/__tests__/**/*.ts', '**/*.test.ts', '**/*.config.ts'],
    languageOptions: {
      parser: tsParser,
      parserOptions: {
        ecmaVersion: 2020,
        sourceType: 'module',
      },
    },
    plugins: {
      '@typescript-eslint': tseslint,
      prettier,
    },
    rules: {
      ...baseRules,
      '@typescript-eslint/no-explicit-any': 'off',
      '@typescript-eslint/no-floating-promises': 'off',
      'no-restricted-syntax': ['error', ...forbiddenTestTypeEscapes],
    },
  },
];
