/**
 * Tạo hàng loạt tài khoản đăng nhập (email + password) trên Supabase.
 *
 * CÁCH DÙNG (PowerShell trong thư mục dự án):
 *   1) Điền danh sách vào  tools/users.txt  (mỗi dòng 1 tên đăng nhập)
 *   2) Lấy service_role key: Supabase → Project Settings → API → service_role (secret)
 *   3) Chạy:
 *        $env:SUPABASE_SERVICE_ROLE_KEY="dán_service_role_key_vào_đây"
 *        node tools/create-users.cjs
 *   4) Kết quả in ra + lưu vào  tools/accounts.csv  (tên đăng nhập, mật khẩu)
 *
 * ⚠️ service_role key có TOÀN QUYỀN — không commit, không chia sẻ. Xong thì xoá.
 */
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { createClient } = require('@supabase/supabase-js');

const SUPABASE_URL = process.env.SUPABASE_URL || 'https://qzaveryfjjuzixbykplu.supabase.co';
const SERVICE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;
const LOGIN_DOMAIN = 'ialy.local';

if (!SERVICE_KEY) {
  console.error('Thiếu SUPABASE_SERVICE_ROLE_KEY. Đặt biến môi trường rồi chạy lại.');
  process.exit(1);
}

// Mật khẩu ngẫu nhiên dễ đọc (không ký tự gây nhầm)
function genPassword(len = 10) {
  const alphabet = 'abcdefghijkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let s = '';
  const bytes = crypto.randomBytes(len);
  for (let i = 0; i < len; i++) s += alphabet[bytes[i] % alphabet.length];
  return s + '@' + (2020 + (bytes[0] % 80)); // thêm ký tự đặc biệt + số cho đủ mạnh
}

function parseUsers(file) {
  // Định dạng mỗi dòng: username,password,họ tên,chức danh,kíp
  // (password/họ tên/chức danh/kíp đều có thể bỏ trống)
  const out = [];
  const lines = fs.readFileSync(file, 'utf8').split(/\r?\n/);
  for (const raw of lines) {
    const line = raw.trim();
    if (!line || line.startsWith('#')) continue;
    const parts = line.split(',').map((x) => (x || '').trim());
    const uname = parts[0];
    if (!uname) continue;
    out.push({
      username: uname.toLowerCase(),
      password: parts[1] || genPassword(),
      fullName: parts[2] || '',
      title: parts[3] || '',
      team: parts[4] || '',
    });
  }
  return out;
}

(async () => {
  const usersFile = path.join(__dirname, 'users.txt');
  const users = parseUsers(usersFile);
  if (!users.length) {
    console.error('users.txt trống. Hãy điền danh sách tên đăng nhập.');
    process.exit(1);
  }
  console.log(`Chuẩn bị tạo ${users.length} tài khoản...`);

  const supabase = createClient(SUPABASE_URL, SERVICE_KEY, {
    auth: { autoRefreshToken: false, persistSession: false },
  });

  const results = [];
  for (const u of users) {
    const email = `${u.username}@${LOGIN_DOMAIN}`;
    const { error } = await supabase.auth.admin.createUser({
      email,
      password: u.password,
      email_confirm: true, // xác nhận sẵn (không cần email thật)
      user_metadata: {
        name: u.username,
        full_name: u.fullName || u.username,
        title: u.title || '',
        team: u.team || '',
      },
    });
    const status = error
      ? (/already been registered|exists/i.test(error.message) ? 'ĐÃ TỒN TẠI' : 'LỖI: ' + error.message)
      : 'OK';
    results.push({ username: u.username, password: u.password, status });
    console.log(`  ${u.username.padEnd(20)} ${status}`);
  }

  const csv =
    'username,password,status\n' +
    results.map((r) => `${r.username},${r.password},${r.status}`).join('\n') + '\n';
  const outFile = path.join(__dirname, 'accounts.csv');
  fs.writeFileSync(outFile, csv, 'utf8');

  const ok = results.filter((r) => r.status === 'OK').length;
  console.log(`\nXong: ${ok}/${results.length} tạo mới. Danh sách lưu ở: ${outFile}`);
  console.log('→ Phát cột username + password cho từng người. Nhắc họ đăng nhập bằng username (không cần @ialy.local).');
})().catch((e) => { console.error('LỖI:', e.message); process.exit(1); });
