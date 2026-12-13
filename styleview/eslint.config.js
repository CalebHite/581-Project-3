/*
 * Name:         eslint.config.js
 * Description:  ESLint flat config for the Expo app. Uses the Expo preset and
 *               skips generated dist output.
 * Programmer:   Caleb Hite
 * Created:      2026-11-16
 * Revisions:    2026-12-13  Full prologue.
 * Preconditions:  eslint and eslint-config-expo are installed.
 * Postconditions: Lint rules match the Expo SDK preset.
 * Errors:       A missing preset fails when ESLint starts.
 */
// https://docs.expo.dev/guides/using-eslint/
const { defineConfig } = require('eslint/config');
const expoConfig = require('eslint-config-expo/flat');

module.exports = defineConfig([
  expoConfig,
  {
    ignores: ['dist/*'],
  },
]);
