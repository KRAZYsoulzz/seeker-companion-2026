import path from 'path';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    environment: 'node',
    include: ['src/**/*.test.ts'],
  },
  resolve: {
    alias: {
      '@react-native-async-storage/async-storage': path.resolve(__dirname, 'src/test/asyncStorageMock.ts'),
    },
  },
});
