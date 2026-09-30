// Webhook từ Google Apps Script báo có người sửa Google Sheets.
// Dữ liệu ứng dụng đã chuyển sang Supabase nên webhook chỉ xác nhận đã nhận và
// ghi log máy chủ — giữ lại để script phía Google không báo lỗi mỗi lần sửa sheet.
import type { Express } from 'express';

export function registerSheetWebhookRoutes(app: Express) {
  app.post('/api/notify-sheet-change', (req, res) => {
    const { sheetName, sheetId, user } = req.body || {};
    if (typeof sheetName !== 'string' || !sheetName) {
      return res.status(400).json({ error: 'Missing required parameters: sheetName' });
    }
    console.log(`[Google Sheet Webhook] ${sheetName.slice(0, 120)} (ID: ${String(sheetId || '').slice(0, 80)}) by ${String(user || 'system').slice(0, 120)}`);
    return res.json({ success: true });
  });
}
