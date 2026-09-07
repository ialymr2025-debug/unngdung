import { Document, Packer, Paragraph, TextRun, HeadingLevel, AlignmentType, Table, TableRow, TableCell, WidthType, BorderStyle, ImageRun } from 'docx';
import { saveAs } from 'file-saver';
import { Target, Report } from '../types';

export async function generateOperationReport(targets: Target[], reports: Report[], chartImages?: { pie: string; bar: string }) {
  const doc = new Document({
    sections: [
      {
        properties: {},
        children: [
          new Paragraph({
             alignment: AlignmentType.CENTER,
             children: [
                new TextRun({ text: "TẬP ĐOÀN ĐIỆN LỰC VIỆT NAM", bold: true, size: 24 }),
             ]
          }),
          new Paragraph({
            alignment: AlignmentType.CENTER,
            children: [
               new TextRun({ text: "CÔNG TY THỦY ĐIỆN IALY", bold: true, size: 24 }),
            ]
          }),
          new Paragraph({ text: "", spacing: { after: 200 } }),
          new Paragraph({
            alignment: AlignmentType.CENTER,
            heading: HeadingLevel.HEADING_1,
            children: [
              new TextRun({ text: "BÁO CÁO KẾT QUẢ VẬN HÀNH VÀ THỰC HIỆN CHỈ TIÊU", bold: true, size: 32, color: "000000" }),
            ],
          }),
          new Paragraph({ alignment: AlignmentType.CENTER, children: [new TextRun({ text: `Tháng ${new Date().getMonth() + 1} Năm ${new Date().getFullYear()}`, italics: true })] }),
          
          new Paragraph({ text: "", spacing: { before: 400 } }),
          new Paragraph({ heading: HeadingLevel.HEADING_2, children: [new TextRun({ text: "I. TỔNG QUAN QUẢN LÝ VẬN HÀNH", bold: true })] }),
          
          new Paragraph({
            children: [
              new TextRun({ text: "Trong tháng qua, Phân xưởng Vận hành Ialy đã triển khai đồng bộ các giải pháp nhằm đảm bảo an toàn tuyệt đối cho người và thiết bị, đồng thời bám sát kế hoạch sản lượng được giao." }),
            ],
          }),
          
          new Paragraph({ text: "", spacing: { before: 200 } }),
          new Table({
            width: { size: 100, type: WidthType.PERCENTAGE },
            rows: [
              new TableRow({
                children: [
                   new TableCell({ children: [new Paragraph({ children: [new TextRun({ text: "STT", bold: true })], alignment: AlignmentType.CENTER })] }),
                   new TableCell({ children: [new Paragraph({ children: [new TextRun({ text: "Tên chỉ tiêu", bold: true })] })] }),
                   new TableCell({ children: [new Paragraph({ children: [new TextRun({ text: "Đơn vị", bold: true })], alignment: AlignmentType.CENTER })] }),
                   new TableCell({ children: [new Paragraph({ children: [new TextRun({ text: "Kế hoạch", bold: true })], alignment: AlignmentType.CENTER })] }),
                   new TableCell({ children: [new Paragraph({ children: [new TextRun({ text: "Thực hiện", bold: true })], alignment: AlignmentType.CENTER })] }),
                   new TableCell({ children: [new Paragraph({ children: [new TextRun({ text: "Trạng thái", bold: true })], alignment: AlignmentType.CENTER })] }),
                ]
              }),
              ...targets.map((t, idx) => {
                const lastReport = reports.filter(r => r.targetId === t.id).sort((a,b) => b.date.localeCompare(a.date))[0];
                return new TableRow({
                  children: [
                    new TableCell({ children: [new Paragraph({ text: String(idx + 1), alignment: AlignmentType.CENTER })] }),
                    new TableCell({ children: [new Paragraph({ text: t.name })] }),
                    new TableCell({ children: [new Paragraph({ text: t.unit, alignment: AlignmentType.CENTER })] }),
                    new TableCell({ children: [new Paragraph({ text: String(t.plan), alignment: AlignmentType.CENTER })] }),
                    new TableCell({ children: [new Paragraph({ text: String(lastReport?.actual || "-"), alignment: AlignmentType.CENTER })] }),
                    new TableCell({ children: [new Paragraph({ text: lastReport?.status || "Chưa báo cáo", alignment: AlignmentType.CENTER })] }),
                  ]
                });
              })
            ]
          }),

          new Paragraph({ text: "", spacing: { before: 400 } }),
          new Paragraph({ heading: HeadingLevel.HEADING_2, children: [new TextRun({ text: "II. PHÂN TÍCH VÀ ĐÁNH GIÁ", bold: true })] }),
          
          new Paragraph({ children: [new TextRun({ text: "Căn cứ vào dữ liệu theo dõi, biểu đồ sản lượng cho thấy tính ổn định cao trong vận hành các tổ máy. Việc thực hiện chỉ tiêu hậu kiểm PCT, LCT đạt yêu cầu đề ra." })] }),

          ...(chartImages ? [
            new Paragraph({ text: "", spacing: { before: 200 } }),
            new Paragraph({
              alignment: AlignmentType.CENTER,
              children: [
                new ImageRun({
                  data: Buffer.from(chartImages.pie.split(',')[1], 'base64'),
                  transformation: { width: 400, height: 250 },
                } as any)
              ]
            }),
            new Paragraph({ alignment: AlignmentType.CENTER, children: [new TextRun({ text: "Biểu đồ 1: Tỉ lệ hoàn thành sản lượng năm", italics: true, size: 18 })] }),
            new Paragraph({ text: "", spacing: { before: 200 } }),
            new Paragraph({
              alignment: AlignmentType.CENTER,
              children: [
                new ImageRun({
                  data: Buffer.from(chartImages.bar.split(',')[1], 'base64'),
                  transformation: { width: 450, height: 300 },
                } as any)
              ]
            }),
            new Paragraph({ alignment: AlignmentType.CENTER, children: [new TextRun({ text: "Biểu đồ 2: Sản lượng huy động các nhà máy", italics: true, size: 18 })] }),
          ] : []),

          new Paragraph({ text: "", spacing: { before: 400 } }),
          new Paragraph({ heading: HeadingLevel.HEADING_2, children: [new TextRun({ text: "III. KIẾN NGHỊ VÀ GIẢI PHÁP", bold: true })] }),
          new Paragraph({ children: [new TextRun({ text: "1. Tăng cường kiểm tra khiếm khuyết thiết bị trong mùa lũ." })] }),
          new Paragraph({ children: [new TextRun({ text: "2. Tiếp tục duy trì kỉ luật vận hành và công tác 5S tại hiện trường." })] }),

          new Paragraph({ text: "", spacing: { before: 600 } }),
          new Table({
            width: { size: 100, type: WidthType.PERCENTAGE },
            borders: {
               top: { style: BorderStyle.NONE },
               bottom: { style: BorderStyle.NONE },
               left: { style: BorderStyle.NONE },
               right: { style: BorderStyle.NONE },
               insideHorizontal: { style: BorderStyle.NONE },
               insideVertical: { style: BorderStyle.NONE },
            },
            rows: [
              new TableRow({
                children: [
                  new TableCell({ children: [new Paragraph({ children: [new TextRun({ text: "NGƯỜI LẬP BIỂU", bold: true })], alignment: AlignmentType.CENTER })] }),
                  new TableCell({ children: [new Paragraph({ children: [new TextRun({ text: "NGƯỜI PHÊ DUYỆT", bold: true })], alignment: AlignmentType.CENTER })] }),
                ]
              }),
              new TableRow({
                children: [
                  new TableCell({ children: [new Paragraph({ children: [new TextRun({ text: "(Ký và ghi rõ họ tên)", italics: true })], alignment: AlignmentType.CENTER })] }),
                  new TableCell({ children: [new Paragraph({ children: [new TextRun({ text: "(Ký và ghi rõ họ tên)", italics: true })], alignment: AlignmentType.CENTER })] }),
                ]
              }),
            ]
          })
        ],
      },
    ],
  });

  const blob = await Packer.toBlob(doc);
  saveAs(blob, `Bao_cao_Van_hanh_Ialy_Thang_${new Date().getMonth() + 1}.docx`);
}
