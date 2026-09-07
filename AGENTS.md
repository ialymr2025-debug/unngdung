# Quy Tắc Bảo Mật Ba Lớp (Three-Layer Security Guidelines)

Tài liệu này định nghĩa các nguyên tắc và chỉ dẫn bảo mật nghiêm ngặt từ lớp hiển thị/mã nguồn (Code Layer), xử lý dữ liệu (Data Layer) cho đến lớp cơ sở dữ liệu (Database Layer) mà AI Agent bắt buộc phải tuân thủ khi viết mã hoặc cấu hình hệ thống.

---

## 1. LỚP CODE (Code Layer - Security & Integrity)

Lớp phía Client/Server xử lý logic tương tác trực tiếp với người dùng và điều phối các lệnh thực thi.

- **Ẩn và Bảo Mật API Keys**:
  - Tuyệt đối không lưu trữ cứng (hardcode) các API Key, Token, mật khẩu hoặc Credentials vào mã nguồn.
  - Sử dụng các biến môi trường cấu hình tại `.env.example` và truy xuất qua `process.env.*` (môi trường server) hoặc `import.meta.env.VITE_*` (môi trường client).
  - Không được dùng tiền tố `VITE_` cho các khóa bí mật của máy chủ (ví dụ: `GEMINI_API_KEY`), để tránh lộ lọt xuống trình duyệt của người dùng cuối.

- **Kiểm Soát Quyền Truy Cập Giao Diện (UI Authorization)**:
  - Tất cả các tác vụ quản trị (như xóa hay sửa đổi các mục "Cổng thông tin", xem Logs hệ thống) phải được bảo vệ bởi trạng thái kiểm tra vai trò người dùng (`adminState` / Authenticated State).
  - Ẩn hoặc khóa hoàn toàn các nút thao tác tương ứng (vô hiệu hóa tương tác) nếu người dùng không có phiên đăng nhập hợp lệ.

- **Vệ Sinh Đầu Vào & Ngăn Chặn XSS (Input Sanitization)**:
  - Khi hiển thị nội dung html hoặc văn bản phong phú được chuyển đổi (ví dụ từ file Word qua `mammoth`), luôn đảm bảo loại bỏ các mã độc tiềm tàng hoặc mã script thực thi.
  - Tránh gán trực tiếp dữ liệu dạng chuỗi gốc vào `dangerouslySetInnerHTML` mà không qua bộ lọc hoặc kiểm soát chặt chẽ.

---

## 2. LỚP DỮ LIỆU (Data Layer - Validation & Sanitization)

Lớp trung gian định hình cấu trúc dữ liệu, vận chuyển và chuyển đổi thông tin trước khi ghi vào cơ sở dữ liệu.

- **Xác Thực Cấu Trúc Dữ Liệu (Schema Validation)**:
  - Sử dụng TypeScript Interfaces để khai báo kiểu dữ liệu rõ ràng thay vì sử dụng kiểu `any`.
  - Mọi trường dữ liệu gửi đi (ví dụ: `portal_items`) phải có cấu trúc tường minh và được kiểm duyệt các giá trị đầu vào hợp lệ trước khi thực hiện truy vấn đến cơ sở dữ liệu.
  
- **Giới Hạn Bộ Lọc & Phân Trang (Query Hardening & Pagination)**:
  - Tuyệt đối không cho phép client thực hiện các truy vấn tự do không giới hạn số lượng bản ghi trả về.
  - Luôn áp dụng giới hạn số lượng bản ghi bằng các hàm giới hạn (ví dụ `limit(50)` hoặc `limit(100)`) để ngăn chặn các cuộc tấn công vét cạn hoặc làm quá tải đường truyền dữ liệu (Denial of Service - DoS).

- **Khớp Dữ Liệu Một Chiều (Data Sanctity)**:
  - Tránh đẩy toàn bộ đối tượng trạng thái (state object) mờ nhạt từ client trực tiếp vào Database. 
  - Chỉ lọc và đóng gói đúng các trường dữ liệu cần thiết (Whitelisting Fields) trước khi thực hiện các hoạt động lưu trữ dữ liệu.

---

## 3. LỚP DATABASE (Database Layer - Firebase Firestore Access Control)

Lớp lưu trữ dữ liệu cuối cùng nơi dữ liệu được bảo vệ vật lý và logic bởi các quy tắc bảo mật từ Core Database engine.

- **Nguyên Tắc Đặc Quyền Tối Thiểu (Principle of Least Privilege)**:
  - Cấu hình tệp quy tắc bảo mật dữ liệu (`firestore.rules`) để khóa tất cả các truy cập không mong muốn theo mặc định (`allow read, write: if false;`).
  
- **Phân Quyền Chi Tiết Theo Tài Khoản & Thực Thể (Granular Access Control)**:
  - Đối với các bộ sưu tập công khai (như đọc danh mục trong `portal_items`): Cho phép mọi người đọc toàn bộ danh sách (`allow read: if true;`), nhưng chỉ cho phép ghi/sửa/xóa nếu người dùng đã đăng nhập hoặc có quyền Admin đã xác thực (`allow write: if request.auth != null && request.auth.token.admin == true;` hoặc dựa trên UID an toàn).
  
- **Ràng Buộc Quy Tắc Dữ Liệu Máy Chủ (Server-Side Rules Assertion)**:
  - Sử dụng các hàm so sánh dữ liệu tích hợp trong quy tắc bảo mật dữ liệu để bắt buộc kiểm tra xem dữ liệu ghi mới có chứa đầy đủ các trường bắt buộc và giữ đúng kiểu dữ liệu cốt lõi (ví dụ: `request.resource.data.title is string`).
