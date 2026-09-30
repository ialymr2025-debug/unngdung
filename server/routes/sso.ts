// SSO sang app Lịch trực ca (ltc.pxvhialy.vn): lấy token một lần rồi trả về URL đích.
// Secret giữ ở server (LTC_SSO_SECRET), không lộ ra frontend.
import type { Express } from 'express';

export function registerSsoRoutes(app: Express) {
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
