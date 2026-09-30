import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import path from 'path';
import { defineConfig } from 'vite';

// Chỉ biến môi trường có tiền tố VITE_ mới được đưa xuống trình duyệt (xem
// .env.example). Không dùng `define` để nhét khoá bí mật của máy chủ vào bundle.
export default defineConfig({
  plugins: [react(), tailwindcss()],
  resolve: {
    alias: {
      '@': path.resolve(__dirname, '.'),
    },
  },
  server: {
    // Đặt DISABLE_HMR=true để tắt HMR khi cần (ví dụ lúc agent sửa file liên tục).
    hmr: process.env.DISABLE_HMR !== 'true',
  },
});
