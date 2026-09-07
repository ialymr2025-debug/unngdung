// =====================================================================
//  Edge Function: admin-reset-password
//  ---------------------------------------------------------------------
//  Cho phép DUY NHẤT tài khoản admin@ialy.local đặt lại mật khẩu của các
//  tài khoản khác.
//
//  Vì sao phải là Edge Function mà không làm thẳng trong app React?
//  Đổi mật khẩu người khác cần service_role key — loại khoá bỏ qua toàn bộ
//  RLS. Nếu đặt khoá đó trong mã frontend thì bất kỳ ai mở DevTools cũng
//  đọc được và chiếm toàn quyền cơ sở dữ liệu. Ở đây khoá chỉ nằm phía máy
//  chủ, và mọi yêu cầu đều bị kiểm tra danh tính trước khi thực hiện.
// =====================================================================
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.45.4';

// Chỉ email này được phép. So sánh sau khi hạ chữ thường.
const SUPER_ADMIN_EMAIL = 'admin@ialy.local';
const MIN_PASSWORD_LEN = 6;

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

function json(payload: unknown, status = 200) {
  return new Response(JSON.stringify(payload), {
    status,
    headers: { ...cors, 'Content-Type': 'application/json' },
  });
}

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  if (req.method !== 'POST') return json({ error: 'Phương thức không được hỗ trợ.' }, 405);

  try {
    const token = (req.headers.get('Authorization') ?? '').replace(/^Bearer\s+/i, '').trim();
    if (!token) return json({ error: 'Thiếu token đăng nhập.' }, 401);

    // service_role chỉ tồn tại phía máy chủ. Supabase tự cấp 2 biến này.
    const admin = createClient(
      Deno.env.get('SUPABASE_URL')!,
      Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!,
      { auth: { persistSession: false, autoRefreshToken: false } },
    );

    // 1) Xác thực người gọi bằng chính token của họ.
    const { data: caller, error: callerErr } = await admin.auth.getUser(token);
    if (callerErr || !caller?.user) return json({ error: 'Phiên đăng nhập không hợp lệ.' }, 401);

    // 2) Cổng quyền: chỉ đúng một email. Không dựa vào bảng admins vì bảng
    //    đó từng bị ghi tự do — dùng email trong token cho chắc chắn.
    const callerEmail = (caller.user.email ?? '').toLowerCase();
    if (callerEmail !== SUPER_ADMIN_EMAIL) {
      return json({ error: 'Bạn không có quyền thực hiện thao tác này.' }, 403);
    }

    const body = await req.json().catch(() => ({} as Record<string, unknown>));
    const action = String((body as Record<string, unknown>).action ?? '');

    // --- Liệt kê tài khoản để chọn ---
    if (action === 'list') {
      const { data, error } = await admin.auth.admin.listUsers({ page: 1, perPage: 1000 });
      if (error) return json({ error: error.message }, 500);
      const users = data.users
        .map((u) => ({
          id: u.id,
          email: u.email ?? '',
          username: (u.email ?? '').split('@')[0],
          fullName: (u.user_metadata as any)?.full_name ?? null,
          title: (u.user_metadata as any)?.title ?? null,
          team: (u.user_metadata as any)?.team ?? null,
          lastSignInAt: u.last_sign_in_at ?? null,
        }))
        .sort((a, b) => a.username.localeCompare(b.username, 'vi'));
      return json({ users });
    }

    // --- Đặt lại mật khẩu một tài khoản ---
    if (action === 'reset') {
      const userId = String((body as Record<string, unknown>).userId ?? '');
      const newPassword = String((body as Record<string, unknown>).newPassword ?? '');

      if (!userId) return json({ error: 'Thiếu mã tài khoản.' }, 400);
      if (newPassword.length < MIN_PASSWORD_LEN) {
        return json({ error: `Mật khẩu mới phải từ ${MIN_PASSWORD_LEN} ký tự trở lên.` }, 400);
      }
      // Tự đổi mật khẩu của mình thì dùng chức năng "Đổi mật khẩu" thông thường,
      // tránh trường hợp lỡ tay tự khoá chính mình ra ngoài.
      if (userId === caller.user.id) {
        return json({ error: 'Hãy dùng chức năng "Đổi mật khẩu" cho tài khoản của chính bạn.' }, 400);
      }

      const { data, error } = await admin.auth.admin.updateUserById(userId, { password: newPassword });
      if (error) return json({ error: error.message }, 500);

      return json({ ok: true, email: data.user?.email ?? null });
    }

    return json({ error: 'Hành động không hợp lệ.' }, 400);
  } catch (e) {
    return json({ error: 'Lỗi máy chủ: ' + ((e as Error)?.message ?? 'không rõ') }, 500);
  }
});
