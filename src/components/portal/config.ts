// Cấu hình và kiểu dữ liệu của Cổng thông tin.

// Năm nhóm của Cổng thông tin. Thứ tự khai báo ở đây chính là thứ tự tab.
// Mã 'kt'/'qt'/'at' giữ nguyên như cũ để dữ liệu đang có không phải chuyển đổi;
// 'vh' và 'tc' là hai nhóm thêm sau.
export type PortalCat = 'qt' | 'vh' | 'at' | 'kt' | 'tc';

export const PORTAL_TABS: { id: PortalCat; tab: string; heading: string; badge: string }[] = [
  { id: 'qt', tab: 'Quản Trị Nội Bộ', heading: 'Quản Trị Nội Bộ', badge: 'bg-ink-100 text-ink-600' },
  { id: 'vh', tab: 'Quản Lý Vận Hành', heading: 'Quản Lý Vận Hành', badge: 'bg-accent-100 text-accent-800' },
  { id: 'at', tab: 'An Toàn & Môi Trường', heading: 'An Toàn - Môi Trường & PCTT – TKCN', badge: 'bg-accent-100 text-accent-800' },
  { id: 'kt', tab: 'Quản Lý Kỹ Thuật', heading: 'Quản Lý Kỹ Thuật & KHCN-ĐMST-CĐS & Đào Tạo', badge: 'bg-brand-50 text-brand-700' },
  { id: 'tc', tab: 'Tiện Ích & Tra Cứu Nhanh', heading: 'Tiện Ích & Tra Cứu Nhanh', badge: 'bg-ink-100 text-ink-600' },
];

export const PORTAL_CAT_LABELS: Record<string, string> = Object.fromEntries(PORTAL_TABS.map((t) => [t.id, t.tab]));
export const PORTAL_CAT_BADGE: Record<string, string> = Object.fromEntries(PORTAL_TABS.map((t) => [t.id, t.badge]));

// Một nút trong cây mục con (tối đa 3 tầng: subItems → childItems → grandChildItems).
export interface PortalNode {
  label: string;
  href?: string;
  desc?: string;
  icon?: string;
  childItems?: PortalNode[];
  grandChildItems?: PortalNode[];
}

// Một đầu mục cấp 1 (một dòng bảng portal_items).
export interface PortalItem {
  id: string;
  category: string;
  num?: string;
  title: string;
  description?: string | null;
  badge?: string;
  color?: string;
  order?: number;
  href?: string | null;
  subItems?: PortalNode[];
}

// Một liên kết đã làm phẳng, dùng cho ô tìm nhanh.
// cardId: id đầu mục cấp 1 chứa liên kết (để ghi "Đề xuất" đúng thẻ).
export type PortalLink = { label: string; href: string; path: string[]; category: string; cardId: string; icon?: string };

// Duyệt cây Cổng thông tin -> danh sách phẳng các mục có liên kết.
export function flattenPortalLinks(items: PortalItem[]): PortalLink[] {
  const out: PortalLink[] = [];
  for (const item of items || []) {
    const cat = item.category;
    const catLabel = PORTAL_CAT_LABELS[cat] || '';
    const cardId = item.id;
    if (item.href) out.push({ label: item.title, href: item.href, path: [catLabel], category: cat, cardId });
    for (const sub of item.subItems || []) {
      const subPath = [catLabel, item.title];
      if (sub.href) out.push({ label: sub.label, href: sub.href, path: subPath, category: cat, cardId, icon: sub.icon });
      for (const child of sub.childItems || []) {
        const childPath = [...subPath, sub.label];
        if (child.href) out.push({ label: child.label, href: child.href, path: childPath, category: cat, cardId, icon: child.icon });
        for (const grand of child.grandChildItems || []) {
          if (grand.href) out.push({ label: grand.label, href: grand.href, path: [...childPath, child.label], category: cat, cardId, icon: grand.icon });
        }
      }
    }
  }
  return out;
}

// Gom mọi liên kết thật (http/https) trong cây mục con của một đầu mục: href → nhãn.
export function collectLinks(nodes: PortalNode[] | undefined, out: Map<string, string> = new Map()): Map<string, string> {
  for (const n of nodes || []) {
    if (n?.href && /^https?:/i.test(n.href)) out.set(n.href, n.label || '');
    collectLinks(n?.childItems, out);
    collectLinks(n?.grandChildItems, out);
  }
  return out;
}
