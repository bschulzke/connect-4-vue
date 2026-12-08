import js from '@eslint/js';
import pluginVue from 'eslint-plugin-vue';
import tseslint from 'typescript-eslint';
import globals from 'globals';

export default tseslint.config(
  { ignores: ['dist/', 'node_modules/', 'coverage/'] },
  js.configs.recommended,
  ...tseslint.configs.recommended,
  ...pluginVue.configs['flat/recommended'],
  {
    files: ['**/*.vue'],
    languageOptions: {
      parserOptions: { parser: tseslint.parser },
    },
  },
  {
    files: ['src/**/*.{ts,vue}'],
    languageOptions: { globals: globals.browser },
  },
  {
    files: ['src/**/*.worker.ts'],
    languageOptions: { globals: globals.worker },
  },
  {
    // Workers start only from a blob: URL, as classic workers (import with
    // ?worker&inline). In an iframe sandboxed with allow-scripts alone the
    // page's origin is opaque: browsers refuse a worker from the server's own
    // file there, and Chromium refuses a module worker from a blob: URL. The
    // e2e embed tests catch it too, but only after a build.
    files: ['src/**/*.{ts,vue}'],
    rules: {
      'no-restricted-syntax': [
        'error',
        {
          selector: "NewExpression[callee.name=/^(Shared)?Worker$/] > NewExpression[callee.name='URL']",
          message:
            "Don't start a worker from its own file (new Worker(new URL(...))): it fails in a sandboxed iframe. Import it with '?worker&inline' instead (see agent.worker.ts).",
        },
        {
          selector: "NewExpression[callee.name=/^(Shared)?Worker$/] > ObjectExpression > Property[key.name='type'][value.value='module']",
          message:
            "Don't start a module worker: Chromium refuses one from a blob: URL in a sandboxed iframe. Import the worker with '?worker&inline' (a classic worker).",
        },
        {
          selector: 'ImportDeclaration[source.value=/\\?(shared)?worker$/]',
          message:
            "Import workers with '?worker&inline', not '?worker': a separate worker file won't start in an iframe sandboxed with allow-scripts alone.",
        },
      ],
    },
  },
  {
    files: ['tests/**/*.mjs', 'scripts/**/*.mjs', '*.config.{js,ts}'],
    languageOptions: { globals: globals.node },
  },
  {
    // The templates are kept as they were in 2023; don't reformat them.
    files: ['**/*.vue'],
    rules: {
      'vue/html-indent': 'off',
      'vue/max-attributes-per-line': 'off',
      'vue/first-attribute-linebreak': 'off',
      'vue/html-closing-bracket-newline': 'off',
      'vue/html-self-closing': 'off',
      'vue/singleline-html-element-content-newline': 'off',
      'vue/multiline-html-element-content-newline': 'off',
      'vue/attributes-order': 'off',
      'vue/attribute-hyphenation': 'off',
      'vue/v-on-event-hyphenation': 'off',
      'vue/v-bind-style': 'off',
      'vue/html-closing-bracket-spacing': 'off',
    },
  },
);
