import express from "express";
import path from "path";
import { fileURLToPath } from "url";
import * as XLSX from "xlsx";
import cookieParser from "cookie-parser";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Backend không còn dùng Firestore. Webhook Google Sheets chỉ ghi lại lịch sử
// trong bộ nhớ (để debug); dữ liệu ứng dụng đã chuyển hoàn toàn sang Supabase.
let webhookHistory: any[] = [];
let lastWebhookError: string | null = null;

const app = express();
const PORT = Number(process.env.PORT) || 3000;

app.use(express.json({ limit: "50mb" }));
app.use(cookieParser());

const fetchWithTimeout = async (url: string, timeout = 60000, maxRetries = 3) => {
    let lastError: any;
    for (let i = 0; i <= maxRetries; i++) {
      const controller = new AbortController();
      const id = setTimeout(() => controller.abort(), timeout);
      try {
        if (i > 0) console.log(`Retry ${i} for ${url}...`);
        const response = await fetch(url, {
          signal: controller.signal,
          headers: {
            'User-Agent': 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36',
            'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,image/avif,image/webp,image/apng,*/*;q=0.8,application/signed-exchange;v=b3;q=0.7',
            'Accept-Language': 'en-US,en;q=0.9,vi;q=0.8',
            'Cache-Control': 'no-cache',
            'Pragma': 'no-cache'
          }
        });
        clearTimeout(id);
        
        if (response.ok) return response;
        
        // If 5xx, it might be transient, retry
        if (response.status >= 500 && i < maxRetries) {
          console.warn(`Fetch returned ${response.status} for ${url}. Retrying...`);
          await new Promise(resolve => setTimeout(resolve, 1000 * (i + 1)));
          continue;
        }
        
        return response; // Return even if not ok if not 5xx or exhausted retries
      } catch (err) {
        clearTimeout(id);
        lastError = err;
        const isRetryable = err instanceof Error && (
          err.message.includes('terminated') || 
          err.message.includes('reset') || 
          err.name === 'AbortError' ||
          err.message.includes('timeout')
        );
        if (!isRetryable || i === maxRetries) break;
        await new Promise(resolve => setTimeout(resolve, 1500 * (i + 1))); 
      }
    }
    if (lastError) {
      console.error(`Fetch failed after retries for ${url}:`, lastError);
      throw lastError;
    }
    throw new Error(`Fetch failed for ${url} with no error caught`); // Should not happen
  };

  // Production Data API
  app.get("/api/production-data", async (req, res) => {
    // Disable caching for this endpoint to ensure latest data on every F5
    res.set('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
    res.set('Pragma', 'no-cache');
    res.set('Expires', '0');

    console.log(`[${new Date().toISOString()}] Production API: Request received. Memory usage: ${Math.round(process.memoryUsage().heapUsed / 1024 / 1024)}MB`);

    // Handle optional date from query params (format: YYYY-MM-DD)
    const queryDateStr = req.query.date as string;
    let targetDate = new Date();
    targetDate.setDate(targetDate.getDate() - 1); // Default to yesterday relative to server time

    if (queryDateStr) {
      const parts = queryDateStr.split('-');
      if (parts.length === 3) {
        // Create date at local midnight to avoid UTC shifts during extraction
        targetDate = new Date(parseInt(parts[0]), parseInt(parts[1]) - 1, parseInt(parts[2]));
      }
    }

    const googleSheetId = '1jL8AgVPQ-SHMNvc4HHm-64gRjX_ou2vMbmpRtCritp8';
    const mrSheetId = '1pGjLm6NLnQnuw-GWdm5V26303Z8CBXytDC6e8pCyJkw';
    
    // Add timestamp to bypass Google's internal caching
    const activeLink = `https://docs.google.com/spreadsheets/d/${googleSheetId}/export?format=xlsx&v=${Math.floor(Date.now() / 60000)}`;
    const mrLink = `https://docs.google.com/spreadsheets/d/${mrSheetId}/export?format=xlsx&v=${Math.floor(Date.now() / 60000)}`;

    try {
      // Sequential fetching to avoid memory spikes if files are large
      console.log(`Production API: Fetching primary data: https://docs.google.com/spreadsheets/d/${googleSheetId}/...`);
      const resp = await fetchWithTimeout(activeLink);
      if (!resp.ok) {
        const errorText = await resp.text().catch(() => 'No error text');
        console.error(`Production API Error: Google Sheet fetch failed with status ${resp.status}. Body: ${errorText.substring(0, 200)}`);
        
        if (resp.status === 403 || resp.status === 401) {
          throw new Error(`Google Sheets từ chối truy cập (403/401). Hãy đảm bảo File đã được chia sẻ "Bất kỳ ai có link đều có thể xem". ID: ${googleSheetId}`);
        }
        throw new Error(`Lỗi export Google Sheets (${resp.status}). ID: ${googleSheetId}`);
      }
      let arrayBuffer: ArrayBuffer | null = await resp.arrayBuffer();
      let data: Uint8Array | null = new Uint8Array(arrayBuffer);
      arrayBuffer = null; // Clear immediately
      
      console.log(`Production API: Parsing workbook 1...`);
      let workbook: XLSX.WorkBook | null = XLSX.read(data, { type: 'array', cellDates: true });
      data = null; // Clear immediately
      
      console.log(`Production API: Fetching MR data: https://docs.google.com/spreadsheets/d/${mrSheetId}/...`);
      const respMR = await fetchWithTimeout(mrLink);
      if (!respMR.ok) {
         if (respMR.status === 403 || respMR.status === 401) {
          throw new Error(`Google Sheets từ chối truy cập (403). Hãy đảm bảo File đã được chia sẻ "Bất kỳ ai có link đều có thể xem". ID: ${mrSheetId}`);
        }
        throw new Error(`Lỗi export Google Sheets MR (${respMR.status}). ID: ${mrSheetId}`);
      }
      let arrayBufferMR: ArrayBuffer | null = await respMR.arrayBuffer();
      let dataMR: Uint8Array | null = new Uint8Array(arrayBufferMR);
      arrayBufferMR = null; // Clear immediately

      console.log(`Production API: Parsing workbook 2...`);
      let workbookMR: XLSX.WorkBook | null = XLSX.read(dataMR, { type: 'array', cellDates: true });
      dataMR = null; // Clear immediately

      console.log(`Production API: Processing data... Heap: ${Math.round(process.memoryUsage().heapUsed / 1024 / 1024)}MB`);
      
      if (!workbook || !workbookMR) {
        throw new Error("Lỗi đọc dữ liệu từ Google Sheets.");
      }
      
      const sheetName = 'CHITIEU_THANG';
      let worksheet = workbook.Sheets[sheetName];
      
      if (!worksheet) {
        console.warn(`Production API: Sheet "${sheetName}" not found. Falling back to the first available sheet.`);
        worksheet = workbook.Sheets[workbook.SheetNames[0]];
      }

      const mrSheetName = 'Số liệu sản xuất 2026';
      let wsMR = workbookMR.Sheets[mrSheetName];
      if (!wsMR) {
        console.warn(`Production API: Sheet "${mrSheetName}" not found. Trying the first sheet.`);
        wsMR = workbookMR.Sheets[workbookMR.SheetNames[0]];
      }

      if (!worksheet || !wsMR) {
        return res.status(404).json({ error: `Không tìm thấy dữ liệu trong file.` });
      }

      // 1. Fetch Yearly Data
      // Ialy: Cell C16 (Column C = 2, Row 16 = 15)
      const cellAddressIaly = 'C16';
      const cellIaly = worksheet[cellAddressIaly];
      let actualValueIaly = 0;
      if (cellIaly && cellIaly.v !== undefined) {
        actualValueIaly = typeof cellIaly.v === 'number' ? cellIaly.v : parseFloat(cellIaly.v);
      }

      // Ialy MR: Find the last non-empty row in column AP (index 41) of sheet 'Số liệu sản xuất 2026' (wsMR)
      let actualValueIalyMR = 0;
      const rangeMR = XLSX.utils.decode_range(wsMR['!ref'] || 'A1:AZ500');
      const colIdxAP = 41; // AP is index 41
      const colIdxAF = 31; // AF is index 31 (fallback)

      // Iterate backwards to find the last numeric value in column AP (or fallback AF)
      for (let r = rangeMR.e.r; r >= rangeMR.s.r; r--) {
        const cellAP = wsMR[XLSX.utils.encode_cell({ r, c: colIdxAP })];
        const cellAF = wsMR[XLSX.utils.encode_cell({ r, c: colIdxAF })];
        
        const cell = (cellAP && cellAP.v !== undefined && cellAP.v !== null && cellAP.v !== '') ? cellAP : cellAF;
        if (cell && cell.v !== undefined && cell.v !== null && cell.v !== '') {
          const val = typeof cell.v === 'number' ? cell.v : parseFloat(cell.v);
          if (!isNaN(val) && val > 0) {
            actualValueIalyMR = val;
            break;
          }
        }
      }

      console.log(`Production API: Ialy Actual (C16): ${actualValueIaly}, IalyMR Actual (Col AP/AF Last): ${actualValueIalyMR}`);

      // 2. Fetch Monthly Data (C4:F15 from CHITIEU_THANG)
      const monthlyIaly: { month: number; value: number }[] = [];
      const plantMonthlyData: any[] = [];
      
      for (let r = 4; r <= 15; r++) {
        const valIaly = worksheet[`C${r}`]?.v;
        const valIalyMR = worksheet[`D${r}`]?.v;
        const valPleikrong = worksheet[`E${r}`]?.v;
        const valSesan3 = worksheet[`F${r}`]?.v;

        const iIaly = typeof valIaly === 'number' ? valIaly : parseFloat(valIaly) || 0;
        const iIalyMR = typeof valIalyMR === 'number' ? valIalyMR : parseFloat(valIalyMR) || 0;
        const iPleikrong = typeof valPleikrong === 'number' ? valPleikrong : parseFloat(valPleikrong) || 0;
        const iSesan3 = typeof valSesan3 === 'number' ? valSesan3 : parseFloat(valSesan3) || 0;

        monthlyIaly.push({ month: r - 3, value: iIaly });
        plantMonthlyData.push({
          name: `Tháng ${r - 3}`,
          Pleikrong: iPleikrong,
          Ialy: iIaly,
          IalyMR: iIalyMR,
          Sesan3: iSesan3
        });
      }

      // 2.5 Fetch Monthly MR specific data from workbookMR (Column AE, index 30)
      const monthlyMR: { month: number; value: number }[] = [];
      const colIdxAE = 30; // AE is index 30
      // We need the last value of column AE for each month found in Column A
      const monthlyLastValuesMR: { [key: number]: number } = {};
      
      for (let r = rangeMR.s.r; r <= rangeMR.e.r; r++) {
        const dateCell = wsMR[XLSX.utils.encode_cell({ r, c: 0 })]; // Column A
        const valueCell = wsMR[XLSX.utils.encode_cell({ r, c: colIdxAE })]; // Column AE
        
        if (dateCell && dateCell.v && valueCell && valueCell.v !== undefined) {
          const d = (dateCell.v instanceof Date) ? dateCell.v : new Date(dateCell.v);
          if (d instanceof Date && !isNaN(d.getTime())) {
            const m = d.getMonth() + 1; // 1-12
            const val = typeof valueCell.v === 'number' ? valueCell.v : parseFloat(valueCell.v) || 0;
            // Since it's "tăng dần" (increasing) within the month, the latest row for that month has the total
            monthlyLastValuesMR[m] = val;
          }
        }
      }

      for (let m = 1; m <= 12; m++) {
        monthlyMR.push({
          month: m,
          value: monthlyLastValuesMR[m] || 0
        });
      }

      const PLAN_TOTAL_IALY = 2244667;
      const PLAN_TOTAL_IALY_MR = 1122334; // Updated from user request

      const dayOfMonth = targetDate.getDate();
      const monthIndex = targetDate.getMonth();
      const yearIndex = targetDate.getFullYear();

      // 3. Fetch Daily Machine Data (W, Y, AA, AC from SLSANXUAT)
      const dailyMachines: { name: string; value: number }[] = [
        { name: 'Tổ máy 1', value: 0 },
        { name: 'Tổ máy 2', value: 0 },
        { name: 'Tổ máy 3', value: 0 },
        { name: 'Tổ máy 4', value: 0 },
        { name: 'Tổ máy 5', value: 0 },
        { name: 'Tổ máy 6', value: 0 }
      ];

      const slSheet = workbook.Sheets['SLSANXUAT'];
      if (slSheet) {
        const range = XLSX.utils.decode_range(slSheet['!ref'] || 'A1:AZ100');
        let targetRow = -1;
        
        for (let r = range.s.r; r <= range.e.r; r++) {
          const dateCell = slSheet[XLSX.utils.encode_cell({ r, c: 1 })]; // Column B
          if (dateCell && dateCell.v) {
            const cellDate = (dateCell.v instanceof Date) ? dateCell.v : new Date(dateCell.v);
            if (cellDate instanceof Date && !isNaN(cellDate.getTime())) {
              if (cellDate.getDate() === dayOfMonth && cellDate.getMonth() === monthIndex && cellDate.getFullYear() === yearIndex) {
                targetRow = r;
                break;
              }
            }
          }
        }

        if (targetRow !== -1) {
          const cols = [22, 24, 26, 28]; // W, Y, AA, AC
          cols.forEach((colIdx, i) => {
            const cell = slSheet[XLSX.utils.encode_cell({ r: targetRow, c: colIdx })];
            if (cell && cell.v !== undefined) {
              dailyMachines[i].value = typeof cell.v === 'number' ? cell.v : parseFloat(cell.v) || 0;
            }
          });
        }
      }

      // Fetch Machine 5 (J, idx 9) and 6 (V, idx 21) from wsMR
      if (wsMR) {
        let mrTargetRow = -1;
        const rangeMR_Daily = XLSX.utils.decode_range(wsMR['!ref'] || 'A1:AZ500');
        for (let r = rangeMR_Daily.s.r; r <= rangeMR_Daily.e.r; r++) {
          const dateCell = wsMR[XLSX.utils.encode_cell({ r, c: 0 })]; // Column A
          if (dateCell && dateCell.v) {
            const d = (dateCell.v instanceof Date) ? dateCell.v : new Date(dateCell.v);
            if (d instanceof Date && !isNaN(d.getTime())) {
              if (d.getDate() === dayOfMonth && d.getMonth() === monthIndex && d.getFullYear() === yearIndex) {
                mrTargetRow = r;
                break;
              }
            }
          }
        }

        if (mrTargetRow !== -1) {
          // Machine 5 (J = 9), Machine 6 (V = 21)
          const colJ = wsMR[XLSX.utils.encode_cell({ r: mrTargetRow, c: 9 })];
          const colV = wsMR[XLSX.utils.encode_cell({ r: mrTargetRow, c: 21 })];
          
          if (colJ && colJ.v !== undefined) {
            dailyMachines[4].value = typeof colJ.v === 'number' ? colJ.v : parseFloat(colJ.v) || 0;
          }
          if (colV && colV.v !== undefined) {
            dailyMachines[5].value = typeof colV.v === 'number' ? colV.v : parseFloat(colV.v) || 0;
          }
          console.log(`Production API: Machines 5 & 6 found for ${targetDate.toLocaleDateString()} at row ${mrTargetRow + 1}`);
        }
      }

      res.json({
        plan: PLAN_TOTAL_IALY,
        actual: actualValueIaly,
        completedPercent: parseFloat(((actualValueIaly / PLAN_TOTAL_IALY) * 100).toFixed(2)),
        remainingPercent: parseFloat((100 - (actualValueIaly / PLAN_TOTAL_IALY) * 100).toFixed(2)),
        
        ialyMR: {
          plan: PLAN_TOTAL_IALY_MR,
          actual: actualValueIalyMR,
          completedPercent: parseFloat(((actualValueIalyMR / PLAN_TOTAL_IALY_MR) * 100).toFixed(2)),
          remainingPercent: parseFloat((100 - (actualValueIalyMR / PLAN_TOTAL_IALY_MR) * 100).toFixed(2))
        },

        monthly: monthlyIaly,
        monthlyMR: monthlyMR,
        plantMonthly: plantMonthlyData,
        dailyMachines: dailyMachines,
        dailyDate: `${targetDate.getDate()}/${targetDate.getMonth() + 1}/${targetDate.getFullYear()}`
      });
    } catch (error) {
      console.error('Production Data API Error:', error);
      const errorMessage = error instanceof Error ? error.message : String(error);
      res.status(500).json({ 
        error: "Google Sheet Sync Error", 
        message: errorMessage,
        technical: `Status: ${errorMessage.includes('403') ? 'PERMISSION_DENIED' : 'FETCH_FAILED'}`
      });
    }
  });

  // Dashboard Summary Data (Moved from client-side gviz to backend for reliability)
  // Thi đua cá nhân: gộp 2 nguồn hoạt động, mỗi dòng = +1 điểm trong tháng.
  //  1) Sổ theo dõi phong trào diệt chuột — cột B thời gian, cột C họ tên.
  //  2) Sổ tồn tại, điểm không phù hợp (4 sheet) — cột B thời gian, cột C người phát hiện.
  //  3) Điểm trừ −5: Hậu kiểm P-LCT, tab "Báo cáo tháng" — người có tên trong Bảng 3
  //     "Vi phạm PCT, LCT (PXVH)" của tháng đang chọn trên báo cáo; trừ 1 lần/tháng.
  app.get("/api/competition-data", async (req, res) => {
    res.set('Cache-Control', 'no-store');
    const v = Math.floor(Date.now() / 60000);
    const SOURCES = [
      { reason: 'Phong trào diệt chuột', url: `https://docs.google.com/spreadsheets/d/1CEhXovrkt7yW_5QDN5dVhh3Ua3vNYXYIuV0qNxqyFS4/gviz/tq?tqx=out:json&gid=1481368677&v=${v}` },
      ...['QUẢN LÝ HÀNH CHÍNH', 'THIẾT BỊ CÔNG TRÌNH', 'AN TOÀN VỆ SINH LAO ĐỘNG', 'TPM, KAIZEN'].map((cat) => ({
        reason: 'Phát hiện tồn tại, điểm không phù hợp',
        url: `https://docs.google.com/spreadsheets/d/1EVA37o8kSgi3Z86hwUQN5uyBtVwERDo3REO0xMtMqE0/gviz/tq?tqx=out:json&sheet=${encodeURIComponent(cat)}&v=${v}`,
      })),
    ];
    try {
      const parts = await Promise.all(SOURCES.map(async (src) => {
        try {
          const resp = await fetchWithTimeout(src.url);
          if (!resp.ok) return { ok: false, items: [] as any[] };
          const text = await resp.text();
          const match = text.match(/google\.visualization\.Query\.setResponse\((.*)\);/s);
          const rows = match ? JSON.parse(match[1])?.table?.rows || [] : [];
          const items = rows
            .map((r: any) => ({
              time: String(r.c?.[1]?.v ?? ''),
              name: String(r.c?.[2]?.v ?? '').trim().slice(0, 80),
              reason: src.reason,
            }))
            .filter((x: any) => x.time.startsWith('Date(') && x.name);
          return { ok: true, items };
        } catch {
          return { ok: false, items: [] as any[] };
        }
      }));
      // Điểm trừ từ hậu kiểm P-LCT: chỉ những tên có trong Bảng 3 "Vi phạm PCT, LCT (PXVH)"
      // của tab "Báo cáo tháng" (tháng lấy ở ô "Tháng" của báo cáo).
      const penalty = await (async () => {
        try {
          const resp = await fetchWithTimeout(`https://docs.google.com/spreadsheets/d/1G-lCDwCpmT1UdmhiCNOb7o-ZneZdQja2iREI8k8ahQA/export?format=csv&gid=2060393276&v=${v}`);
          if (!resp.ok) return { ok: false, items: [] as any[] };
          const wb = XLSX.read(await resp.text(), { type: 'string', raw: true });
          const grid: string[][] = XLSX.utils.sheet_to_json<any[]>(wb.Sheets[wb.SheetNames[0]], { header: 1, defval: '' })
            .map((r) => r.map((c) => String(c ?? '').trim()));
          const year = Number(grid[0]?.[0]?.match(/(20\d{2})/)?.[1]) || new Date().getFullYear();
          const monthRow = grid.find((r) => r[1] === 'Tháng');
          const month = Number(monthRow?.[2]);
          if (!(month >= 1 && month <= 12)) return { ok: true, items: [] as any[] };
          const start = grid.findIndex((r) => r[0] === 'Stt' && /Người/i.test(r[1] || ''));
          const items: any[] = [];
          const seen = new Set<string>();
          for (let i = start + 1; start >= 0 && i < grid.length; i++) {
            const r = grid[i];
            if (/^Tổng/i.test(r[0] || '') || /^Bảng/i.test(r[0] || '')) break;
            for (const raw of (r[1] || '').split(/[\n,;]+/)) {
              const name = raw.replace(/\s+/g, ' ').trim().slice(0, 80);
              if (!name || name === '/' || name.startsWith('#') || !/\p{L}/u.test(name)) continue;
              if (seen.has(name.toLowerCase())) continue;
              seen.add(name.toLowerCase());
              items.push({ time: `Date(${year},${month - 1},1)`, name, reason: 'Vi phạm PCT, LCT (báo cáo tháng)', points: -5 });
            }
          }
          return { ok: true, items };
        } catch {
          return { ok: false, items: [] as any[] };
        }
      })();
      const all = [...parts, penalty];
      if (!all.some((p) => p.ok)) return res.status(502).json({ error: 'Không đọc được sheet thi đua' });
      res.json({ items: all.flatMap((p) => p.items).slice(0, 10000), partial: all.some((p) => !p.ok) });
    } catch (error) {
      console.error('Competition API Error:', error);
      res.status(500).json({ error: 'Không đọc được sheet thi đua' });
    }
  });

  app.get("/api/dashboard-summary", async (req, res) => {
    res.set('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
    const sheetId = '1EVA37o8kSgi3Z86hwUQN5uyBtVwERDo3REO0xMtMqE0';
    const categories = ['QUẢN LÝ HÀNH CHÍNH', 'THIẾT BỊ CÔNG TRÌNH', 'AN TOÀN VỆ SINH LAO ĐỘNG', 'TPM, KAIZEN'];
    
    try {
      const results = await Promise.all(categories.map(async (cat) => {
        const url = `https://docs.google.com/spreadsheets/d/${sheetId}/gviz/tq?tqx=out:json&sheet=${encodeURIComponent(cat)}&v=${Math.floor(Date.now() / 60000)}`;
        const resp = await fetchWithTimeout(url);
        if (!resp.ok) return { name: cat, error: true, activities: [] };
        
        const text = await resp.text();
        const match = text.match(/google\.visualization\.Query\.setResponse\((.*)\);/);
        if (match) {
          const json = JSON.parse(match[1]);
          if (json.table && json.table.rows) {
            const rows = json.table.rows;
            const detected = rows.length;
            const processed = rows.filter((r: any) => r.c && r.c[11] && r.c[11].v).length;
            const processing = rows.filter((r: any) => r.c && (r.c[12] && r.c[12].v) && !(r.c[11] && r.c[11].v)).length;
            const pending = rows.filter((r: any) => r.c && !(r.c[12] && r.c[12].v) && !(r.c[11] && r.c[11].v)).length;
            
            const activities = rows.map((r: any, idx: number) => ({
              time: r.c && r.c[1] ? (r.c[1].f || String(r.c[1].v || 'N/A')) : 'N/A',
              rawTime: r.c && r.c[1] ? r.c[1].v : '',
              title: String(r.c && r.c[5] ? r.c[5].v : 'Không rõ'),
              location: String(r.c && r.c[6] ? r.c[6].v : 'N/A'),
              category: cat,
              row: idx + 2,
              isDone: !!(r.c && r.c[11] && r.c[11].v)
            }));

            return {
              name: cat,
              detected,
              processed,
              processing,
              pending,
              activities
            };
          }
        }
        return { name: cat, detected: 0, processed: 0, processing: 0, pending: 0, activities: [] };
      }));

      res.json(results);
    } catch (error) {
      console.error('Dashboard Summary API Error:', error);
      res.status(500).json({ error: "Failed to fetch summary data" });
    }
  });

  // Wastewater Treatment System API
  app.get("/api/wastewater-data", async (req, res) => {
    res.set('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
    res.set('Pragma', 'no-cache');
    res.set('Expires', '0');

    const queryDateStr = req.query.date as string;
    const queryMonth = parseInt(req.query.month as string) || (new Date().getMonth() + 1);
    const queryYear = parseInt(req.query.year as string) || new Date().getFullYear();

    let targetDate = new Date();
    targetDate.setDate(targetDate.getDate() - 1);
    if (queryDateStr) {
      const parts = queryDateStr.split('-');
      if (parts.length === 3) {
        targetDate = new Date(parseInt(parts[0]), parseInt(parts[1]) - 1, parseInt(parts[2]));
      }
    }

    const wwSheetId1 = '1TDCIf3RMXERyxdcaeKkngl6VuaWpKZo9'; // Ialy
    const wwSheetId2 = '1M85wpg9MAFtqdOZWGXJCcKpEIBi0bZ_p'; // MR & SH
    const wwLink1 = `https://docs.google.com/spreadsheets/d/${wwSheetId1}/export?format=xlsx&v=${Math.floor(Date.now() / 60000)}`;
    const wwLink2 = `https://docs.google.com/spreadsheets/d/${wwSheetId2}/export?format=xlsx&v=${Math.floor(Date.now() / 60000)}`;

    try {
      console.log(`Fetching Wastewater Sheet 1: ${wwSheetId1}...`);
      const resp1 = await fetchWithTimeout(wwLink1);
      if (!resp1.ok) {
         if (resp1.status === 403 || resp1.status === 401) {
          throw new Error(`Google Sheets từ chối truy cập (403). ID: ${wwSheetId1}`);
        }
        throw new Error(`Lỗi export Wastewater 1 (${resp1.status})`);
      }
      const data1 = new Uint8Array(await resp1.arrayBuffer());
      const workbook1 = XLSX.read(data1, { type: 'array', cellDates: true });

      console.log(`Fetching Wastewater Sheet 2: ${wwSheetId2}...`);
      const resp2 = await fetchWithTimeout(wwLink2);
      if (!resp2.ok) {
        if (resp2.status === 403 || resp2.status === 401) {
          throw new Error(`Google Sheets từ chối truy cập (403). ID: ${wwSheetId2}`);
        }
        throw new Error(`Lỗi export Wastewater 2 (${resp2.status})`);
      }
      const data2 = new Uint8Array(await resp2.arrayBuffer());
      const workbook2 = XLSX.read(data2, { type: 'array', cellDates: true });

      const queryYearStr = queryYear.toString();

      const findSheet = (wb: XLSX.WorkBook, keywords: string[]) => {
        const sheetNames = Object.keys(wb.Sheets);
        const matchWithYear = sheetNames.find(name => {
          const lowerName = name.trim().toLowerCase();
          return keywords.every(kw => lowerName.includes(kw.toLowerCase())) && lowerName.includes(queryYearStr);
        });
        if (matchWithYear) return matchWithYear;

        return sheetNames.find(name => {
          const lowerName = name.trim().toLowerCase();
          return keywords.every(kw => lowerName.includes(kw.toLowerCase()));
        });
      };

      const sheetNameSX1 = findSheet(workbook1, ['NT', 'Sản xuất']);
      const sheetNameSX2 = findSheet(workbook2, ['NT', 'Sản xuất']);
      const sheetNameSH2 = findSheet(workbook2, ['NT', 'Sinh hoạt']);

      const sheetSX_Ialy = sheetNameSX1 ? workbook1.Sheets[sheetNameSX1] : null;
      const sheetSX_MR = sheetNameSX2 ? workbook2.Sheets[sheetNameSX2] : null;
      const sheetSH = sheetNameSH2 ? workbook2.Sheets[sheetNameSH2] : null;

      if (!sheetSX_Ialy || !sheetSX_MR || !sheetSH) {
        throw new Error(`Không tìm thấy đủ các sheet nước thải cho năm ${queryYearStr}.`);
      }

      const cellToDate = (v: any) => {
        if (!v) return null;
        
        if (v instanceof Date) {
          // SheetJS date object (usually UTC-based). Extract components and create local midnight date.
          return new Date(v.getUTCFullYear(), v.getUTCMonth(), v.getUTCDate());
        }
        
        if (typeof v === 'number') {
          // Excel numeric date number. Convert to UTC date first, then to local midnight.
          const d = new Date((v - 25569) * 86400 * 1000);
          return new Date(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate());
        }
        
        if (typeof v === 'string') {
          const parts = v.split('/');
          if (parts.length === 3) {
            // "DD/MM/YYYY" format
            return new Date(parseInt(parts[2]), parseInt(parts[1]) - 1, parseInt(parts[0]));
          }
        }
        
        const d = new Date(v);
        return isNaN(d.getTime()) ? null : new Date(d.getFullYear(), d.getMonth(), d.getDate());
      };

      const extractData = (sheet: XLSX.WorkSheet, valueColIndex: number) => {
        const range = XLSX.utils.decode_range(sheet["!ref"] || "A1:Z2000");
        const results: { date: Date; value: number }[] = [];
        for (let r = 2; r <= range.e.r; r++) {
          const dateCell = sheet[XLSX.utils.encode_cell({ r, c: 1 })];
          const valCell = sheet[XLSX.utils.encode_cell({ r, c: valueColIndex })];
          
          if (dateCell && dateCell.v !== undefined && dateCell.v !== null && dateCell.v !== '') {
            const d = cellToDate(dateCell.v);
            if (d && !isNaN(d.getTime())) {
              let val = 0;
              if (valCell && valCell.v !== undefined && valCell.v !== null && valCell.v !== '') {
                if (typeof valCell.v === "number") {
                  val = valCell.v;
                } else {
                  const cleaned = String(valCell.v).replace(/,/g, '.').replace(/[^\d.-]/g, '');
                  val = parseFloat(cleaned);
                }
              }
              results.push({ date: d, value: isNaN(val) ? 0 : val });
            }
          }
        }
        return results;
      };

      const dataSX = extractData(sheetSX_Ialy, 5); // Column F - Ialy
      const dataSXMR = extractData(sheetSX_MR, 5); // Column F - Ialy MR
      const dataSH = extractData(sheetSH, 4); // Column E - Sinh hoạt

      // Shift dates by -1 day for Ialy MR and Domestic as requested
      // When spreadsheet says 25/04, it actually represents volume for 24/04
      dataSXMR.forEach(item => {
        item.date = new Date(item.date.getFullYear(), item.date.getMonth(), item.date.getDate() - 1);
      });
      dataSH.forEach(item => {
        item.date = new Date(item.date.getFullYear(), item.date.getMonth(), item.date.getDate() - 1);
      });

      const now = new Date();
      const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());

      const allDates = [...dataSX.map(i => i.date), ...dataSXMR.map(i => i.date), ...dataSH.map(i => i.date)]
        .filter(d => !isNaN(d.getTime()) && d < today) // Cap at today - 1
        .sort((a, b) => b.getTime() - a.getTime());
      
      const latestDateObserved = allDates.length > 0 ? allDates[0] : new Date(today.getTime() - 86400000);

      const isSameDay = (d1: Date, d2: Date) => 
        d1.getFullYear() === d2.getFullYear() && d1.getMonth() === d2.getMonth() && d1.getDate() === d2.getDate();

      // Days of target month
      const daily: any[] = [];
      const daysInMonth = new Date(queryYear, queryMonth, 0).getDate();
      for (let d = 1; d <= daysInMonth; d++) {
        const curDate = new Date(queryYear, queryMonth - 1, d);
        const sx = dataSX.find(i => isSameDay(i.date, curDate))?.value || 0;
        const sh = dataSH.find(i => isSameDay(i.date, curDate))?.value || 0;
        const sxmr = dataSXMR.find(i => isSameDay(i.date, curDate))?.value || 0;
        daily.push({ 
          date: `${d}/${queryMonth}`, 
          production: Math.round(sx * 100) / 100, 
          domestic: Math.round(sh * 100) / 100, 
          productionMR: Math.round(sxmr * 100) / 100 
        });
      }

      // Months of target year
      const monthly: any[] = [];
      for (let m = 1; m <= 12; m++) {
        const sxM = dataSX.filter(i => i.date.getFullYear() === queryYear && (i.date.getMonth() + 1) === m).reduce((a, c) => a + c.value, 0);
        const shM = dataSH.filter(i => i.date.getFullYear() === queryYear && (i.date.getMonth() + 1) === m).reduce((a, c) => a + c.value, 0);
        const sxmrM = dataSXMR.filter(i => i.date.getFullYear() === queryYear && (i.date.getMonth() + 1) === m).reduce((a, c) => a + c.value, 0);
        monthly.push({ 
          name: `Tháng ${m}`, 
          production: Math.round(sxM * 100) / 100, 
          domestic: Math.round(shM * 100) / 100, 
          productionMR: Math.round(sxmrM * 100) / 100 
        });
      }

      const yearlyTotal = {
        production: Math.round(dataSX.filter(i => i.date.getFullYear() === queryYear).reduce((a, c) => a + c.value, 0) * 100) / 100,
        domestic: Math.round(dataSH.filter(i => i.date.getFullYear() === queryYear).reduce((a, c) => a + c.value, 0) * 100) / 100,
        productionMR: Math.round(dataSXMR.filter(i => i.date.getFullYear() === queryYear).reduce((a, c) => a + c.value, 0) * 100) / 100
      };

      const finalTargetDate = queryDateStr ? targetDate : latestDateObserved;

      const selectedDateData = {
        production: Math.round((dataSX.find(i => isSameDay(i.date, finalTargetDate))?.value || 0) * 100) / 100,
        domestic: Math.round((dataSH.find(i => isSameDay(i.date, finalTargetDate))?.value || 0) * 100) / 100,
        productionMR: Math.round((dataSXMR.find(i => isSameDay(i.date, finalTargetDate))?.value || 0) * 100) / 100,
        date: `${finalTargetDate.getDate()}/${finalTargetDate.getMonth() + 1}/${finalTargetDate.getFullYear()}`
      };

      res.json({ daily, monthly, yearlyTotal, selectedDateData, latestDate: finalTargetDate.toISOString().split('T')[0] });
    } catch (error) {
      console.error('Wastewater API Error:', error);
      res.status(500).json({ error: error instanceof Error ? error.message : "Lỗi dữ liệu nước thải" });
    }
  });

  // Fetch targets and recurring tasks from Google Sheet
  app.get("/api/google-targets", async (req, res) => {
    res.set('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
    res.set('Pragma', 'no-cache');
    res.set('Expires', '0');

    // Primary and fallback Sheet IDs
    const primaryId = '1R06WN-zcdRRUk3Lb8zV6fSzsyEiAqY6GhBiKUnfG03k';
    const fallbackId = '1EVA37o8kSgi3Z86hwUQN5uyBtVwERDo3REO0xMtMqE0';
    
    const tryFetchSheet = async (id: string) => {
      console.log(`Fetching Google Targets Spreadsheet: ${id}...`);
      const exportLink = `https://docs.google.com/spreadsheets/d/${id}/export?format=xlsx&t=${Math.floor(Date.now() / 300000)}`; // Round to 5 mins
      
      const resp = await fetchWithTimeout(exportLink);
      if (!resp.ok) {
        throw new Error(`Google Sheet export failed for ${id}: status ${resp.status}`);
      }
      
      const arrayBuffer = await resp.arrayBuffer();
      const data = new Uint8Array(arrayBuffer);
      const workbook = XLSX.read(data, { type: 'array' });
      
      let allSheetTargets: any[] = [];
      
      workbook.SheetNames.forEach(name => {
        const worksheet = workbook.Sheets[name];
        const dataRows = XLSX.utils.sheet_to_json(worksheet, { header: 1 }) as any[][];
        if (dataRows.length < 2) return;

        // Find header row
        let headerRowIndex = -1;
        for (let i = 0; i < Math.min(15, dataRows.length); i++) {
          const row = dataRows[i];
          if (row && row.some(cell => {
            const s = String(cell || '').toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
            return s.includes('noi dung') || s.includes('ten cong viec') || s.includes('chi tieu');
          })) {
            headerRowIndex = i;
            break;
          }
        }

        if (headerRowIndex === -1) headerRowIndex = 0;

        const rawHeaders = dataRows[headerRowIndex].map(h => String(h || '').trim());
        const headers = rawHeaders.map(h => h.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/\s+/g, '').trim());
        const contentRows = dataRows.slice(headerRowIndex + 1);

        const mappedFromSheet = contentRows.map((row, index) => {
          if (!row || row.length === 0) return null;

          const findValByHeader = (keys: string[]) => {
            const idx = headers.findIndex(h => keys.some(s => {
              const cleanS = s.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/\s+/g, '').trim();
              return h.includes(cleanS) || cleanS.includes(h);
            }));
            return idx !== -1 ? row[idx] : null;
          };

          const nameVal = String(findValByHeader(['noidung', 'tencongviec', 'congviec', 'chitieu']) || row[0] || '');
          if (!nameVal || nameVal.length < 2) return null;

          let deadlineRaw = row[1];
          if (deadlineRaw === undefined || deadlineRaw === null || deadlineRaw === '') {
            deadlineRaw = findValByHeader(['thoigian', 'han', 'deadline', 'kethuc', 'hoanthanh']);
          }

          let deadlineStr = '';
          if (deadlineRaw) {
            if (typeof deadlineRaw === 'number') {
              const date = new Date(Math.round((deadlineRaw - 25569) * 86400 * 1000));
              deadlineStr = date.toISOString().split('T')[0];
            } else {
              deadlineStr = String(deadlineRaw);
            }
          }

          return {
            id: `gs-${id}-${name}-${index}`,
            name: nameVal,
            group: (findValByHeader(['nhom', 'phongban', 'ban', 'bophan']) || 'Vận hành') as any,
            unit: findValByHeader(['donvi', 'dv']) || '',
            plan: findValByHeader(['kehoach', 'chitieu', 'soluong', 'dinhmuc']) || '1',
            owner: findValByHeader(['nguoigiao', 'nguoiphutrach', 'giaoco', 'nguoithuchien']) || '',
            type: name.toLowerCase().includes('năm') ? 'yearly' : 'monthly',
            sourceSheet: name,
            note: `Sheet: ${name}. ${findValByHeader(['ghichu', 'luuy']) || ''}`,
            startDate: '',
            endDate: deadlineStr
          };
        }).filter(t => t !== null);

        allSheetTargets = [...allSheetTargets, ...mappedFromSheet];
      });
      
      return allSheetTargets;
    };

    try {
      let results;
      try {
        results = await tryFetchSheet(primaryId);
      } catch (primaryError) {
        console.warn(`Primary Targets Sheet fetch failed, trying fallback...`, primaryError);
        results = await tryFetchSheet(fallbackId);
      }
      res.json(results);
    } catch (error) {
      console.error('Google Targets API Error:', error);
      res.status(500).json({ 
        error: error instanceof Error ? error.message : "Lỗi tải chỉ tiêu từ Google Sheets",
        hint: "Vui lòng kiểm tra quyền truy cập của Google Sheet (Bất kỳ ai có link đều có thể xem)."
      });
    }
  });

  // Google Sheet Edit Notification Webhook (Option 1)
  // SSO sang ltc.pxvhialy.vn: lay token mot lan roi tra ve URL dich.
  // Secret giu o server, khong lo ra frontend.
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

  app.post("/api/notify-sheet-change", async (req, res) => {
    const record: any = {
      timestamp: new Date().toISOString(),
      body: req.body,
      status: "pending"
    };
    webhookHistory.unshift(record);
    if (webhookHistory.length > 50) webhookHistory.pop();

    try {
      const { sheetName, sheetId, range, user, changeType, details } = req.body;
      
      if (!sheetName) {
        record.status = "error: missing sheetName";
        return res.status(400).json({ error: "Missing required parameters: sheetName" });
      }

      console.log(`[Google Sheet Webhook] Received update from ${sheetName} (ID: ${sheetId}) by ${user || "system"}`);

      // Dữ liệu đã chuyển sang Supabase; webhook chỉ ghi nhận sự kiện vào lịch sử
      // trong bộ nhớ (dùng cho /api/webhook-debug). Không còn ghi vào Firestore.
      record.status = "success";
      record.detail = `Sheet "${sheetName}" ${range ? `(vùng ${range})` : ""} — ${changeType || "Sửa đổi"} bởi ${user || "Google Sheets"}`;
      return res.json({ success: true });
    } catch (err: any) {
      console.error("Error processing Sheet change notification:", err);
      lastWebhookError = err.message || String(err);
      record.status = "error: " + err.message;
      return res.status(500).json({ error: "Internal server error: " + err.message });
    }
  });

  app.get("/api/webhook-debug", (req, res) => {
    res.json({
      dbInitialized: false,
      backend: "supabase",
      lastError: lastWebhookError,
      history: webhookHistory
    });
  });

  // Fetch Audit Data from Spreadsheet 1G-lCDwCpmT1UdmhiCNOb7o-ZneZdQja2iREI8k8ahQA
  app.get("/api/audit-data", async (req, res) => {
    const { month, year } = req.query;
    
    const googleSheetId = '1G-lCDwCpmT1UdmhiCNOb7o-ZneZdQja2iREI8k8ahQA';
    const exportLink = `https://docs.google.com/spreadsheets/d/${googleSheetId}/export?format=xlsx&t=${Math.floor(Date.now() / 300000)}`;
    
    try {
      const resp = await fetchWithTimeout(exportLink);
      if (!resp.ok) throw new Error(`Audit Sheet export failed: ${resp.status}`);
      const arrayBuffer = await resp.arrayBuffer();
      const data = new Uint8Array(arrayBuffer);
      const workbook = XLSX.read(data, { type: 'array' });

      // 1. Try to read from "Báo cáo tháng" to see which month is currently being viewed there
      const summarySheetName = "Báo cáo tháng";
      const summaryWorksheet = workbook.Sheets[summarySheetName];
      let summaryMonthInSheet = -1;
      let summaryYearInSheet = -1;

      if (summaryWorksheet) {
        const summaryRaw = XLSX.utils.sheet_to_json(summaryWorksheet, { header: 1 }) as any[][];
        // Based on screenshot, cell C2 (row index 1, col index 2) has the month
        if (summaryRaw[1] && summaryRaw[1][2]) {
          summaryMonthInSheet = parseInt(String(summaryRaw[1][2]));
        }
        // Year usually in title "năm 2026"
        if (summaryRaw[0] && summaryRaw[0][0]) {
          const title = String(summaryRaw[0][0]);
          const yearMatch = title.match(/năm\s+(\d{4})/i);
          if (yearMatch) summaryYearInSheet = parseInt(yearMatch[1]);
        }
      }

      // Determine targets: Request params > Sheet summary > Current date
      const targetMonth = month ? parseInt(month as string) : (summaryMonthInSheet !== -1 ? summaryMonthInSheet : new Date().getMonth() + 1);
      const targetYear = year ? parseInt(year as string) : (summaryYearInSheet !== -1 ? summaryYearInSheet : new Date().getFullYear());

      console.log(`Fetching Audit Data for ${targetMonth}/${targetYear}...`);

      // 2. Try to parse "Dữ liệu" sheet for dynamic month/year filtering
      const dataSheetName = workbook.SheetNames.find(n => {
        const cleanName = n.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
        return cleanName.includes('du lieu') || cleanName.includes('data') || cleanName.includes('log') || cleanName.includes('chi tiet');
      }) || workbook.SheetNames[0]; // Fallback to first sheet if nothing matches
      
      const violationsMap: Record<string, { pct: number, lct: number }> = {};
      const auditStats = {
        pct: { total: 0, fail: 0, pass: 0, notDone: 0 },
        lct: { total: 0, fail: 0, pass: 0, notDone: 0 },
        plct: { total: 0, fail: 0, pass: 0, notDone: 0 }
      };

      let filteredCount = 0;
      let totalRowsScanned = 0;
      let headerRowIndex = -1;
      let dataRowsRaw: any[][] = [];

      if (dataSheetName) {
        const dataWorksheet = workbook.Sheets[dataSheetName];
        dataRowsRaw = XLSX.utils.sheet_to_json(dataWorksheet, { header: 1 }) as any[][];
        
        // Find header row (more broadly)
        for(let i=0; i < Math.min(30, dataRowsRaw.length); i++) {
          const row = dataRowsRaw[i];
          if (!row) continue;
          
          let matches = 0;
          const keywords = ['ngay', 'date', 'thoi gian', 'loai', 'ket qua', 'nguoi', 'nhan vien'];
          
          row.forEach(cell => {
            const s = String(cell || '').toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
            if (keywords.some(k => s.includes(k))) matches++;
          });

          // A header row usually has multiple relevant columns
          if (matches >= 2) {
            headerRowIndex = i;
            break;
          }
        }

        if (headerRowIndex !== -1) {
          const headers = dataRowsRaw[headerRowIndex].map(h => String(h || '').trim());
          const rows = dataRowsRaw.slice(headerRowIndex + 1);
          totalRowsScanned = rows.length;

          rows.forEach(row => {
            if (!row || row.length === 0) return;

            const findVal = (keys: string[]) => {
              const idx = headers.findIndex(h => keys.some(s => {
                if (!h || !s) return false;
                const cleanH = String(h).toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/\s+/g, '').trim();
                const cleanS = String(s).toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/\s+/g, '').trim();
                return cleanH.includes(cleanS) || cleanS.includes(cleanH);
              }));
              return idx !== -1 ? row[idx] : null;
            };

            const dateVal = findVal(['Ngày', 'Ngay', 'Date', 'Thoi gian', 'Deadline', 'Thang', 'Month']);
            if (!dateVal || dateVal === 0) return;

            let rowDate: Date;
            if (typeof dateVal === 'number') {
              // Excel serial date or just a month number
              if (dateVal <= 12) {
                // Assuming it's just a month number, use current year
                rowDate = new Date(targetYear, dateVal - 1, 1);
              } else {
                rowDate = new Date(Math.round((dateVal - 25569) * 86400 * 1000));
              }
            } else {
              const dateStr = String(dateVal).trim().toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
              if (dateStr === '') return;

              const monthMatch = dateStr.match(/thang\s*(\d{1,2})/i);
              if (monthMatch) {
                rowDate = new Date(targetYear, parseInt(monthMatch[1]) - 1, 1);
              } else if (dateStr.includes('/')) {
                const parts = dateStr.split('/');
                if (parts.length === 3) {
                  let y = parseInt(parts[2]);
                  if (y < 100) y += 2000;
                  rowDate = new Date(y, parseInt(parts[1]) - 1, parseInt(parts[0]));
                }
                else if (parts.length === 2) rowDate = new Date(targetYear, parseInt(parts[1]) - 1, parseInt(parts[0]));
                else rowDate = new Date(dateStr);
              } else if (dateStr.includes('-')) {
                const parts = dateStr.split('-');
                if (parts.length === 3) {
                  let y = parseInt(parts[0]);
                  if (y < 100) y += 2000;
                  rowDate = new Date(y, parseInt(parts[1]) - 1, parseInt(parts[2]));
                }
                else rowDate = new Date(dateStr);
              } else if (!isNaN(parseInt(dateStr)) && parseInt(dateStr) <= 12) {
                rowDate = new Date(targetYear, parseInt(dateStr) - 1, 1);
              } else {
                rowDate = new Date(dateStr);
              }
            }

            if (isNaN(rowDate.getTime())) return;

            if (rowDate.getMonth() + 1 !== targetMonth || rowDate.getFullYear() !== targetYear) return;

            filteredCount++;

            const loai = String(findVal(['Loai', 'Phan loai', 'Type', 'Category']) || '').toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
            const ketQua = String(findVal(['Ket qua', 'Danh gia', 'Xep loai', 'Status', 'Result']) || '').toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
            const nguoiViPham = findVal(['Nguoi vi pham', 'Nhan vien', 'Ho ten', 'Ten', 'Name', 'Full name']);

            const isPass = ketQua.includes('dat') || ketQua.includes('tot') || ketQua.includes('pass') || ketQua.includes('ok') || ketQua.includes('vuot');
            const isFail = ketQua.includes('khong phu hop') || ketQua.includes('vi pham') || ketQua.includes('loi') || ketQua.includes('fail') || ketQua.includes('khong dat') || ketQua.includes('chua phu hop');
            
            const updateStat = (stat: any) => {
              stat.total++;
              if (isPass) stat.pass++;
              else if (isFail) stat.fail++;
              else stat.notDone++;
            };

            if (loai.includes('pct')) updateStat(auditStats.pct);
            else if (loai.includes('lct')) updateStat(auditStats.lct);
            
            updateStat(auditStats.plct); 

            if (isFail && nguoiViPham) {
              const name = String(nguoiViPham).trim();
              if (name && name !== '0' && name !== '') {
                if (!violationsMap[name]) violationsMap[name] = { pct: 0, lct: 0 };
                if (loai.includes('pct')) violationsMap[name].pct++;
                if (loai.includes('lct')) violationsMap[name].lct++;
              }
            }
          });
        }
      }

      // 3. Fallback to summary sheet if looking at the main active month
      if (filteredCount === 0 && summaryWorksheet && targetMonth === summaryMonthInSheet && (summaryYearInSheet === -1 || targetYear === summaryYearInSheet)) {
        const rawData = XLSX.utils.sheet_to_json(summaryWorksheet, { header: 1 }) as any[][];
        let inViolationTable = false;
        let inStatsTable = false;

        rawData.forEach(row => {
          if (!row || row.length === 0) return;
          const firstCell = String(row[0] || '').toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
          const secondCell = String(row[1] || '').toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
          
          if (secondCell.includes('vi pham pct')) inViolationTable = true;
          if (firstCell.includes('so pct, lct da kiem tra')) inStatsTable = true;

          if (inViolationTable && row[1]) {
            const rowLabel = String(row[1]).normalize("NFD").replace(/[\u0300-\u036f]/g, "");
            if (!rowLabel.includes('Nguoi') && !rowLabel.includes('Tong') && !rowLabel.includes('vi pham')) {
               violationsMap[String(row[1])] = { pct: Number(row[2]) || 0, lct: Number(row[3]) || 0 };
            }
          }
          if (inViolationTable && secondCell.includes('tong')) inViolationTable = false;

          if (inStatsTable && row[0]) {
            const label = String(row[0]).toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
            const stats = { total: Number(row[1]) || 0, notDone: Number(row[2]) || 0, pass: Number(row[3]) || 0, fail: Number(row[4]) || 0 };
            
            if (label.includes('p-lct') || label.includes('plct')) auditStats.plct = stats;
            else if (label.includes('pct')) auditStats.pct = stats;
            else if (label.includes('lct')) auditStats.lct = stats;
          }
        });
        filteredCount = auditStats.plct.total;
      }

      const violations = Object.entries(violationsMap).map(([name, counts]) => ({
        name, ...counts
      })).sort((a, b) => (b.pct + b.lct) - (a.pct + a.lct));

      res.json({ 
        violations, 
        auditStats, 
        meta: { 
          month: targetMonth, 
          year: targetYear, 
          count: filteredCount, 
          sheetUsed: dataSheetName,
          scanned: totalRowsScanned,
          summaryMonth: summaryMonthInSheet,
          sheetNames: workbook.SheetNames,
          headersFound: headerRowIndex !== -1 ? dataRowsRaw[headerRowIndex] : null
        } 
      });
    } catch (error) {
      console.error('Audit Data API Error:', error);
      res.status(500).json({ error: "Lỗi tải dữ liệu hậu kiểm: " + (error instanceof Error ? error.message : "") });
    }
  });

async function bootstrap() {
  // Vite middleware for development
  if (process.env.NODE_ENV !== "production" && !process.env.VERCEL) {
    const { createServer: createViteServer } = await import("vite");
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else if (process.env.NODE_ENV === "production" || process.env.VERCEL) {
    const distPath = path.join(process.cwd(), "dist");
    app.use(express.static(distPath));
    app.get("*", (req, res) => {
      res.sendFile(path.join(distPath, "index.html"));
    });
  }

  if (process.env.NODE_ENV !== "production" || !process.env.VERCEL) {
    app.listen(PORT, "0.0.0.0", () => {
      console.log(`Server running on http://localhost:${PORT}`);
    });
  }
}

bootstrap();

export default app;
