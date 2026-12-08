import js from '@eslint/js';
import globals from 'globals';

export default [
  { ignores: ['node_modules/', 'out/', 'content/', 'data/', 'aso/*/cache/'] },
  js.configs.recommended,
  {
    files: ['**/*.js', '**/*.mjs'],
    languageOptions: { ecmaVersion: 2024, sourceType: 'module', globals: { ...globals.node } },
    rules: {
      'no-unused-vars': ['error', { argsIgnorePattern: '^_', caughtErrors: 'none' }],
      'no-empty': ['error', { allowEmptyCatch: true }],
    },
  },
  { files: ['src/images/**/*.js'], languageOptions: { globals: { ...globals.browser } } },
];
