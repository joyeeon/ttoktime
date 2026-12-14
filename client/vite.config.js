/* [AI 활용 여부] Claude를 활용하여 코드를 작성하고, 각 부분의 동작 원리를 질문하며 분석함 */
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// 개발 중: 화면은 5173, API/실시간은 3000 서버로 넘겨줌
export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173,
    host: true, // 같은 와이파이의 폰에서도 접속 테스트 가능
    proxy: {
      '/api': 'http://localhost:3000',
      '/socket.io': { target: 'http://localhost:3000', ws: true },
    },
  },
});
