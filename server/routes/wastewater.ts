// Hệ thống xử lý nước thải: số liệu ngày/tháng từ sổ theo dõi trên OneDrive EVN (Ialy và Ialy MR).
import type { Express } from 'express';
import * as XLSX from 'xlsx';
import { cachedJson, fetchWithTimeout } from '../http.js';
import { downloadOneDriveFile, downloadSharedFile } from './onedrive.js';
import { vnToday, vnYesterday } from '../time.js';

// Sổ nước thải sản xuất Ialy nằm trên OneDrive (tài khoản đã kết nối ở mục Tải lên OneDrive).
// Lỗi/chưa kết nối thì dùng lại Google Sheet cũ (chỉ có số tới 9/7/2026).
const IALY_ONEDRIVE_FILE = {
  name: '0. Sổ theo dõi hệ thống xử lý nước thải NMTĐ IALY.xlsx', // trước đây có chữ "sản xuất" trong tên
  sourceDocId: '9D81933C-5E8B-4CB9-9449-DCF312C31E97',
  folderPath: '41. Dung Chung VHIALY/0. Thu muc App dung chung/3. An toàn/2. Công tác môi trường/1. Ialy/4. Sổ theo dõi',
  // Link chia sẻ: dùng khi file bị đổi tên / chuyển thư mục mà đọc theo đường dẫn và dò tìm đều không thấy
  shareUrl: 'https://cmsihn-my.sharepoint.com/:x:/r/personal/phongdt_ialy_evn_com_vn/_layouts/15/Doc.aspx?sourcedoc=%7B9D81933C-5E8B-4CB9-9449-DCF312C31E97%7D&file=0.%20S%E1%BB%95%20theo%20d%C3%B5i%20h%E1%BB%87%20th%E1%BB%91ng%20x%E1%BB%AD%20l%C3%BD%20n%C6%B0%E1%BB%9Bc%20th%E1%BA%A3i%20NMT%C4%90%20IALY.xlsx&action=default&mobileredirect=true&share=cQo8k4Gdi165TJRJ3PMSwx6XEgUDxhTaLWtA-gO3DgSY8luK-w',
};

// Sổ nước thải Ialy MR (sheet "NT SẢN XUẤT", "NT SINH HOẠT") trên OneDrive, đọc theo link chia sẻ.
// Lỗi/không có quyền thì dùng lại Google Sheet cũ.
const IMR_ONEDRIVE_FILE = {
  name: 'Sổ theo dõi hệ thống xử lý nước thải IMR.xlsx',
  sourceDocId: 'E6DAEE53-C820-4CDE-8D7A-BD424EEA015E',
  shareUrl: 'https://cmsihn-my.sharepoint.com/:x:/r/personal/phongdt_ialy_evn_com_vn/_layouts/15/Doc.aspx?sourcedoc=%7BE6DAEE53-C820-4CDE-8D7A-BD424EEA015E%7D&file=S%E1%BB%95%20theo%20d%C3%B5i%20h%E1%BB%87%20th%E1%BB%91ng%20x%E1%BB%AD%20l%C3%BD%20n%C6%B0%E1%BB%9Bc%20th%E1%BA%A3i%20IMR.xlsx&action=default&mobileredirect=true&share=cQpT7trmIMjeTI16vUJO6gFeEgUDjC4wGUKYyT_AK8nuSguc0g',
};

type Book = { wb: XLSX.WorkBook; source: 'onedrive' | 'google'; error?: string };
/** Đọc sổ trên OneDrive; không được thì đọc Google Sheet cũ và ghi lại lý do. */
async function readBook(label: string, fromOneDrive: () => Promise<ArrayBuffer>, googleId: string): Promise<Book> {
  const parse = (buf: ArrayBuffer) => XLSX.read(new Uint8Array(buf), { type: 'array', cellDates: true });
  try {
    return { wb: parse(await fromOneDrive()), source: 'onedrive' };
  } catch (e) {
    const error = (e instanceof Error ? e.message : String(e)).slice(0, 300);
    console.warn(`[wastewater] không đọc được sổ ${label} trên OneDrive, dùng Google Sheet:`, error);
    const r = await fetchWithTimeout(`https://docs.google.com/spreadsheets/d/${googleId}/export?format=xlsx&v=${Math.floor(Date.now() / 60000)}`);
    if (!r.ok) throw new Error(`Không đọc được sổ nước thải ${label} (OneDrive: ${error}; Google Sheet: lỗi ${r.status})`);
    return { wb: parse(await r.arrayBuffer()), source: 'google', error };
  }
}

