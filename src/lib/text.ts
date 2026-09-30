// Chuẩn hoá chuỗi để tìm kiếm không dấu (gõ "ky thuat" khớp "Kỹ Thuật").
export const normalizeVi = (str: string) =>
  (str || '')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .toLowerCase()
    .trim();
