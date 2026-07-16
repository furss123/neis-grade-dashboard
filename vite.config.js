import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// https://vite.dev/config/
// GitHub Pages 프로젝트 사이트(furss123.github.io/neis-grade-dashboard/)는 서브경로 배포이므로
// 빌드 시에만 base를 저장소 이름으로 맞추고, 로컬 개발 서버는 루트('/')를 그대로 사용한다.
export default defineConfig(({ command }) => ({
  plugins: [react()],
  base: command === 'build' ? '/neis-grade-dashboard/' : '/',
}))
