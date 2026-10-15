// SSO sang app Lịch trực ca (ltc.pxvhialy.vn): lấy token một lần rồi trả về URL đích.
// Secret giữ ở server (LTC_SSO_SECRET), không lộ ra frontend.
import type { Express } from 'express';
import crypto from 'crypto';

export function registerSsoRoutes(app: Express) {
  // SSO sang app Soát lỗi phiếu công tác. Frontend gửi access token Supabase
  // của phiên hiện tại; máy chủ hỏi lại Supabase xem là ai, rồi cấp một "vé"
  // sống 60 giây, ký bằng SOATLOI_SSO_SECRET (app Soát lỗi giữ cùng secret).
  // Nhờ vậy app Soát lỗi không cần dùng Supabase mà vẫn biết đúng người dùng.
  app.post("/api/sso/soatloi", async (req, res) => {
    const secret = (process.env.SOATLOI_SSO_SECRET || "").trim();
    const target = (process.env.SOATLOI_URL || process.env.VITE_SOATLOI_URL || "").trim();
    const sbUrl = process.env.VITE_SUPABASE_URL || process.env.SUPABASE_URL;
    const sbKey = process.env.VITE_SUPABASE_ANON_KEY || process.env.SUPABASE_ANON_KEY;
    if (secret.length < 32 || !target || !sbUrl || !sbKey) {
      return res.status(503).json({ ok: false, error: "Chua cau hinh SSO Soat loi" });
    }
    const accessToken = String(req.headers.authorization || "").replace(/^Bearer\s+/i, "");
    if (!accessToken) return res.status(401).json({ ok: false, error: "Chua dang nhap" });
    try {
      const r = await fetch(`${sbUrl}/auth/v1/user`, {
        headers: { apikey: sbKey, Authorization: `Bearer ${accessToken}` },
      });
      if (!r.ok) return res.status(401).json({ ok: false, error: "Phien dang nhap khong hop le" });
      const u: any = await r.json();
      const meta = u.user_metadata || {};
      const email = u.email || meta.email || "";
      const ticket = {
        typ: "ticket",
        uid: u.id,
        email,
        name: meta.full_name || meta.name || (email ? email.split("@")[0] : "Người dùng"),
        exp: Date.now() + 60 * 1000,
      };
      const body = Buffer.from(JSON.stringify(ticket)).toString("base64url");
      const sig = crypto.createHmac("sha256", secret).update(body).digest("base64url");
      const url = new URL(target);
      url.hash = `sso=${body}.${sig}`;
      res.json({ ok: true, url: url.toString() });
    } catch (e: any) {
      res.status(502).json({ ok: false, error: e.message });
    }
  });

  app.get("/api/sso/ltc", async (req, res) => {
    const secret = process.env.LTC_SSO_SECRET;
    const ltcUrl = process.env.LTC_URL || "https://ltc.pxvhialy.vn";
    if (!secret) return res.status(503).json({ ok: false, error: "Chua cau hinh SSO" });
    try {
      const r = await fetch(`${ltcUrl}/api/sso/token`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ secret, username: "vhialy" })
      });
      const data: any = await r.json();
      if (!data.ok) return res.status(502).json({ ok: false, error: data.error });
      res.json({ ok: true, url: `${ltcUrl}/api/sso/login?token=${data.token}` });
    } catch (e: any) {
      res.status(502).json({ ok: false, error: e.message });
    }
  });
}
