// =====================================================================
//  Edge Function: login-guard
//  ---------------------------------------------------------------------
//  Đăng nhập có đếm số lần sai Ở PHÍA MÁY CHỦ.
//  Sai 5 lần liên tiếp thì khoá 10 phút, tính riêng cho từng tên đăng nhập.
//
//  Vì sao không đếm trong app React?
//  Bộ đếm trong trình duyệt thì người dò mật khẩu chỉ cần xoá bộ nhớ trình
//  duyệt là thử tiếp được. Bảng login_attempts bật RLS mà không có policy
//  nào, nên chỉ hàm này (dùng service_role) mới chạm tới được.
//
//  Hàm trả về phiên đăng nhập (access_token + refresh_token) để app gọi
//  supabase.auth.setSession() — giống hệt kết quả của signInWithPassword.
// =====================================================================
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.45.4';

const LOGIN_DOMAIN = 'ialy.local';
const MAX_FAILS = 5;
const LOCK_MINUTES = 10;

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
    const body = await req.json().catch(() => ({} as Record<string, unknown>));
    const username = String((body as Record<string, unknown>).username ?? '').trim().toLowerCase();
    const password = String((body as Record<string, unknown>).password ?? '');

    if (!username || !password) {
      return json({ error: 'Vui lòng nhập đầy đủ tên đăng nhập và mật khẩu.' }, 400);
    }

    const url = Deno.env.get('SUPABASE_URL')!;
    // service_role chỉ tồn tại phía máy chủ, dùng để đọc/ghi bảng đếm.
    const admin = createClient(url, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, {
      auth: { persistSession: false, autoRefreshToken: false },
    });

    // ---- 1) Đang bị khoá thì từ chối ngay, không thử mật khẩu ----------
    const { data: row } = await admin
      .from('login_attempts')
      .select('fails, locked_until')
      .eq('username', username)
      .maybeSingle();

    const lockedUntil = row?.locked_until ? new Date(row.locked_until).getTime() : 0;
    if (lockedUntil > Date.now()) {
      return json(
        {
          error: `Đã nhập sai mật khẩu ${MAX_FAILS} lần. Vui lòng thử lại sau.`,
          locked: true,
          retryAfterMs: lockedUntil - Date.now(),
        },
        423, // 423 Locked
      );
    }

    // ---- 2) Thử đăng nhập bằng khoá công khai (không bỏ qua RLS) -------
    const anon = createClient(url, Deno.env.get('SUPABASE_ANON_KEY')!, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
    const { data: signIn, error: signInErr } = await anon.auth.signInWithPassword({
      email: `${username}@${LOGIN_DOMAIN}`,
      password,
    });

    // ---- 3a) Sai mật khẩu: cộng dồn, đủ 5 lần thì khoá -----------------
    if (signInErr || !signIn?.session) {
      const raw = signInErr?.message ?? '';
      // Lỗi mạng/hệ thống thì không tính là "nhập sai", tránh khoá oan.
      if (!/invalid login credentials/i.test(raw)) {
        return json({ error: raw || 'Đăng nhập thất bại.' }, 400);
      }

      const fails = (row?.fails ?? 0) + 1;
      const lockNow = fails >= MAX_FAILS;
      const until = lockNow ? new Date(Date.now() + LOCK_MINUTES * 60_000) : null;

      await admin.from('login_attempts').upsert(
        {
          username,
          fails,
          locked_until: until ? until.toISOString() : null,
          updated_at: new Date().toISOString(),
        },
        { onConflict: 'username' },
      );

      if (lockNow) {
        return json(
          {
            error: `Đã nhập sai mật khẩu ${MAX_FAILS} lần. Tài khoản tạm khoá ${LOCK_MINUTES} phút.`,
            locked: true,
            retryAfterMs: LOCK_MINUTES * 60_000,
          },
          423,
        );
      }
      return json(
        {
          error: 'Tên đăng nhập hoặc mật khẩu không đúng.',
          remaining: MAX_FAILS - fails,
        },
        401,
      );
    }

    // ---- 3b) Đúng mật khẩu: xoá bộ đếm và trả phiên về cho app ---------
    await admin.from('login_attempts').delete().eq('username', username);

    return json({
      ok: true,
      access_token: signIn.session.access_token,
      refresh_token: signIn.session.refresh_token,
    });
  } catch (e) {
    return json({ error: 'Lỗi máy chủ: ' + ((e as Error)?.message ?? 'không rõ') }, 500);
  }
});
