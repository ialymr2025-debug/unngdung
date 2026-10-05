// Ngày "hôm nay" theo giờ Việt Nam (UTC+7). Máy chủ Vercel chạy giờ UTC nên từ 0h–7h sáng
// new Date() vẫn là ngày hôm trước. Trả về Date ở 0h theo múi giờ máy chủ, cùng kiểu với
// các ngày tạo bằng new Date(y, m, d) trong các route.
const VN_OFFSET_MS = 7 * 60 * 60 * 1000;

export function vnToday(): Date {
  const vn = new Date(Date.now() + VN_OFFSET_MS);
  return new Date(vn.getUTCFullYear(), vn.getUTCMonth(), vn.getUTCDate());
}

export function vnYesterday(): Date {
  const t = vnToday();
  return new Date(t.getFullYear(), t.getMonth(), t.getDate() - 1);
}
