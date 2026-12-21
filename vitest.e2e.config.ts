import { defineConfig } from 'vitest/config';

/** Test nel browser vero (Chromium + WebGL via SwiftShader). Si lanciano con `npm run test:e2e`. */
export default defineConfig({
  test: { environment: 'node', include: ['e2e/**/*.test.ts'], testTimeout: 180_000, hookTimeout: 180_000, fileParallelism: false },
});
