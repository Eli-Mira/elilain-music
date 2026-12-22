/**
 * Opt-in integration config: plain Node environment, no React Native preset,
 * so `fetch` is Node's real implementation and can reach a local FastAPI server.
 *
 *   ELILAIN_INTEGRATION_URL=http://127.0.0.1:8081 npx jest -c jest.integration.config.js
 */
module.exports = {
  testEnvironment: 'node',
  testMatch: ['<rootDir>/src/downloader/__tests__/integration.test.ts'],
  transform: {
    '\\.[jt]sx?$': ['babel-jest', { presets: ['babel-preset-expo'] }],
  },
  moduleNameMapper: {
    '^@/(.*)$': '<rootDir>/src/$1',
    '^@react-native-async-storage/async-storage$':
      '@react-native-async-storage/async-storage/jest/async-storage-mock',
  },
  cacheDirectory: '<rootDir>/node_modules/.cache/jest',
};
