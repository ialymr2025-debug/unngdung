// Sản lượng Ialy / Ialy mở rộng: đọc 2 file Google Sheets (xuất xlsx).
import type { Express } from 'express';
import * as XLSX from 'xlsx';
import { cachedJson, fetchWithTimeout } from '../http.js';
import { vnYesterday } from '../time.js';
import { loadDays } from './selfUse.js';
import { loadRunHours } from './runHours.js';

export function registerProductionRoutes(app: Express) {
  // GET /api/machines-range?from=YYYY-MM-DD&to=YYYY-MM-DD → sản lượng + số giờ phát/chạy bù từng tổ máy cộng dồn trong khoảng
  app.get('/api/machines-range', async (req, res) => {
    res.set('Cache-Control', 'no-store');
    const RE = /^\d{4}-\d{2}-\d{2}$/;
    let from = String(req.query.from || ''), to = String(req.query.to || '');
    if (!RE.test(from) || !RE.test(to)) return res.status(400).json({ error: 'Ngày không hợp lệ' });
    if (from > to) [from, to] = [to, from];
    try {
      const r1 = (v: number) => Math.round(v * 10) / 10;
      const rows = [1, 2, 3, 4, 5, 6].map((n) => ({ name: `Tổ máy ${n}`, value: 0, genHours: 0, syncHours: 0 }));
      const days = await loadDays().catch(() => []);
      let lastDay = '';
      for (const d of days) if (d.date >= from && d.date <= to) { d.units.forEach((u, i) => { rows[i].value += u; }); if (d.date > lastDay) lastDay = d.date; }
      const hours = await loadRunHours().catch(() => new Map());
      for (const [date, hs] of hours) if (date >= from && date <= to) hs.forEach((h: { gen: number; sync: number }, i: number) => { rows[i].genHours += h.gen; rows[i].syncHours += h.sync; });
      res.json({ from, to, lastDay: lastDay || null, machines: rows.map((r) => ({ ...r, value: r1(r.value), genHours: r1(r.genHours), syncHours: r1(r.syncHours) })) });
    } catch (e) {
      console.error('[machines-range]', e);
      res.status(502).json({ error: 'Không đọc được số liệu tổ máy' });
    }
  });

  // Nhớ tạm 15 phút: số liệu sản lượng cập nhật mỗi ngày một lần
  app.get("/api/production-data", cachedJson(15 * 60_000, async (req, res) => {
    // Disable caching for this endpoint to ensure latest data on every F5
    res.set('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
    res.set('Pragma', 'no-cache');
    res.set('Expires', '0');

    console.log(`[${new Date().toISOString()}] Production API: Request received. Memory usage: ${Math.round(process.memoryUsage().heapUsed / 1024 / 1024)}MB`);

    // Handle optional date from query params (format: YYYY-MM-DD)
    const queryDateStr = req.query.date as string;
    let targetDate = vnYesterday(); // mặc định: hôm qua theo giờ Việt Nam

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

      // 2.5 Sản lượng tháng Ialy MR = cộng cột AN "Tính sản lượng — Ngày" (index 39) theo tháng
      // của sheet 'Số liệu sản xuất 2026'. Cột AO (lũy kế tháng) không reset đều đặn nên không dùng;
      // tổng AN cả năm khớp cột AP (sản lượng năm). (Trước đây đọc nhầm cột AE "P Nhận".)
      const monthlyMR: { month: number; value: number }[] = [];
      const COL_MR_DAY = 39; // AN
      const monthlySumMR: { [key: number]: number } = {};
      for (let r = rangeMR.s.r; r <= rangeMR.e.r; r++) {
        const dateCell = wsMR[XLSX.utils.encode_cell({ r, c: 0 })];
        const valueCell = wsMR[XLSX.utils.encode_cell({ r, c: COL_MR_DAY })];
        if (!dateCell?.v || valueCell?.v === undefined) continue;
        const d = (dateCell.v instanceof Date) ? dateCell.v : new Date(dateCell.v);
        if (isNaN(d.getTime())) continue;
        const val = typeof valueCell.v === 'number' ? valueCell.v : parseFloat(valueCell.v);
        if (!Number.isFinite(val)) continue;
        const m = d.getMonth() + 1;
        monthlySumMR[m] = (monthlySumMR[m] || 0) + val;
      }
      for (let m = 1; m <= 12; m++) {
        monthlyMR.push({ month: m, value: Math.round((monthlySumMR[m] || 0) * 10) / 10 });
      }

      const PLAN_TOTAL_IALY = 2244667;
      const PLAN_TOTAL_IALY_MR = 1122334; // Updated from user request

      const dayOfMonth = targetDate.getDate();
      const monthIndex = targetDate.getMonth();
      const yearIndex = targetDate.getFullYear();

      // 3. Fetch Daily Machine Data (W, Y, AA, AC from SLSANXUAT)
      const dailyMachines: { name: string; value: number; genHours?: number; syncHours?: number }[] = [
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
      let dailyMRTotal: number | undefined;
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
          // Sản lượng ngày cả nhà máy MR: cột AN (index 39); trống thì cộng H5 + H6.
          const colAN = wsMR[XLSX.utils.encode_cell({ r: mrTargetRow, c: 39 })];
          const an = typeof colAN?.v === 'number' ? colAN.v : parseFloat(colAN?.v);
          if (Number.isFinite(an)) dailyMRTotal = an;
        }
      }

      const round1 = (v: number) => Math.round(v * 10) / 10;
      const dailyPlants = {
        ialy: round1(dailyMachines.slice(0, 4).reduce((a, m) => a + m.value, 0)),
        ialyMR: round1(dailyMRTotal ?? dailyMachines[4].value + dailyMachines[5].value),
      };

      // Ưu tiên file "Sản lượng.xlsx" (OneDrive EVN, xuất từ PMIS): sản lượng năm, tháng, ngày và từng tổ máy.
      // Cột G = Ialy cả NM, K = IaMR cả NM, C–F = H1–H4, I–J = H5–H6. Lỗi đọc file → giữ số liệu Google Sheets.
      try {
        const days = (await loadDays()).filter((d) => d.date.startsWith(`${yearIndex}-`));
        if (days.length) {
          actualValueIaly = round1(days.reduce((a, d) => a + d.genIaly, 0));
          actualValueIalyMR = round1(days.reduce((a, d) => a + d.genMR, 0));
          for (let m = 1; m <= 12; m++) {
            const ds = days.filter((d) => +d.date.slice(5, 7) === m);
            monthlyIaly[m - 1].value = round1(ds.reduce((a, d) => a + d.genIaly, 0));
            monthlyMR[m - 1].value = round1(ds.reduce((a, d) => a + d.genMR, 0));
            plantMonthlyData[m - 1].Ialy = monthlyIaly[m - 1].value;
            plantMonthlyData[m - 1].IalyMR = monthlyMR[m - 1].value;
          }
          const key = `${yearIndex}-${String(monthIndex + 1).padStart(2, '0')}-${String(dayOfMonth).padStart(2, '0')}`;
          const day = days.find((d) => d.date === key);
          dailyMachines.forEach((m, i) => { m.value = day ? round1(day.units[i]) : 0; });
          dailyPlants.ialy = day ? round1(day.genIaly) : 0;
          dailyPlants.ialyMR = day ? round1(day.genMR) : 0;
        }
      } catch (e) {
        console.warn('Production API: không đọc được Sản lượng.xlsx, dùng Google Sheets.', e);
      }

      // Số giờ phát / chạy bù từng tổ máy trong ngày (file "số giờ vận hành.xlsx"); lỗi đọc file thì bỏ qua.
      try {
        const key = `${yearIndex}-${String(monthIndex + 1).padStart(2, '0')}-${String(dayOfMonth).padStart(2, '0')}`;
        const hours = (await loadRunHours()).get(key);
        if (hours) dailyMachines.forEach((m, i) => { m.genHours = hours[i].gen; m.syncHours = hours[i].sync; });
      } catch (e) {
        console.warn('Production API: không đọc được số giờ vận hành.xlsx.', e);
      }

      // Lũy kế từng tổ máy từ đầu tháng / đầu năm đến ngày đang chọn (sản lượng + số giờ).
      const key = `${yearIndex}-${String(monthIndex + 1).padStart(2, '0')}-${String(dayOfMonth).padStart(2, '0')}`;
      const sumMachines = async (from: string) => {
        const rows = dailyMachines.map((m) => ({ name: m.name, value: 0, genHours: 0, syncHours: 0 }));
        const days = await loadDays().catch(() => []);
        for (const d of days) if (d.date >= from && d.date <= key) d.units.forEach((u, i) => { rows[i].value += u; });
        const hours = await loadRunHours().catch(() => new Map());
        for (const [date, hs] of hours) if (date >= from && date <= key) hs.forEach((h: { gen: number; sync: number }, i: number) => { rows[i].genHours += h.gen; rows[i].syncHours += h.sync; });
        return rows.map((r) => ({ ...r, value: round1(r.value), genHours: round1(r.genHours), syncHours: round1(r.syncHours) }));
      };
      const monthMachines = await sumMachines(key.slice(0, 8) + '01');
      const yearMachines = await sumMachines(key.slice(0, 5) + '01-01');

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
        monthMachines,
        yearMachines,
        dailyPlants,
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
  }));
}
