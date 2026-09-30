// Xuất "Lịch trực ca vận hành" cả quý ra file Word (.docx) theo mẫu văn bản
// của Phân xưởng — đầy đủ các phần, chỉ không có ảnh chữ ký.
import {
  AlignmentType, BorderStyle, Document, Packer, PageOrientation, Paragraph,
  Table, TableCell, TableRow, TextDirection, TextRun, VerticalAlign, VerticalMergeType, WidthType, HeightRule,
} from 'docx';
import { saveAs } from 'file-saver';
import { DOW, LEADERS, isHoliday, shiftOf, toLunar, type Leader } from '../components/ShiftSchedule';

const MANAGER = 'Nguyễn Văn Nghị';
const FONT = 'Times New Roman';

// A4 ngang, lề 0,9 cm
const PAGE_W = 16838, PAGE_H = 11906, MARGIN = 510;
const CONTENT_W = PAGE_W - MARGIN * 2;
const W_LBL = 860, W_SUM = 330;
const W_DAY = Math.floor((CONTENT_W - W_LBL - W_SUM * 4) / 31);

const LINE = { style: BorderStyle.SINGLE, size: 4, color: '555555' };
const NONE = { style: BorderStyle.NONE, size: 0, color: 'FFFFFF' };
const ALL = { top: LINE, bottom: LINE, left: LINE, right: LINE };
const NO_BORDERS = { top: NONE, bottom: NONE, left: NONE, right: NONE, insideHorizontal: NONE, insideVertical: NONE };

type RunOpt = { bold?: boolean; italics?: boolean; underline?: boolean; size?: number; color?: string };
const run = (text: string, o: RunOpt = {}) =>
  new TextRun({ text, font: FONT, bold: o.bold, italics: o.italics, underline: o.underline ? {} : undefined, size: o.size ?? 24, color: o.color });
const para = (children: TextRun[], align: (typeof AlignmentType)[keyof typeof AlignmentType] = AlignmentType.LEFT, after = 0) =>
  new Paragraph({ children, alignment: align, spacing: { before: 0, after, line: 240 } });

function cell(text: string, o: RunOpt & { width: number; fill?: string; align?: 'left' | 'center'; span?: number; vmerge?: 'restart' | 'continue'; vertical?: boolean; borders?: any } ) {
  return new TableCell({
    width: { size: o.width, type: WidthType.DXA },
    columnSpan: o.span,
    verticalMerge: o.vmerge === 'restart' ? VerticalMergeType.RESTART : o.vmerge === 'continue' ? VerticalMergeType.CONTINUE : undefined,
    textDirection: o.vertical ? TextDirection.BOTTOM_TO_TOP_LEFT_TO_RIGHT : undefined,
    verticalAlign: VerticalAlign.CENTER,
    shading: o.fill ? { fill: o.fill, color: 'auto', type: 'clear' as any } : undefined,
    borders: o.borders ?? ALL,
    margins: { top: 0, bottom: 0, left: 20, right: 20 },
    children: [para([run(text, { size: o.size ?? 16, bold: o.bold, italics: o.italics, color: o.color })], o.align === 'left' ? AlignmentType.LEFT : AlignmentType.CENTER)],
  });
}

const fillOf = (d: Date) => (isHoliday(d) ? 'FFFF00' : d.getDay() === 0 || d.getDay() === 6 ? 'D9D9D9' : undefined);
const rowH = (h: number) => ({ value: h, rule: HeightRule.ATLEAST });

function monthRows(year: number, m: number): TableRow[] {
  const n = new Date(year, m + 1, 0).getDate();
  const ds = Array.from({ length: n }, (_, i) => new Date(year, m, i + 1));
  const pad = (): TableCell[] => Array.from({ length: 31 - n }, () => cell('', { width: W_DAY }));
  const workdays = ds.filter((d) => d.getDay() !== 0 && d.getDay() !== 6 && !isHoliday(d)).length;
  const al = (d: Date) => { const l = toLunar(d.getDate(), d.getMonth() + 1, d.getFullYear()); return l.day === 1 ? `${l.day}/${l.month}` : String(l.day); };
  const SUM_LABELS = ['S công thường', 'S đi ca', 'S học', 'Số công ít hơn BT'];
  const sumHead = (first: boolean) =>
    SUM_LABELS.map((t) => cell(first ? t : '', { width: W_SUM, size: 12, bold: true, vertical: true, vmerge: first ? 'restart' : 'continue' }));

  const rows: TableRow[] = [
    new TableRow({
      height: rowH(260),
      children: [cell(`THÁNG ${m + 1}`, { width: CONTENT_W, span: 36, bold: true, size: 20,
        borders: { top: LINE, bottom: LINE, left: NONE, right: NONE } })],
    }),
    new TableRow({ height: rowH(215), children: [
      cell('Thứ', { width: W_LBL, bold: true, align: 'left' }),
      ...ds.map((d) => cell(DOW[d.getDay()], { width: W_DAY, bold: true, fill: fillOf(d) })), ...pad(), ...sumHead(true),
    ] }),
    new TableRow({ height: rowH(215), children: [
      cell('NgàyDL', { width: W_LBL, bold: true, align: 'left' }),
      ...ds.map((d) => cell(String(d.getDate()), { width: W_DAY, fill: fillOf(d) })), ...pad(), ...sumHead(false),
    ] }),
    new TableRow({ height: rowH(215), children: [
      cell('NgàyAL', { width: W_LBL, bold: true, italics: true, align: 'left' }),
      ...ds.map((d) => cell(al(d), { width: W_DAY, italics: true, size: 14, fill: fillOf(d) })), ...pad(), ...sumHead(false),
    ] }),
  ];
  for (let k = 0; k < 5; k++) {
    const sh = ds.map((d) => shiftOf(k, d));
    const worked = sh.filter((x) => x !== 'O').length;
    rows.push(new TableRow({ height: rowH(215), children: [
      cell(`Kíp ${k + 1}`, { width: W_LBL, bold: true, align: 'left' }),
      ...sh.map((x, i) => cell(x, { width: W_DAY, fill: fillOf(ds[i]) })), ...pad(),
      ...[workdays, worked, 0, Math.max(0, workdays - worked)].map((v) => cell(String(v), { width: W_SUM })),
    ] }));
  }
  return rows;
}

