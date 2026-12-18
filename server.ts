// Máy chủ Express: API đọc Google Sheets + phục vụ giao diện.
//  - Chạy cục bộ (npm run dev): gắn Vite middleware để có HMR.
//  - Production / Vercel: phục vụ thư mục dist; trên Vercel file này là serverless function.
import express from "express";
import path from "path";
import { registerProductionRoutes } from "./server/routes/production.js";
import { registerCompetitionRoutes } from "./server/routes/competition.js";
import { registerDashboardSummaryRoutes } from "./server/routes/dashboardSummary.js";
import { registerWastewaterRoutes } from "./server/routes/wastewater.js";
import { registerAuditRoutes } from "./server/routes/audit.js";
import { registerSsoRoutes } from "./server/routes/sso.js";
import { registerSheetWebhookRoutes } from "./server/routes/sheetWebhook.js";
import { registerOneDriveRoutes, registerDiscussionFileRoutes } from "./server/routes/onedrive.js";
import { registerLeaderShiftRoutes } from "./server/routes/leaderShifts.js";
import { registerSelfUseRoutes } from "./server/routes/selfUse.js";
import { registerEquipmentRepairRoutes } from "./server/routes/equipmentRepair.js";
import { registerOutsidePowerRoutes } from "./server/routes/outsidePower.js";
import { registerPmisDefectRoutes } from "./server/routes/pmisDefects.js";
import { registerAihseRoutes } from "./server/routes/aihse.js";
import { registerHydrologyRoutes } from "./server/routes/hydrology.js";
import { requireLogin } from "./server/auth.js";

const app = express();
const PORT = Number(process.env.PORT) || 3000;
const IS_PROD = process.env.NODE_ENV === "production" || !!process.env.VERCEL;

app.disable("x-powered-by");
// Header bảo mật cơ bản cho mọi phản hồi
app.use((_req, res, next) => {
  res.set({
    "X-Content-Type-Options": "nosniff",
    "Referrer-Policy": "strict-origin-when-cross-origin",
    "X-Frame-Options": "SAMEORIGIN",
    "Permissions-Policy": "camera=(), microphone=(), geolocation=()",
  });
  next();
});
app.use(express.json({ limit: "1mb" }));
// Mọi API dữ liệu đều phải đăng nhập (trừ callback OneDrive và webhook Google Sheets — xem server/auth.ts)
app.use("/api", requireLogin);

registerProductionRoutes(app);
registerCompetitionRoutes(app);
registerDashboardSummaryRoutes(app);
registerWastewaterRoutes(app);
registerAuditRoutes(app);
registerSsoRoutes(app);
registerSheetWebhookRoutes(app);
registerOneDriveRoutes(app);
registerDiscussionFileRoutes(app);
registerLeaderShiftRoutes(app);
registerSelfUseRoutes(app);
registerEquipmentRepairRoutes(app);
registerOutsidePowerRoutes(app);
registerPmisDefectRoutes(app);
registerAihseRoutes(app);
registerHydrologyRoutes(app);

// API không tồn tại → 404 JSON (không rơi xuống trả trang giao diện).
app.use("/api", (_req, res) => res.status(404).json({ error: "Not found" }));

async function bootstrap() {
  if (IS_PROD) {
    const distPath = path.join(process.cwd(), "dist");
    app.use(express.static(distPath));
    app.get("*", (_req, res) => res.sendFile(path.join(distPath, "index.html")));
  } else {
    const { createServer: createViteServer } = await import("vite");
    const vite = await createViteServer({ server: { middlewareMode: true }, appType: "spa" });
    app.use(vite.middlewares);
  }

  // Trên Vercel không tự listen — nền tảng gọi thẳng `app` đã export.
  if (!process.env.VERCEL) {
    app.listen(PORT, "0.0.0.0", () => console.log(`Server running on http://localhost:${PORT}`));
  }
}

bootstrap();

export default app;
