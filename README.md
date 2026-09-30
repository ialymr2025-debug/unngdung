# Ứng dụng dùng chung — Phân xưởng Vận hành Ialy

Cổng thông tin & tiện ích vận hành: tài liệu theo 5 nhóm nghiệp vụ, lịch trực ca,
tra cứu chức năng nhiệm vụ, sơ đồ tổ chức, thi đua, dashboard sản lượng, thông báo –
góp ý – khảo sát và trang quản trị.

**Công nghệ:** React 19 + Vite + Tailwind v4 (giao diện) · Express (API đọc Google Sheets) ·
Supabase (đăng nhập, dữ liệu, RLS) · Vercel (triển khai).

## Chạy trên máy

```bash
npm install
cp .env.example .env    # điền VITE_SUPABASE_URL, VITE_SUPABASE_ANON_KEY
npm run dev             # http://localhost:3000
```

| Lệnh | Việc |
|---|---|
| `npm run dev` | Máy chủ Express + Vite (HMR) |
| `npm run lint` | Kiểm tra kiểu TypeScript |
| `npm run build` | Build giao diện vào `dist/` và gói server vào `dist/server.cjs` |

Thiết lập Supabase (bảng, RLS, tài khoản): xem [SUPABASE_SETUP.md](SUPABASE_SETUP.md).
Quy tắc bảo mật bắt buộc khi sửa code: xem [AGENTS.md](AGENTS.md).

## Cấu trúc thư mục

```
server.ts                  Điểm vào Express: gắn route, phục vụ giao diện
server/
  http.ts                  fetch có timeout + thử lại (Google Sheets)
  routes/                  Mỗi tệp một nhóm API (/api/production-data, /api/competition-data, …)
src/
  App.tsx                  Khung ứng dụng: xác thực → đầu trang → màn hình chính
  constants.ts             Hằng số dùng chung
  lib/                     supabase, fireshim (API kiểu Firestore trên Supabase), auth, text, utils
  hooks/                   useAuth, useActivityLog, useAdminCleanup, useForumNotifications
  components/
    auth/                  Màn hình đăng nhập
    layout/                Đầu trang, điều hướng, menu điện thoại
    portal/                Cổng thông tin: cấu hình nhóm, cây đầu mục, đề xuất, công cụ tích hợp
    dashboard/             Tab Dashboard
    account/               Đổi mật khẩu, cập nhật hồ sơ
    *.tsx                  Các màn/công cụ còn lại (lịch trực, sơ đồ tổ chức, thông báo, quản trị…)
  services/                Đọc dữ liệu sản lượng/nước thải, xuất Word lịch trực
  data/                    Dữ liệu tĩnh (chức năng nhiệm vụ các đơn vị)
supabase/
  sql/                     Script SQL (schema.sql trước, các tệp còn lại là bổ sung)
  functions/               Edge Functions (login-guard, admin-reset-password)
tools/                     Script quản trị một lần (tạo tài khoản hàng loạt)
```
