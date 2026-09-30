# Chuyển đăng nhập & dữ liệu sang Supabase — Hướng dẫn triển khai

Toàn bộ code đã được chuyển từ Firebase/Firestore sang **Supabase** (đăng nhập
bằng **tài khoản Microsoft**). Phần code UI/logic giữ nguyên — mọi thao tác dữ
liệu đi qua lớp tương thích `src/lib/fireshim.ts`.

Để chạy được, cần làm **4 bước cấu hình** dưới đây (chỉ làm 1 lần).

---

## 1. Tạo Supabase project & chạy SQL

1. Vào https://supabase.com → tạo project mới.
2. Mở **SQL Editor → New query**, dán toàn bộ nội dung file
   [`supabase/sql/schema.sql`](supabase/sql/schema.sql) và bấm **Run**.
   - Lệnh an toàn để chạy lại nhiều lần (idempotent).
   - Nó tạo các bảng: `portal_items`, `settings`, `activity_logs`,
     `forum_messages`, `feedback_threads`, `feedback_replies`, `admins`
     cùng RLS + realtime.

## 2. Điền khoá vào `.env`

Tạo file `.env` ở thư mục gốc (xem mẫu trong `.env.example`):

```
VITE_SUPABASE_URL=https://XXXX.supabase.co
VITE_SUPABASE_ANON_KEY=eyJhbGciOi...
```

Lấy tại **Supabase Dashboard → Project Settings → API**
(`Project URL` và `anon public` key). Sau đó khởi động lại dev server.

## 3. Đăng nhập bằng TÊN ĐĂNG NHẬP + MẬT KHẨU (admin cấp tài khoản)

> App **không dùng** email/Google/Microsoft. Người dùng chỉ gõ **tên đăng nhập**
> + mật khẩu. Bên trong, tên đăng nhập được ánh xạ thành `<tên>@ialy.local`
> (tên miền giả, không gửi mail) để dùng Supabase Auth. Người dùng không thấy
> phần này.

**a. Bật Email provider & tắt xác minh email**
- Supabase → **Authentication → Providers → Email**: bật **Enable**.
- **TẮT** "Confirm email" (vì `@ialy.local` không nhận được mail xác minh).
  Hoặc khi tạo từng user thì tick **Auto Confirm** (xem bước b).

**b. Tạo tài khoản cho từng người** (không có tự đăng ký)
- Supabase → **Authentication → Users → Add user → Create new user**:
  - **Email:** `<tên_đăng_nhập>@ialy.local` (vd `admin@ialy.local`, `an.nguyen@ialy.local`)
  - **Password:** đặt mật khẩu
  - Tick **Auto Confirm User**
- Người dùng đăng nhập bằng phần trước `@`, vd gõ `admin`.

**c. Cấp quyền admin**
Quyền admin xét theo bảng `admins`. Cập nhật cho khớp tài khoản admin bạn tạo:
```sql
-- Xoá admin gmail cũ, dùng tài khoản nội bộ
delete from public.admins;
insert into public.admins (email) values ('admin@ialy.local')
on conflict (email) do nothing;
-- Thêm admin khác nếu cần:
-- insert into public.admins (email) values ('sep@ialy.local') on conflict do nothing;
```
> Danh sách admin phía client nằm ở `ADMIN_EMAILS` trong `src/App.tsx`
> (hiện `['admin@ialy.local']`) — sửa cho khớp nếu đổi tên admin.

Không cần Azure/Microsoft/OneDrive gì cho việc đăng nhập nữa. (Việc lưu file có
thể để trên NAS và gắn link vào cổng thông tin — độc lập với đăng nhập.)

## 4. Cấp quyền Admin

Admin không còn hard-code trong code mà nằm ở bảng `admins`. Email đăng nhập
Microsoft của quản trị viên phải có trong bảng này. Ví dụ:

```sql
insert into public.admins (email) values ('ten.ban@congty.com')
on conflict (email) do nothing;
```

> File SQL đã seed sẵn 3 email gmail cũ — nếu đăng nhập bằng email Microsoft
> khác thì phải thêm email đó vào bảng `admins`, nếu không sẽ chỉ là người dùng
> thường.

---

## Ghi chú kỹ thuật

- **Lớp shim** `src/lib/fireshim.ts` mô phỏng API Firestore
  (`collection/doc/query/onSnapshot/addDoc/setDoc/updateDoc/deleteDoc/writeBatch/
  serverTimestamp/Timestamp`) trên nền Supabase. `onSnapshot` dùng Realtime để
  nhận tín hiệu thay đổi rồi truy vấn lại qua PostgREST (được RLS lọc).
- **Bảo mật** thực thi bằng RLS trong Postgres (xem `supabase/sql/schema.sql`):
  góp ý riêng tư chỉ người tạo & admin đọc được; nhật ký chỉ admin; tin nhắn
  diễn đàn/phản hồi bất biến.
- Dữ liệu Firestore cũ **không** được tự động di chuyển. Nếu cần mang dữ liệu
  cũ (portal_items, góp ý...) sang, phải export từ Firestore và import vào các
  bảng tương ứng — báo nếu bạn cần script cho việc này.
- Có thể gỡ dependency `firebase` và `firebase-applet-config.json` sau khi xác
  nhận chạy ổn (`npm remove firebase`). Hiện để lại cho an toàn.
```
