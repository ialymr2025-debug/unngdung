// Hậu kiểm phiếu công tác / lệnh công tác (P-LCT).
import type { Express } from 'express';
import * as XLSX from 'xlsx';
import { fetchWithTimeout } from '../http.js';

export function registerAuditRoutes(app: Express) {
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
}
