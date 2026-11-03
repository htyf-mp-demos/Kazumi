const { FlatCompat } = require('@eslint/eslintrc');

// RN still exports an eslintrc preset; adapt it for the supported ESLint 9 runner.
const compat = new FlatCompat({ baseDirectory: __dirname });

module.exports = [
  {
    ignores: [
      '.htyf/**',
      '.htyf-migration/**',
      'artifacts/**',
      'build/**',
      'dist/**',
      'ios/**',
      'android/**',
      'test-support/**',
      'vendor/**',
    ],
  },
  ...compat.extends('@react-native'),
];
