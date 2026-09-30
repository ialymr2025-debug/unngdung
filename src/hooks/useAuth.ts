// Phiên đăng nhập Supabase và quyền admin của người dùng hiện tại.
import { useEffect, useMemo, useState } from 'react';
import { supabase } from '../lib/supabase';
import { ADMIN_EMAILS, mapSupabaseUser, type AppUser } from '../lib/auth';

export function useAuthUser() {
  const [user, setUser] = useState<AppUser | null>(null);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    let mounted = true;
    supabase.auth.getSession().then(({ data }) => {
      if (!mounted) return;
      setUser(mapSupabaseUser(data.session?.user));
      setReady(true);
    });
    const { data: sub } = supabase.auth.onAuthStateChange((_event, session) => {
      setUser(mapSupabaseUser(session?.user));
      setReady(true);
    });
    return () => {
      mounted = false;
      sub.subscription.unsubscribe();
    };
  }, []);

  return { user, setUser, ready };
}

// Ưu tiên bảng `admins` trên DB; ADMIN_EMAILS chỉ là phao bootstrap.
// Đây là kiểm tra để ẨN giao diện — quyền thật được RLS trên Supabase thực thi.
export function useIsAdmin(user: AppUser | null) {
  const [adminEmails, setAdminEmails] = useState<Set<string>>(new Set());

  useEffect(() => {
    if (!user) { setAdminEmails(new Set()); return; }
    let active = true;
    supabase.from('admins').select('email').limit(200).then(({ data }) => {
      if (active && data) setAdminEmails(new Set(data.map((r: { email: string | null }) => (r.email || '').toLowerCase())));
    });
    return () => { active = false; };
  }, [user?.uid]);

  return useMemo(() => {
    if (!user) return false;
    const email = (user.email || '').toLowerCase();
    return adminEmails.has(email) || ADMIN_EMAILS.includes(email);
  }, [user, adminEmails]);
}