// Giới hạn lưu lượng xả thải cho phép (m³/ngày); vượt thì cảnh báo trên biểu đồ.
export const WASTEWATER_LIMITS = { production: 600, productionMR: 270, domestic: 3 };

export function registerWastewaterRoutes(app: Express) {
  // Nhớ tạm 15 phút: sổ nước thải ghi mỗi ngày
  app.get("/api/wastewater-data", cachedJson(15 * 60_000, async (req, res) => {
    res.set('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
    res.set('Pragma', 'no-cache');
    res.set('Expires', '0');

    const queryDateStr = req.query.date as string;
    const queryMonth = parseInt(req.query.month as string) || (vnToday().getMonth() + 1);
    const queryYear = parseInt(req.query.year as string) || vnToday().getFullYear();
    // Ngưỡng từ trang Quản trị (?lim=sx,sxMR,sh); giá trị không hợp lệ thì dùng mặc định.
    const limParts = String(req.query.lim || '').split(',').map(Number);
    const okLim = (v: number) => Number.isFinite(v) && v > 0 && v < 1e7;
    const LIMITS = {
      production: okLim(limParts[0]) ? limParts[0] : WASTEWATER_LIMITS.production,
      productionMR: okLim(limParts[1]) ? limParts[1] : WASTEWATER_LIMITS.productionMR,
      domestic: okLim(limParts[2]) ? limParts[2] : WASTEWATER_LIMITS.domestic,
    };

    let targetDate = vnYesterday();
    if (queryDateStr) {
      const parts = queryDateStr.split('-');
      if (parts.length === 3) {
        targetDate = new Date(parseInt(parts[0]), parseInt(parts[1]) - 1, parseInt(parts[2]));
      }
    }

    const wwSheetId1 = '1TDCIf3RMXERyxdcaeKkngl6VuaWpKZo9'; // Ialy
    const wwSheetId2 = '1M85wpg9MAFtqdOZWGXJCcKpEIBi0bZ_p'; // MR & SH

    try {
      const [ialyBook, mrBook] = await Promise.all([
        readBook('Ialy', () => downloadOneDriveFile(IALY_ONEDRIVE_FILE.name, IALY_ONEDRIVE_FILE.sourceDocId, IALY_ONEDRIVE_FILE.folderPath)
          .catch((e) => downloadSharedFile(IALY_ONEDRIVE_FILE.shareUrl).catch(() => { throw e; })), wwSheetId1),
        // Không biết thư mục nên đọc theo link chia sẻ trước, không được mới dò tìm theo tên
        readBook('Ialy MR', () => downloadSharedFile(IMR_ONEDRIVE_FILE.shareUrl)
          .catch((e) => downloadOneDriveFile(IMR_ONEDRIVE_FILE.name, IMR_ONEDRIVE_FILE.sourceDocId).catch(() => { throw e; })), wwSheetId2),
      ]);
      const workbook1 = ialyBook.wb, workbook2 = mrBook.wb;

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

      // Sổ cũ (không có chữ TNMT) và sổ mới theo mẫu TNMT của Ialy MR.
      const findOldSheet = (wb: XLSX.WorkBook, keywords: string[]) => {
        const sub: XLSX.WorkBook = { ...wb, Sheets: Object.fromEntries(Object.entries(wb.Sheets).filter(([n]) => !/tnmt/i.test(n))) };
        return findSheet(sub, keywords);
      };
      const findTnmtSheet = (wb: XLSX.WorkBook, keyword: string) =>
        Object.keys(wb.Sheets).find((n) => {
          const l = n.toLowerCase();
          return l.includes('tnmt') && l.includes(keyword) && l.includes(queryYearStr);
        });

      // Sheet theo mẫu TNMT nhận ra qua tiêu đề cột A "Ngày/ thời gian" / "Ngày/Ca: …" — các sổ đã đổi tên sheet
      // (bỏ chữ TNMT và năm, ghi liền nhiều năm): Ialy "NT Sản xuất GM", Ialy MR "NT SẢN XUẤT" / "NT SINH HOẠT".
      const isTnmtIn = (wb: XLSX.WorkBook, name: string | undefined) => {
        const ws = name ? wb.Sheets[name] : undefined;
        if (!ws) return false;
        for (let r = 0; r < 4; r++) if (/^\s*ngày\s*\//i.test(String(ws[XLSX.utils.encode_cell({ r, c: 0 })]?.v ?? ''))) return true;
        return false;
      };
      // Sổ TNMT của Ialy: lấy hệ thống GM (bỏ GBA).
      const isGm = (n: string) => { const l = n.toLowerCase(); return l.includes('sản xuất') && l.split(/[\s()]+/).includes('gm'); };
      const tnmtNameIaly = Object.keys(workbook1.Sheets).find((n) => isGm(n) && n.toLowerCase().includes('tnmt') && n.includes(queryYearStr))
        || Object.keys(workbook1.Sheets).find((n) => isGm(n) && isTnmtIn(workbook1, n));
      // Sổ cũ (trước mẫu TNMT): chỉ dùng khi sheet đó không phải mẫu TNMT
      const oldNameSX1 = findOldSheet(workbook1, ['NT', 'Sản xuất']);
      const sheetNameSX1 = oldNameSX1 && !isTnmtIn(workbook1, oldNameSX1) ? oldNameSX1 : undefined;
      const sheetNameSX2 = findOldSheet(workbook2, ['NT', 'Sản xuất']);
      const sheetNameSH2 = findOldSheet(workbook2, ['NT', 'Sinh hoạt']);
      const isTnmtFormat = (name: string | undefined) => isTnmtIn(workbook2, name);
      const tnmtNameSX = findTnmtSheet(workbook2, 'sản xuất') || (isTnmtFormat(sheetNameSX2) ? sheetNameSX2 : undefined);
      const tnmtNameSH = findTnmtSheet(workbook2, 'sinh hoạt') || (isTnmtFormat(sheetNameSH2) ? sheetNameSH2 : undefined);

      const sheetSX_Ialy = sheetNameSX1 ? workbook1.Sheets[sheetNameSX1] : null;
      // Sheet đã là mẫu TNMT thì không đọc lại theo kiểu sổ cũ
      const sheetSX_MR = sheetNameSX2 && sheetNameSX2 !== tnmtNameSX ? workbook2.Sheets[sheetNameSX2] : null;
      const sheetSH = sheetNameSH2 && sheetNameSH2 !== tnmtNameSH ? workbook2.Sheets[sheetNameSH2] : null;

      if ((!sheetSX_Ialy && !tnmtNameIaly) || (!sheetSX_MR && !tnmtNameSX) || (!sheetSH && !tnmtNameSH)) {
        throw new Error(`Không tìm thấy đủ các sheet nước thải cho năm ${queryYearStr}.`);
      }

      const cellToDate = (v: any) => {
        if (!v) return null;
        
        if (v instanceof Date) {
          // Ô ngày thật: SheetJS có thể lệch vài giây/giờ theo múi giờ máy (vd 18/12 thành 17/12 16:59:30 UTC).
          // Cộng 12 giờ rồi lấy ngày UTC để luôn ra đúng ngày ghi trong ô.
          const t = new Date(v.getTime() + 12 * 3600_000);
          return new Date(t.getUTCFullYear(), t.getUTCMonth(), t.getUTCDate());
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
        const results: { date: Date; value: number | null }[] = [];
        for (let r = 2; r <= range.e.r; r++) {
          const dateCell = sheet[XLSX.utils.encode_cell({ r, c: 1 })];
          const valCell = sheet[XLSX.utils.encode_cell({ r, c: valueColIndex })];
          
          if (dateCell && dateCell.v !== undefined && dateCell.v !== null && dateCell.v !== '') {
            const d = cellToDate(dateCell.v);
            if (d && !isNaN(d.getTime())) {
              // Ô lưu lượng trống = chưa ghi số liệu (null), khác với ghi số 0.
              let val: number | null = null;
              if (valCell && valCell.v !== undefined && valCell.v !== null && valCell.v !== '') {
                if (typeof valCell.v === "number") {
                  val = valCell.v;
                } else {
                  const cleaned = String(valCell.v).replace(/,/g, '.').replace(/[^\d.-]/g, '');
                  val = cleaned ? parseFloat(cleaned) : null;
                }
              }
              results.push({ date: d, value: val === null || isNaN(val) ? null : val });
            }
          }
        }
        return results;
      };

      // Sổ TNMT: ngày ở cột A (mới nhất ở trên); lưu lượng ở cột valueCol.
      // Ô ngày có thể là ngày thật hoặc chữ theo ca "Ca K 21/08/26", "31/8: Ca C" — cộng các ca vào cùng ngày.
      // Ô có ghi năm thì lấy năm đó (sheet ghi liền nhiều năm), không ghi thì lấy năm đang xem. Hàng không có tên bơm (cột B) là hàng tổng, bỏ qua.
      const extractTnmt = (sheet: XLSX.WorkSheet, valueCol: number) => {
        const range = XLSX.utils.decode_range(sheet["!ref"] || "A1:L2000");
        const byDay = new Map<number, number>();
        // Không cố định hàng bắt đầu (dòng ghi chú có thể bị xoá, ngày mới chèn lên hàng 4):
        // từ hàng 3 trở xuống, dòng nào có ngày ở cột A + tên bơm ở cột B là dòng số liệu.
        for (let r = 2; r <= range.e.r; r++) {
          // Không đọc theo chữ hiển thị (w): sổ Ialy hiện ngày kiểu tháng/ngày (12/11/2026 = 11/12) nên dễ đảo ngày.
          const dateV = sheet[XLSX.utils.encode_cell({ r, c: 0 })]?.v;
          const pump = sheet[XLSX.utils.encode_cell({ r, c: 1 })]?.v;
          if (dateV == null || dateV === '' || pump == null || String(pump).trim() === '') continue;
          let d: Date | null = null;
          if (typeof dateV === 'string') {
            // "Ca K 21/08/26", "31/8: Ca C", "18/12/2026": có năm thì lấy năm ghi trong ô, không có thì lấy năm đang xem
            const m = dateV.match(/(\d{1,2})\s*\/\s*(\d{1,2})(?:\s*\/\s*(\d{2,4}))?/);
            if (m) {
              const yy = m[3] ? (m[3].length === 2 ? 2000 + parseInt(m[3]) : parseInt(m[3])) : queryYear;
              d = new Date(yy, parseInt(m[2]) - 1, parseInt(m[1]));
              // Năm gõ nhầm thành năm chưa tới thì dùng năm đang xem
              if (d > vnToday()) d = new Date(queryYear, parseInt(m[2]) - 1, parseInt(m[1]));
            }
          } else {
            d = cellToDate(dateV);
          }
          if (!d || isNaN(d.getTime())) continue;
          const valV = sheet[XLSX.utils.encode_cell({ r, c: valueCol })]?.v;
          if (valV == null || String(valV).trim() === '') continue; // chưa ghi số liệu
          const val = typeof valV === 'number' ? valV : parseFloat(String(valV).replace(/,/g, '.').replace(/[^\d.-]/g, ''));
          if (isNaN(val)) continue;
          byDay.set(d.getTime(), (byDay.get(d.getTime()) || 0) + val);
        }
        return [...byDay].map(([t, value]) => ({ date: new Date(t), value }));
      };

      // Sổ cũ ghi ngày hôm sau (25/04 là lượng của 24/04) nên lùi 1 ngày.
      type Rec = { date: Date; value: number | null };
      const extractOld = (sheet: XLSX.WorkSheet | null, col: number): Rec[] =>
        (sheet ? extractData(sheet, col) : []).map((i) => ({
          date: new Date(i.date.getFullYear(), i.date.getMonth(), i.date.getDate() - 1),
          value: i.value,
        }));

      // Ghép: trước ngày đầu tiên của sổ TNMT dùng sổ cũ, từ đó trở đi dùng sổ TNMT.
      const combine = (oldData: Rec[], tnmtSheet: XLSX.WorkSheet | undefined, valueCol: number) => {
        if (!tnmtSheet) return oldData;
        const tnmt = extractTnmt(tnmtSheet, valueCol);
        if (!tnmt.length) return oldData;
        const start = Math.min(...tnmt.map((i) => i.date.getTime()));
        return [...oldData.filter((i) => i.date.getTime() < start), ...tnmt];
      };

      const tnmtSheet = (wb: XLSX.WorkBook, name: string | undefined) => (name ? wb.Sheets[name] : undefined);
      const dataSX = combine(sheetSX_Ialy ? extractData(sheetSX_Ialy, 5) : [], tnmtSheet(workbook1, tnmtNameIaly), 5); // Ialy: cột F cả sổ cũ lẫn sổ GM
      const dataSXMR = combine(extractOld(sheetSX_MR, 5), tnmtSheet(workbook2, tnmtNameSX), 5); // Ialy MR sản xuất: cột F (đầu ra)
      const dataSH = combine(extractOld(sheetSH, 4), tnmtSheet(workbook2, tnmtNameSH), 5); // Ialy MR sinh hoạt: cột F (đầu ra)

      const today = vnToday(); // ngày theo giờ Việt Nam, không phải giờ UTC của Vercel

      const allDates = [...dataSX, ...dataSXMR, ...dataSH].filter((i) => i.value !== null).map((i) => i.date)
        .filter(d => !isNaN(d.getTime()) && d < today) // Cap at today - 1
        .sort((a, b) => b.getTime() - a.getTime());
      
      const latestDateObserved = allDates.length > 0 ? allDates[0] : new Date(today.getTime() - 86400000);

      const isSameDay = (d1: Date, d2: Date) => 
        d1.getFullYear() === d2.getFullYear() && d1.getMonth() === d2.getMonth() && d1.getDate() === d2.getDate();

      // Từng ngày của tháng: có ghi số (kể cả 0) -> số; chưa ghi / ngày chưa tới -> null (biểu đồ để trống).
      const pick = (arr: Rec[], cur: Date) => {
        if (cur >= today) return null;
        const r = arr.find((i) => isSameDay(i.date, cur) && i.value !== null);
        return r ? Math.round((r.value as number) * 1000) / 1000 : null;
      };
      const daily: { date: string; production: number | null; domestic: number | null; productionMR: number | null }[] = [];
      const daysInMonth = new Date(queryYear, queryMonth, 0).getDate();
      for (let d = 1; d <= daysInMonth; d++) {
        const curDate = new Date(queryYear, queryMonth - 1, d);
        daily.push({ date: `${d}/${queryMonth}`, production: pick(dataSX, curDate), domestic: pick(dataSH, curDate), productionMR: pick(dataSXMR, curDate) });
      }

      // Số ngày vượt giới hạn của từng tháng trong năm (cho chế độ xem Năm).
      const overDays = (m: number) => {
        const over = { production: 0, productionMR: 0, domestic: 0 };
        const dim = new Date(queryYear, m, 0).getDate();
        for (let d = 1; d <= dim; d++) {
          const cur = new Date(queryYear, m - 1, d);
          if ((dataSX.find(i => isSameDay(i.date, cur))?.value || 0) > LIMITS.production) over.production++;
          if ((dataSXMR.find(i => isSameDay(i.date, cur))?.value || 0) > LIMITS.productionMR) over.productionMR++;
          if ((dataSH.find(i => isSameDay(i.date, cur))?.value || 0) > LIMITS.domestic) over.domestic++;
        }
        return over;
      };

      // Months of target year
      const monthly: any[] = [];
      for (let m = 1; m <= 12; m++) {
        const sxM = dataSX.filter(i => i.date.getFullYear() === queryYear && (i.date.getMonth() + 1) === m).reduce((a, c) => a + (c.value || 0), 0);
        const shM = dataSH.filter(i => i.date.getFullYear() === queryYear && (i.date.getMonth() + 1) === m).reduce((a, c) => a + (c.value || 0), 0);
        const sxmrM = dataSXMR.filter(i => i.date.getFullYear() === queryYear && (i.date.getMonth() + 1) === m).reduce((a, c) => a + (c.value || 0), 0);
        monthly.push({ 
          name: `Tháng ${m}`, 
          production: Math.round(sxM * 1000) / 1000, 
          domestic: Math.round(shM * 1000) / 1000, 
          productionMR: Math.round(sxmrM * 1000) / 1000,
          over: overDays(m),
        });
      }

      const yearlyTotal = {
        production: Math.round(dataSX.filter(i => i.date.getFullYear() === queryYear).reduce((a, c) => a + (c.value || 0), 0) * 1000) / 1000,
        domestic: Math.round(dataSH.filter(i => i.date.getFullYear() === queryYear).reduce((a, c) => a + (c.value || 0), 0) * 1000) / 1000,
        productionMR: Math.round(dataSXMR.filter(i => i.date.getFullYear() === queryYear).reduce((a, c) => a + (c.value || 0), 0) * 1000) / 1000
      };

      const finalTargetDate = queryDateStr ? targetDate : latestDateObserved;

      const selectedDateData = {
        production: Math.round((dataSX.find(i => isSameDay(i.date, finalTargetDate))?.value || 0) * 1000) / 1000,
        domestic: Math.round((dataSH.find(i => isSameDay(i.date, finalTargetDate))?.value || 0) * 1000) / 1000,
        productionMR: Math.round((dataSXMR.find(i => isSameDay(i.date, finalTargetDate))?.value || 0) * 1000) / 1000,
        date: `${finalTargetDate.getDate()}/${finalTargetDate.getMonth() + 1}/${finalTargetDate.getFullYear()}`
      };

      // Nước thải sinh hoạt Ialy MR bằng 0 nhiều ngày liền (tính lùi từ ngày có số liệu mới nhất) -> cần kiểm tra đồng hồ/hệ thống.
      // Chuỗi đứt khi gặp ngày khác 0 hoặc ngày chưa ghi số liệu.
      const domesticZero = (() => {
        const byDay = new Map<number, number>();
        for (const r of dataSH) if (r.value !== null && r.date < today) byDay.set(new Date(r.date.getFullYear(), r.date.getMonth(), r.date.getDate()).getTime(), r.value);
        if (!byDay.size) return { days: 0, from: null as string | null, to: null as string | null };
        const fmtD = (t: number) => { const d = new Date(t); return `${d.getDate()}/${d.getMonth() + 1}/${d.getFullYear()}`; };
        const last = Math.max(...byDay.keys());
        let n = 0, t = last;
        while (byDay.get(t) === 0) { n++; const d = new Date(t); t = new Date(d.getFullYear(), d.getMonth(), d.getDate() - 1).getTime(); }
        const fromT = new Date(new Date(last).getFullYear(), new Date(last).getMonth(), new Date(last).getDate() - n + 1).getTime();
        return { days: n, from: n ? fmtD(fromT) : null, to: n ? fmtD(last) : null };
      })();

      // Khoảng thời gian (?from=YYYY-MM-DD&to=YYYY-MM-DD): từng ngày + tổng lưu lượng, chỉ trong năm queryYear
      // (khoảng qua nhiều năm thì trình duyệt gọi từng năm rồi cộng lại).
      const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
      const qFrom = String(req.query.from || ''), qTo = String(req.query.to || '');
      let range: unknown = undefined;
      if (DATE_RE.test(qFrom) && DATE_RE.test(qTo)) {
        const [fy, fm, fd] = (qFrom <= qTo ? qFrom : qTo).split('-').map(Number);
        const [ty, tm, td] = (qFrom <= qTo ? qTo : qFrom).split('-').map(Number);
        let cur = new Date(Math.max(new Date(fy, fm - 1, fd).getTime(), new Date(queryYear, 0, 1).getTime()));
        const end = new Date(Math.min(new Date(ty, tm - 1, td).getTime(), new Date(queryYear, 11, 31).getTime()));
        const rows: { date: string; iso: string; production: number | null; productionMR: number | null; domestic: number | null }[] = [];
        for (let n = 0; cur <= end && n < 400; n++) {
          rows.push({
            date: `${cur.getDate()}/${cur.getMonth() + 1}`,
            iso: `${cur.getFullYear()}-${String(cur.getMonth() + 1).padStart(2, '0')}-${String(cur.getDate()).padStart(2, '0')}`,
            production: pick(dataSX, cur), productionMR: pick(dataSXMR, cur), domestic: pick(dataSH, cur),
          });
          cur = new Date(cur.getFullYear(), cur.getMonth(), cur.getDate() + 1);
        }
        range = { daily: rows };
      }

      res.json({ daily, monthly, yearlyTotal, selectedDateData, limits: LIMITS, domesticZero, range, latestDate: finalTargetDate.toISOString().split('T')[0], ialySource: ialyBook.source, mrSource: mrBook.source, ...(ialyBook.error ? { ialyError: ialyBook.error } : {}), ...(mrBook.error ? { mrError: mrBook.error } : {}) });
    } catch (error) {
      console.error('Wastewater API Error:', error);
      res.status(500).json({ error: error instanceof Error ? error.message : "Lỗi dữ liệu nước thải" });
    }
  }));
}
