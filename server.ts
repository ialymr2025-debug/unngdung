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
import { registerOneDriveRoutes } from "./server/routes/onedrive.js";
import { registerLeaderShiftRoutes } from "./server/routes/leaderShifts.js";
import { registerSelfUseRoutes } from "./server/routes/selfUse.js";
import { registerPmisDefectRoutes } from "./server/routes/pmisDefects.js";

const app = express();
const PORT = Number(process.env.PORT) || 3000;
const IS_PROD = process.env.NODE_ENV === "production" || !!process.env.VERCEL;

app.use(express.json({ limit: "1mb" }));

registerProductionRoutes(app);
registerCompetitionRoutes(app);
registerDashboardSummaryRoutes(app);
registerWastewaterRoutes(app);
registerAuditRoutes(app);
registerSsoRoutes(app);
registerSheetWebhookRoutes(app);
registerOneDriveRoutes(app);
registerLeaderShiftRoutes(app);
registerSelfUseRoutes(app);
registerPmisDefectRoutes(app);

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
