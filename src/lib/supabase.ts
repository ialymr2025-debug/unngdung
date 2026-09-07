import { createClient } from '@supabase/supabase-js';

// Cấu hình Supabase — điền vào file .env (KHÔNG commit khoá thật):
//   VITE_SUPABASE_URL=https://xxxx.supabase.co
//   VITE_SUPABASE_ANON_KEY=eyJhbGciOi...
const supabaseUrl = import.meta.env.VITE_SUPABASE_URL as string;
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY as string;

if (!supabaseUrl || !supabaseAnonKey) {
  // Không throw để app vẫn dựng được; chỉ cảnh báo rõ ràng.
  console.error(
    '[Supabase] Thiếu VITE_SUPABASE_URL / VITE_SUPABASE_ANON_KEY. ' +
      'Hãy thêm vào file .env rồi khởi động lại dev server.'
  );
}

export const supabase = createClient(supabaseUrl ?? '', supabaseAnonKey ?? '', {
  auth: {
    persistSession: true,
    autoRefreshToken: true,
    detectSessionInUrl: true,
  },
});
