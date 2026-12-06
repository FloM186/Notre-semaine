import { defineConfig } from 'vitest/config';

// Tests des règles de sécurité : nécessitent l'émulateur Firestore (npm run emulators).
export default defineConfig({
  test: { include: ['tests/**/*.rules.ts'], testTimeout: 20000 },
});
