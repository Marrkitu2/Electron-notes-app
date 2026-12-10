'use strict';

const js = require('@eslint/js');
const globals = require('globals');

module.exports = [
  { ignores: ['dist/**', 'node_modules/**'] },
  js.configs.recommended,
  {
    // Proceso principal, preload y tests: Node.js (CommonJS)
    files: ['src/main/**/*.js', 'src/preload/**/*.js', 'test/**/*.js', 'eslint.config.js'],
    languageOptions: { sourceType: 'commonjs', globals: { ...globals.node } },
  },
  {
    // Renderer: navegador, scripts clásicos que comparten el ámbito global
    files: ['src/renderer/**/*.js'],
    languageOptions: {
      sourceType: 'script',
      globals: {
        ...globals.browser,
        marked: 'readonly',
        DOMPurify: 'readonly',
        Icons: 'readonly',
        Markdown: 'readonly',
        EditorTools: 'readonly',
        Dialogs: 'readonly',
      },
    },
  },
  {
    rules: {
      'no-unused-vars': ['error', { argsIgnorePattern: '^_' }],
      'no-control-regex': 'off', // validamos nombres de carpeta contra caracteres de control
      eqeqeq: ['error', 'always'],
      'prefer-const': 'error',
      'no-var': 'error',
    },
  },
];
