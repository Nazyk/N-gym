// М'які правила: ловимо справжні помилки (невизначені змінні, невикористаний код), без придирок до стилю.
// Стиль (відступи, лапки) не перевіряємо тут: цим займається Prettier.
import js from '@eslint/js';
import globals from 'globals';

export default [
  { ignores: ['vendor/**', 'node_modules/**', 'playwright-report/**', 'test-results/**', 'package-lock.json'] },
  js.configs.recommended,
  {
    languageOptions: { ecmaVersion: 'latest', sourceType: 'module', globals: { ...globals.browser, ...globals.node } },
    rules: {
      'no-unused-vars': ['warn', { args: 'none', caughtErrors: 'none' }],
      'no-empty': ['error', { allowEmptyCatch: true }],
    },
  },
  { files: ['sw.js'], languageOptions: { globals: { ...globals.serviceworker } } },
];