export async function exportQuarterDocx(year: number, quarter: number, leaderList: Leader[] = LEADERS) {
  const months = [0, 1, 2].map((i) => (quarter - 1) * 3 + i);
  const half = CONTENT_W / 2;

  const header = new Table({
    width: { size: CONTENT_W, type: WidthType.DXA },
    columnWidths: [half, half],
    borders: NO_BORDERS,
    rows: [
      new TableRow({ children: [
        new TableCell({ width: { size: half, type: WidthType.DXA }, borders: NO_BORDERS as any, children: [
          para([run('CÔNG TY THỦY ĐIỆN IALY')], AlignmentType.CENTER),
          para([run('PHÂN XƯỞNG VẬN HÀNH IALY', { bold: true, underline: true })], AlignmentType.CENTER, 120),
          para([run('Số:          /VHIALY')], AlignmentType.CENTER),
        ] }),
        new TableCell({ width: { size: half, type: WidthType.DXA }, borders: NO_BORDERS as any, children: [
          para([run('CỘNG HÒA XÃ HỘI CHỦ NGHĨA VIỆT NAM', { bold: true })], AlignmentType.CENTER),
          para([run('Độc lập - Tự do - Hạnh phúc', { bold: true, underline: true })], AlignmentType.CENTER, 120),
          para([run(`Gia Lai, ngày      tháng      năm ${year}`, { italics: true })], AlignmentType.CENTER),
        ] }),
      ] }),
    ],
  });

  const leaders = leaderList.map((l) => `KÍP ${l.kip}: ${l.name} - ĐT: ${l.phone}`).join(';  ') + '.';
  const main = new Table({
    width: { size: CONTENT_W, type: WidthType.DXA },
    columnWidths: [W_LBL, ...Array(31).fill(W_DAY), ...Array(4).fill(W_SUM)],
    rows: [
      ...months.flatMap((m) => monthRows(year, m)),
      new TableRow({ children: [new TableCell({
        width: { size: CONTENT_W, type: WidthType.DXA }, columnSpan: 36, borders: ALL,
        margins: { top: 20, bottom: 20, left: 80, right: 80 },
        children: [
          para([run('* DANH SÁCH CÁC TRƯỞNG CA VẬN HÀNH IALY:', { bold: true, size: 17, color: '1F3FBF' })]),
          para([run(leaders, { bold: true, size: 17, color: '1F3FBF' })]),
        ],
      })] }),
    ],
  });

  const sign = new Table({
    width: { size: CONTENT_W, type: WidthType.DXA },
    columnWidths: [half, half],
    borders: NO_BORDERS,
    rows: [new TableRow({ children: [
      new TableCell({ width: { size: half, type: WidthType.DXA }, borders: NO_BORDERS as any, children: [
        para([run('Nơi nhận:', { bold: true, italics: true, size: 22 })]),
        para([run('- CBCNV PX (thực hiện);', { size: 20 })]),
        para([run('- Lưu: VHIALY.', { size: 20 })]),
      ] }),
      new TableCell({ width: { size: half, type: WidthType.DXA }, borders: NO_BORDERS as any, children: [
        para([run('QUẢN ĐỐC', { bold: true })], AlignmentType.CENTER, 1300),
        para([run(MANAGER, { bold: true })], AlignmentType.CENTER),
      ] }),
    ] })],
  });

  const doc = new Document({
    creator: 'Phân xưởng Vận hành Ialy',
    title: `Lịch trực ca vận hành Quý ${quarter} năm ${year}`,
    sections: [{
      properties: { page: {
        // thư viện docx tự hoán đổi rộng/cao khi LANDSCAPE → truyền kích thước khổ dọc
        size: { width: PAGE_H, height: PAGE_W, orientation: PageOrientation.LANDSCAPE },
        margin: { top: MARGIN, bottom: MARGIN, left: MARGIN, right: MARGIN },
      } },
      children: [
        header,
        para([run(`LỊCH TRỰC CA VẬN HÀNH QUÝ ${quarter} NĂM ${year}`, { bold: true, size: 26 })], AlignmentType.CENTER, 80),
        main,
        new Paragraph({ spacing: { before: 80, after: 40 }, indent: { left: 400 }, children: [
          run('* Ghi chú: ', { bold: true, italics: true, size: 22 }),
          run("Ca N: từ 08h00' đến 16h00'; Ca C: từ 16h00' đến 22h30'; Ca K ngày n: từ 22h30' ngày (n-1) đến 08h00 ngày n./.", { size: 22 }),
        ] }),
        sign,
      ],
    }],
  });

  const blob = await Packer.toBlob(doc);
  saveAs(blob, `Lich truc ca van hanh Quy ${quarter}.${year}.docx`);
}
