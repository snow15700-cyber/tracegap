import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// Forge Custom UI는 상대 경로(./)로 파일을 불러와야 해요.
export default defineConfig({
  base: './',
  plugins: [react()],
  build: { outDir: 'build' },
});
