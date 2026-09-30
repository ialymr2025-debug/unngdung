// Hệ thống xử lý nước thải: số liệu ngày/tháng từ Google Sheets.
import type { Express } from 'express';
import * as XLSX from 'xlsx';
import { fetchWithTimeout } from '../http.js';

export function registerWastewaterRoutes(app: Express) {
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
}
