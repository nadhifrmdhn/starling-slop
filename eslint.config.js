import js from '@eslint/js';
import globals from 'globals';
import tseslint from 'typescript-eslint';

export default tseslint.config(
  {
    ignores: ['dist/**', 'coverage/**', 'node_modules/**'],
  },
  js.configs.recommended,
  ...tseslint.configs.recommended,
  {
    files: ['src/**/*.{ts,tsx}'],
    ignores: ['src/sim/**/*.{ts,tsx}'],
    languageOptions: {
      globals: {
        ...globals.browser,
        ...globals.es2022,
      },
    },
  },
  {
    files: ['tests/**/*.{ts,tsx}', '*.config.{js,ts}'],
    languageOptions: {
      globals: {
        ...globals.node,
        ...globals.es2022,
      },
    },
  },
  {
    files: ['src/sim/**/*.{ts,tsx}'],
    languageOptions: {
      globals: {
        ...globals.es2022,
      },
    },
    rules: {
      'no-restricted-imports': [
        'error',
        {
          paths: [
            {
              name: 'three',
              message: 'src/sim/ must remain pure headless TypeScript without Three.js.',
            },
            {
              name: 'react',
              message: 'src/sim/ must remain pure headless TypeScript without React.',
            },
            {
              name: 'react-dom',
              message: 'src/sim/ must remain pure headless TypeScript without React DOM.',
            },
            {
              name: 'howler',
              message: 'src/sim/ must remain pure headless TypeScript without Howler.',
            },
            {
              name: 'zustand',
              message: 'src/sim/ must remain pure headless TypeScript without Zustand.',
            },
            {
              name: 'fflate',
              message: 'src/sim/ must remain pure headless TypeScript without fflate.',
            },
          ],
          patterns: [
            {
              group: [
                'three/*',
                'react/*',
                'react-dom/*',
                'howler/*',
                'zustand/*',
                'fflate/*',
                '@render/*',
                '@ui/*',
                '@runtime/*',
                '../render/*',
                '../ui/*',
                '../runtime/*',
              ],
              message:
                'src/sim/ may only import from @contracts/*, @data/*, and sibling simulation modules.',
            },
          ],
        },
      ],
      'no-restricted-globals': [
        'error',
        {
          name: 'window',
          message: 'src/sim/ must not access browser global window.',
        },
        {
          name: 'document',
          message: 'src/sim/ must not access browser global document.',
        },
        {
          name: 'localStorage',
          message: 'src/sim/ must not access browser global localStorage.',
        },
        {
          name: 'globalThis',
          message: 'src/sim/ must not access globalThis.',
        },
      ],
    },
  },
);
