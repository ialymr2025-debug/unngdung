import React, { useState, useEffect } from 'react';
import {
  db,
  collection,
  query,
  onSnapshot,
  addDoc,
  updateDoc,
  deleteDoc,
  doc,
  serverTimestamp,
  orderBy,
  writeBatch
} from '../lib/fireshim';
import { 
  Plus, 
  Trash2, 
  Edit2, 
  X, 
  ExternalLink,
  ChevronDown,
  Layers,
  RotateCcw,
  RefreshCw,
  ArrowUp,
  ArrowDown,
  CornerDownRight,
  CornerUpLeft,
  Copy,
  ClipboardPaste,
  Check
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';

interface PortalGrandChildItem {
  icon: string;
  label: string;
  href: string;
}

interface PortalChildItem {
  icon: string;
  label: string;
  href?: string;
  grandChildItems?: PortalGrandChildItem[];
}

interface PortalSubItem {
  icon: string;
  label: string;
  href?: string;
  childItems?: PortalChildItem[];
}

// Năm nhóm của Cổng thông tin. Phải trùng với PORTAL_TABS trong App.tsx
// và với ràng buộc CHECK của cột category trong cơ sở dữ liệu.
export type PortalCat = 'qt' | 'vh' | 'at' | 'kt' | 'tc';

interface PortalItem {
  id: string;
  category: PortalCat;
  num: string;
  title: string;
  badge: string;
  color: 'red' | 'grn' | 'blu';
  href?: string;
  subItems?: PortalSubItem[];
  order: number;
}

function cleanUndefined(obj: any): any {
  if (obj === undefined) return null;
  
  if (Array.isArray(obj)) {
    return obj.map(item => cleanUndefined(item));
  }
  
  if (obj !== null && typeof obj === 'object') {
    // If it's not a plain object (e.g. serverTimestamp() FieldValue, Timestamp, Date), leave as is
    const proto = Object.getPrototypeOf(obj);
    if (proto !== null && proto !== Object.prototype) {
      return obj;
    }
    
    const newObj: any = {};
    for (const key in obj) {
      if (Object.prototype.hasOwnProperty.call(obj, key)) {
        newObj[key] = cleanUndefined(obj[key]);
      }
    }
    return newObj;
  }
  
  return obj;
}

// Danh sách nhóm dùng cho trang quản trị — cùng thứ tự với tab ngoài Cổng thông tin.
const PORTAL_CATEGORIES: { id: PortalCat; label: string; color: string }[] = [
  { id: 'qt', label: 'Quản Trị Nội Bộ', color: 'grn' },
  { id: 'vh', label: 'Quản Lý Vận Hành', color: 'blu' },
  { id: 'at', label: 'An Toàn - Môi Trường & PCTT – TKCN', color: 'blu' },
  { id: 'kt', label: 'Quản Lý Kỹ Thuật', color: 'red' },
  { id: 'tc', label: 'Tiện Ích & Tra Cứu Nhanh', color: 'grn' },
];
const CATEGORY_COLOR: Record<PortalCat, string> = Object.fromEntries(
  PORTAL_CATEGORIES.map((c) => [c.id, c.color])
) as Record<PortalCat, string>;

export default function PortalManager() {
  const [items, setItems] = useState<PortalItem[]>([]);
  const [isEditing, setIsEditing] = useState<string | null>(null);
  const [editingItem, setEditingItem] = useState<Partial<PortalItem>>({});

  // Copy/Paste states
  const [copiedPortalItem, setCopiedPortalItem] = useState<PortalItem | null>(null);
  const [copiedSubItem, setCopiedSubItem] = useState<PortalSubItem | null>(null);
  const [copiedChildItem, setCopiedChildItem] = useState<PortalChildItem | null>(null);
  const [copiedGrandChildItem, setCopiedGrandChildItem] = useState<PortalGrandChildItem | null>(null);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  const showToast = (msg: string) => {
    setToastMessage(msg);
    setTimeout(() => {
      setToastMessage(prev => prev === msg ? null : prev);
    }, 2500);
  };

  useEffect(() => {
    const q = query(collection(db, 'portal_items'), orderBy('category'), orderBy('order'));
    return onSnapshot(q, (snapshot) => {
      setItems(snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as PortalItem)));
    });
  }, []);

  const handleSave = async () => {
    try {
      const rawData = {
        ...editingItem,
        updatedAt: serverTimestamp(),
      };
      delete (rawData as any).id;

      const data = cleanUndefined(rawData);

      if (isEditing === 'new') {
        await addDoc(collection(db, 'portal_items'), data);
      } else if (isEditing) {
        await updateDoc(doc(db, 'portal_items', isEditing), data);
      }
      setIsEditing(null);
    } catch (error) {
      console.error("Error saving portal item:", error);
    }
  };

  const handleDelete = async (id: string) => {
    console.log("Delete button clicked for ID:", id);
    // Removed window.confirm due to environment issues
    
    try {
      console.log("Calling Firestore deleteDoc for path: portal_items/" + id);
      await deleteDoc(doc(db, 'portal_items', id));
      console.log("Delete successful in Firestore");
      alert("Đã xóa mục thành công!");
    } catch (error: any) {
      console.error("Error deleting portal item:", error);
      alert("Lỗi khi xóa: " + (error.message || "Không xác định"));
    }
  };

  const startEdit = (item: PortalItem) => {
    setIsEditing(item.id);
    setEditingItem(JSON.parse(JSON.stringify(item))); // Deep clone for safety with nested objects
  };

  const startAdd = (category: PortalCat) => {
    setIsEditing('new');
    setEditingItem({
      category,
      num: '01',
      title: '',
      badge: 'Link',
      color: CATEGORY_COLOR[category],
      order: 1,
      subItems: []
    });
  };

  const addSubItem = () => {
    setEditingItem(prev => {
      const subItems = [...(prev.subItems || [])];
      subItems.push({ icon: '📄', label: '' });
      return { ...prev, subItems };
    });
  };

  const removeSubItem = (index: number) => {
    setEditingItem(prev => {
      const subItems = [...(prev.subItems || [])];
      subItems.splice(index, 1);
      return { ...prev, subItems };
    });
  };

  const updateSubItem = (index: number, field: keyof PortalSubItem, value: any) => {
    setEditingItem(prev => {
      const subItems = [...(prev.subItems || [])];
      subItems[index] = { ...subItems[index], [field]: value };
      return { ...prev, subItems };
    });
  };

  const addChildItem = (subIdx: number) => {
    setEditingItem(prev => {
      const subItems = [...(prev.subItems || [])];
      const childItems = [...(subItems[subIdx].childItems || [])];
      childItems.push({ icon: '🔗', label: '', href: '' });
      subItems[subIdx] = { ...subItems[subIdx], childItems, href: undefined };
      return { ...prev, subItems };
    });
  };

  const removeChildItem = (subIdx: number, childIdx: number) => {
    setEditingItem(prev => {
      const subItems = [...(prev.subItems || [])];
      const childItems = [...(subItems[subIdx].childItems || [])];
      childItems.splice(childIdx, 1);
      subItems[subIdx] = { ...subItems[subIdx], childItems };
      return { ...prev, subItems };
    });
  };

  const updateChildItem = (subIdx: number, childIdx: number, field: keyof PortalChildItem, value: any) => {
    setEditingItem(prev => {
      const subItems = [...(prev.subItems || [])];
      const childItems = [...(subItems[subIdx].childItems || [])];
      childItems[childIdx] = { ...childItems[childIdx], [field]: value };
      subItems[subIdx] = { ...subItems[subIdx], childItems };
      return { ...prev, subItems };
    });
  };

  const updateChildItemMultiple = (subIdx: number, childIdx: number, updates: Partial<PortalChildItem>) => {
    setEditingItem(prev => {
      const subItems = [...(prev.subItems || [])];
      const childItems = [...(subItems[subIdx].childItems || [])];
      childItems[childIdx] = { ...childItems[childIdx], ...updates };
      subItems[subIdx] = { ...subItems[subIdx], childItems };
      return { ...prev, subItems };
    });
  };

  const addGrandChildItem = (subIdx: number, childIdx: number) => {
    setEditingItem(prev => {
      const subItems = [...(prev.subItems || [])];
      const childItems = [...(subItems[subIdx].childItems || [])];
      const grandChildItems = [...(childItems[childIdx].grandChildItems || [])];
      grandChildItems.push({ icon: '🔗', label: '', href: '' });
      childItems[childIdx] = { ...childItems[childIdx], grandChildItems, href: undefined };
      subItems[subIdx] = { ...subItems[subIdx], childItems };
      return { ...prev, subItems };
    });
  };

  const removeGrandChildItem = (subIdx: number, childIdx: number, grandIdx: number) => {
    setEditingItem(prev => {
      const subItems = [...(prev.subItems || [])];
      const childItems = [...(subItems[subIdx].childItems || [])];
      const grandChildItems = [...(childItems[childIdx].grandChildItems || [])];
      grandChildItems.splice(grandIdx, 1);
      childItems[childIdx] = { ...childItems[childIdx], grandChildItems };
      subItems[subIdx] = { ...subItems[subIdx], childItems };
      return { ...prev, subItems };
    });
  };

  const updateGrandChildItem = (subIdx: number, childIdx: number, grandIdx: number, field: keyof PortalGrandChildItem, value: string) => {
    setEditingItem(prev => {
      const subItems = [...(prev.subItems || [])];
      const childItems = [...(subItems[subIdx].childItems || [])];
      const grandChildItems = [...(childItems[childIdx].grandChildItems || [])];
      grandChildItems[grandIdx] = { ...grandChildItems[grandIdx], [field]: value };
      childItems[childIdx] = { ...childItems[childIdx], grandChildItems };
      subItems[subIdx] = { ...subItems[subIdx], childItems };
      return { ...prev, subItems };
    });
  };

  const moveSubItem = (index: number, direction: 'up' | 'down') => {
    setEditingItem(prev => {
      const subItems = [...(prev.subItems || [])];
      const targetIndex = direction === 'up' ? index - 1 : index + 1;
      if (targetIndex < 0 || targetIndex >= subItems.length) return prev;
      const temp = subItems[index];
      subItems[index] = subItems[targetIndex];
      subItems[targetIndex] = temp;
      return { ...prev, subItems };
    });
  };

  const moveChildItem = (subIdx: number, childIdx: number, direction: 'up' | 'down') => {
    setEditingItem(prev => {
      const subItems = [...(prev.subItems || [])];
      const childItems = [...(subItems[subIdx].childItems || [])];
      const targetIndex = direction === 'up' ? childIdx - 1 : childIdx + 1;
      if (targetIndex < 0 || targetIndex >= childItems.length) return prev;
      const temp = childItems[childIdx];
      childItems[childIdx] = childItems[targetIndex];
      childItems[targetIndex] = temp;
      subItems[subIdx] = { ...subItems[subIdx], childItems };
      return { ...prev, subItems };
    });
  };

  const moveGrandChildItem = (subIdx: number, childIdx: number, grandIdx: number, direction: 'up' | 'down') => {
    setEditingItem(prev => {
      const subItems = [...(prev.subItems || [])];
      const childItems = [...(subItems[subIdx].childItems || [])];
      const grandChildItems = [...(childItems[childIdx].grandChildItems || [])];
      const targetIndex = direction === 'up' ? grandIdx - 1 : grandIdx + 1;
      if (targetIndex < 0 || targetIndex >= grandChildItems.length) return prev;
      const temp = grandChildItems[grandIdx];
      grandChildItems[grandIdx] = grandChildItems[targetIndex];
      grandChildItems[targetIndex] = temp;
      childItems[childIdx] = { ...childItems[childIdx], grandChildItems };
      subItems[subIdx] = { ...subItems[subIdx], childItems };
      return { ...prev, subItems };
    });
  };

  const demoteSubItem = (index: number) => {
    if (index <= 0) return;
    setEditingItem(prev => {
      const subItems = [...(prev.subItems || [])];
      const itemToDemote = subItems[index];
      const parentSub = subItems[index - 1];

      const grandChildren: PortalGrandChildItem[] = [];
      if (itemToDemote.childItems && itemToDemote.childItems.length > 0) {
        for (const c of itemToDemote.childItems) {
          grandChildren.push({
            icon: c.icon || '🔗',
            label: c.label || '',
            href: c.href || ''
          });
          if (c.grandChildItems && c.grandChildItems.length > 0) {
            for (const gc of c.grandChildItems) {
              grandChildren.push({
                icon: gc.icon || '🔗',
                label: gc.label || '',
                href: gc.href || ''
              });
            }
          }
        }
      }

      const newChildItem: PortalChildItem = {
        icon: itemToDemote.icon || '📄',
        label: itemToDemote.label || '',
        ...(grandChildren.length > 0
          ? { grandChildItems: grandChildren, href: undefined }
          : { href: itemToDemote.href || '', grandChildItems: undefined })
      };

      const updatedParentSub: PortalSubItem = {
        ...parentSub,
        childItems: [...(parentSub.childItems || []), newChildItem],
        href: undefined
      };

      subItems[index - 1] = updatedParentSub;
      subItems.splice(index, 1);
      return { ...prev, subItems };
    });
  };

  const promoteChildItem = (subIdx: number, childIdx: number) => {
    setEditingItem(prev => {
      const subItems = [...(prev.subItems || [])];
      const parentSub = subItems[subIdx];
      const childItems = [...(parentSub.childItems || [])];
      const itemToPromote = childItems[childIdx];

      const convertedChildren: PortalChildItem[] = (itemToPromote.grandChildItems || []).map(gc => ({
        icon: gc.icon || '🔗',
        label: gc.label || '',
        href: gc.href || ''
      }));

      const newSubItem: PortalSubItem = {
        icon: itemToPromote.icon || '📄',
        label: itemToPromote.label || '',
        ...(convertedChildren.length > 0
          ? { childItems: convertedChildren, href: undefined }
          : { href: itemToPromote.href || '', childItems: undefined })
      };

      childItems.splice(childIdx, 1);
      subItems[subIdx] = {
        ...parentSub,
        childItems: childItems.length > 0 ? childItems : undefined
      };

      subItems.splice(subIdx + 1, 0, newSubItem);
      return { ...prev, subItems };
    });
  };

  const demoteChildItem = (subIdx: number, childIdx: number) => {
    if (childIdx <= 0) return;
    setEditingItem(prev => {
      const subItems = [...(prev.subItems || [])];
      const parentSub = subItems[subIdx];
      const childItems = [...(parentSub.childItems || [])];
      const itemToDemote = childItems[childIdx];
      const parentChild = childItems[childIdx - 1];

      const grandChildrenToAppend: PortalGrandChildItem[] = [
        {
          icon: itemToDemote.icon || '🔗',
          label: itemToDemote.label || '',
          href: itemToDemote.href || ''
        },
        ...(itemToDemote.grandChildItems || [])
      ];

      const updatedParentChild: PortalChildItem = {
        ...parentChild,
        grandChildItems: [...(parentChild.grandChildItems || []), ...grandChildrenToAppend],
        href: undefined
      };

      childItems[childIdx - 1] = updatedParentChild;
      childItems.splice(childIdx, 1);
      subItems[subIdx] = { ...parentSub, childItems };
      return { ...prev, subItems };
    });
  };

  const promoteGrandChildItem = (subIdx: number, childIdx: number, grandIdx: number) => {
    setEditingItem(prev => {
      const subItems = [...(prev.subItems || [])];
      const parentSub = subItems[subIdx];
      const childItems = [...(parentSub.childItems || [])];
      const parentChild = childItems[childIdx];
      const grandChildItems = [...(parentChild.grandChildItems || [])];
      const itemToPromote = grandChildItems[grandIdx];

      const newChildItem: PortalChildItem = {
        icon: itemToPromote.icon || '🔗',
        label: itemToPromote.label || '',
        href: itemToPromote.href || ''
      };

      grandChildItems.splice(grandIdx, 1);
      childItems[childIdx] = {
        ...parentChild,
        grandChildItems: grandChildItems.length > 0 ? grandChildItems : undefined
      };

      childItems.splice(childIdx + 1, 0, newChildItem);
      subItems[subIdx] = { ...parentSub, childItems };
      return { ...prev, subItems };
    });
  };

  // Level 1 (PortalItem) Copy/Paste/Duplicate
  const duplicatePortalItem = async (item: PortalItem) => {
    try {
      const rawData = {
        ...item,
        title: `${item.title} (Bản sao)`,
        order: (item.order || 0) + 1,
        updatedAt: serverTimestamp()
      };
      delete (rawData as any).id;
      const data = cleanUndefined(rawData);
      await addDoc(collection(db, 'portal_items'), data);
      showToast(`Đã nhân bản mục "${item.title}"!`);
    } catch (err: any) {
      console.error("Error duplicating portal item:", err);
      alert("Lỗi khi sao chép: " + (err.message || ""));
    }
  };

  const copyPortalItem = (item: PortalItem) => {
    setCopiedPortalItem(JSON.parse(JSON.stringify(item)));
    showToast(`Đã copy mục Cấp 1 "${item.title}"!`);
  };

  const pastePortalItem = async (targetCategory: PortalCat) => {
    if (!copiedPortalItem) return;
    try {
      const rawData = {
        ...copiedPortalItem,
        category: targetCategory,
        title: `${copiedPortalItem.title} (Bản sao)`,
        updatedAt: serverTimestamp()
      };
      delete (rawData as any).id;
      const data = cleanUndefined(rawData);
      await addDoc(collection(db, 'portal_items'), data);
      showToast(`Đã dán mục Cấp 1 vào nhóm!`);
    } catch (err: any) {
      console.error("Error pasting portal item:", err);
      alert("Lỗi khi dán: " + (err.message || ""));
    }
  };

  // Level 2 (SubItem) Copy/Paste/Duplicate
  const copySubItem = (subIdx: number) => {
    const subItems = editingItem.subItems || [];
    if (subItems[subIdx]) {
      setCopiedSubItem(JSON.parse(JSON.stringify(subItems[subIdx])));
      showToast(`Đã copy mục Cấp 2 "${subItems[subIdx].label || 'Mục'}"!`);
    }
  };

  const duplicateSubItem = (subIdx: number) => {
    setEditingItem(prev => {
      const subItems = [...(prev.subItems || [])];
      const clone = JSON.parse(JSON.stringify(subItems[subIdx]));
      if (clone.label) clone.label = `${clone.label} (Bản sao)`;
      subItems.splice(subIdx + 1, 0, clone);
      return { ...prev, subItems };
    });
    showToast("Đã nhân bản mục Cấp 2!");
  };

  const pasteSubItem = (targetIndex?: number) => {
    if (!copiedSubItem) return;
    setEditingItem(prev => {
      const subItems = [...(prev.subItems || [])];
      const clone = JSON.parse(JSON.stringify(copiedSubItem));
      if (typeof targetIndex === 'number' && targetIndex >= 0) {
        subItems.splice(targetIndex + 1, 0, clone);
      } else {
        subItems.push(clone);
      }
      return { ...prev, subItems };
    });
    showToast("Đã dán mục Cấp 2 thành công!");
  };

  const convertPortalItemToSubItem = (item: PortalItem): PortalSubItem => {
    const childItems: PortalChildItem[] = (item.subItems || []).map(sub => ({
      icon: sub.icon || '📄',
      label: sub.label || '',
      href: sub.href,
      grandChildItems: (sub.childItems || []).map(child => ({
        icon: child.icon || '📄',
        label: child.label || '',
        href: child.href || '#'
      }))
    }));

    return {
      icon: '📄',
      label: item.title,
      href: childItems.length > 0 ? undefined : item.href,
      childItems: childItems.length > 0 ? childItems : undefined
    };
  };

  const pastePortalItemToPortalItemDirectly = async (targetItem: PortalItem) => {
    if (!copiedPortalItem || !targetItem.id) return;
    try {
      const newSubItem = convertPortalItemToSubItem(copiedPortalItem);
      const updatedSubItems = [...(targetItem.subItems || []), newSubItem];
      const ref = doc(db, 'portal_items', targetItem.id);
      await updateDoc(ref, {
        subItems: cleanUndefined(updatedSubItems),
        updatedAt: serverTimestamp()
      });
      showToast(`Đã dán mục Cấp 1 "${copiedPortalItem.title}" thành Cấp 2 vào "${targetItem.title}"!`);
    } catch (err: any) {
      console.error("Error pasting portal item into target item directly:", err);
      alert("Lỗi khi dán: " + (err.message || ""));
    }
  };

  const pastePortalItemAsSubItem = (targetIndex?: number) => {
    if (!copiedPortalItem) return;
    setEditingItem(prev => {
      const subItems = [...(prev.subItems || [])];
      const newSubItem = convertPortalItemToSubItem(copiedPortalItem);
      if (typeof targetIndex === 'number' && targetIndex >= 0) {
        subItems.splice(targetIndex + 1, 0, newSubItem);
      } else {
        subItems.push(newSubItem);
      }
      return { ...prev, subItems };
    });
    showToast(`Đã dán mục Cấp 1 "${copiedPortalItem.title}" thành Cấp 2!`);
  };

  const pasteSubItemToPortalItemDirectly = async (targetItem: PortalItem) => {
    if (!copiedSubItem || !targetItem.id) return;
    try {
      const updatedSubItems = [...(targetItem.subItems || []), JSON.parse(JSON.stringify(copiedSubItem))];
      const ref = doc(db, 'portal_items', targetItem.id);
      await updateDoc(ref, {
        subItems: cleanUndefined(updatedSubItems),
        updatedAt: serverTimestamp()
      });
      showToast(`Đã dán mục Cấp 2 "${copiedSubItem.label || 'Mục'}" vào "${targetItem.title}"!`);
    } catch (err: any) {
      console.error("Error pasting sub item directly:", err);
      alert("Lỗi khi dán: " + (err.message || ""));
    }
  };

  // Level 3 (ChildItem) Copy/Paste/Duplicate
  const copyChildItem = (subIdx: number, childIdx: number) => {
    const subItems = editingItem.subItems || [];
    const childItems = subItems[subIdx]?.childItems || [];
    if (childItems[childIdx]) {
      setCopiedChildItem(JSON.parse(JSON.stringify(childItems[childIdx])));
      showToast(`Đã copy mục Cấp 3 "${childItems[childIdx].label || 'Mục'}"!`);
    }
  };

  const duplicateChildItem = (subIdx: number, childIdx: number) => {
    setEditingItem(prev => {
      const subItems = [...(prev.subItems || [])];
      const childItems = [...(subItems[subIdx].childItems || [])];
      const clone = JSON.parse(JSON.stringify(childItems[childIdx]));
      if (clone.label) clone.label = `${clone.label} (Bản sao)`;
      childItems.splice(childIdx + 1, 0, clone);
      subItems[subIdx] = { ...subItems[subIdx], childItems };
      return { ...prev, subItems };
    });
    showToast("Đã nhân bản mục Cấp 3!");
  };

  const pasteChildItem = (subIdx: number, targetChildIdx?: number) => {
    if (!copiedChildItem) return;
    setEditingItem(prev => {
      const subItems = [...(prev.subItems || [])];
      const childItems = [...(subItems[subIdx].childItems || [])];
      const clone = JSON.parse(JSON.stringify(copiedChildItem));
      if (typeof targetChildIdx === 'number' && targetChildIdx >= 0) {
        childItems.splice(targetChildIdx + 1, 0, clone);
      } else {
        childItems.push(clone);
      }
      subItems[subIdx] = { ...subItems[subIdx], childItems, href: undefined };
      return { ...prev, subItems };
    });
    showToast("Đã dán mục Cấp 3 thành công!");
  };

  // Level 4 (GrandChildItem) Copy/Paste/Duplicate
  const copyGrandChildItem = (subIdx: number, childIdx: number, grandIdx: number) => {
    const subItems = editingItem.subItems || [];
    const childItems = subItems[subIdx]?.childItems || [];
    const grandChildItems = childItems[childIdx]?.grandChildItems || [];
    if (grandChildItems[grandIdx]) {
      setCopiedGrandChildItem(JSON.parse(JSON.stringify(grandChildItems[grandIdx])));
      showToast(`Đã copy mục Cấp 4 "${grandChildItems[grandIdx].label || 'Mục'}"!`);
    }
  };

  const duplicateGrandChildItem = (subIdx: number, childIdx: number, grandIdx: number) => {
    setEditingItem(prev => {
      const subItems = [...(prev.subItems || [])];
      const childItems = [...(subItems[subIdx].childItems || [])];
      const grandChildItems = [...(childItems[childIdx].grandChildItems || [])];
      const clone = JSON.parse(JSON.stringify(grandChildItems[grandIdx]));
      if (clone.label) clone.label = `${clone.label} (Bản sao)`;
      grandChildItems.splice(grandIdx + 1, 0, clone);
      childItems[childIdx] = { ...childItems[childIdx], grandChildItems };
      subItems[subIdx] = { ...subItems[subIdx], childItems };
      return { ...prev, subItems };
    });
    showToast("Đã nhân bản mục Cấp 4!");
  };

  const pasteGrandChildItem = (subIdx: number, childIdx: number, targetGrandIdx?: number) => {
    if (!copiedGrandChildItem) return;
    setEditingItem(prev => {
      const subItems = [...(prev.subItems || [])];
      const childItems = [...(subItems[subIdx].childItems || [])];
      const grandChildItems = [...(childItems[childIdx].grandChildItems || [])];
      const clone = JSON.parse(JSON.stringify(copiedGrandChildItem));
      if (typeof targetGrandIdx === 'number' && targetGrandIdx >= 0) {
        grandChildItems.splice(targetGrandIdx + 1, 0, clone);
      } else {
        grandChildItems.push(clone);
      }
      childItems[childIdx] = { ...childItems[childIdx], grandChildItems, href: undefined };
      subItems[subIdx] = { ...subItems[subIdx], childItems };
      return { ...prev, subItems };
    });
    showToast("Đã dán mục Cấp 4 thành công!");
  };

  const [isSeeding, setIsSeeding] = useState(false);

  const seedDefaultData = async () => {
    console.log("Starting seed process...");
    setIsSeeding(true);
    try {
      const batch = writeBatch(db);
      const collectionRef = collection(db, 'portal_items');
      
      const defaultData: Partial<PortalItem>[] = [
        // CATEGORY: KT
        { 
          category: 'kt', num: '01', title: 'Thông Số, Dữ Liệu Vận Hành', badge: '3 mục', color: 'red', order: 1,
          subItems: [
            { icon: '📋', label: 'Sổ Theo Dõi Bộ Giảm Chấn Máy Cắt Đầu Cực', href: 'https://script.google.com/macros/s/AKfycbxbCrj0GcDZVU22JSvzGqTpxzKli7bdaidAXTEsvqtsUmJqi93a1Zsb6nCMnehJbSA0/exec' },
            { icon: '🏭', label: '🏭 IALY', childItems: [{ icon: '📈', label: 'Chỉ Số Công Tơ', href: 'https://1drv.ms/x/c/2a1b09c9492ead27/IQCEnUryp3JTTZZdANMs74kjAUWRa_WXkw9BbpwvWcdaySY?e=wCqUzx' }] },
            { icon: '🏭', label: '🏭 IALY Mở Rộng', childItems: [
              { icon: '⚙️', label: 'Thông Số Vận Hành', href: 'https://docs.google.com/spreadsheets/d/1tooj7-P3X7BUbVQG3tWb0Xb6iViv79AE/edit?gid=601098171' },
              { icon: '⚡', label: 'Chỉ Số Công Tơ', href: 'https://docs.google.com/spreadsheets/d/1pGjLm6NLnQnuw-GWdm5V26303Z8CBXytDC6e8pCyJkw/edit?gid=1373710817' }
            ]}
          ]
        },
        {
          category: 'kt', num: '02', title: 'Tài Liệu Vận Hành', badge: '7 mục', color: 'red', order: 2,
          subItems: [
            { icon: '📐', label: 'Bản Vẽ, Sơ Đồ Vận Hành', childItems: [{ icon: '🔗', label: 'IALY', href: 'https://drive.google.com/drive/folders/1R0PGbLy7L41UJZ1jndIGhGzFajmG8tW5' }, { icon: '🔗', label: 'IALY Mở Rộng', href: 'https://drive.google.com/drive/folders/1uNn4Gz5fsqWIR2vygSXl-RmtxtmXaR7N' }] },
            { icon: '📄', label: 'PTT, PCT', childItems: [{ icon: '🔗', label: 'IALY', href: 'https://drive.google.com/drive/folders/1ojnFvIK_n4G2vf5aWJV7xb5T8CoLnBkZ' }, { icon: '🔗', label: 'IALY Mở Rộng', href: 'https://drive.google.com/drive/folders/14zvRp0_eXZVlkf7MnUc3sjVQc_jUcVuv' }] },
            { icon: '📋', label: 'Quy Định', childItems: [{ icon: '🔗', label: 'IALY', href: 'https://drive.google.com/drive/folders/130iZxEu2QYcZRNKqVqIMobXMfYLygwut' }, { icon: '🔗', label: 'IALY Mở Rộng', href: 'https://drive.google.com/drive/folders/1Ex9GxPzkvn-31TU-g892LDek1ICu7lpz' }] },
            { icon: '🔄', label: 'Quy Trình', childItems: [{ icon: '🔗', label: 'IALY', href: 'https://drive.google.com/drive/folders/1KzfEPziCeTDssRwAUP97bFr-SQRomQxG' }, { icon: '🔗', label: 'IALY Mở Rộng', href: 'https://drive.google.com/drive/folders/1K2JBkP_UBqRVjKzpd5NOG2H620SjV1YM' }] },
            { icon: '🎯', label: 'Diễn Tập Xử Lý Sự Cố', childItems: [
              { icon: '📝', label: 'Đăng Ký Diễn Tập', href: 'https://docs.google.com/spreadsheets/d/1-8CmZ_WXu_PMJqky4tbyJw9f3tr7YvFg/edit' },
              { icon: '📂', label: 'Tài Liệu IALY', href: 'https://drive.google.com/drive/folders/1E6tia8Q9OOqWzVLtX6DY9Z-2HHvSQTNB' },
              { icon: '📂', label: 'Tài Liệu IALY MR', href: 'https://drive.google.com/drive/folders/1XolInfN6oemIf5-12DCa5ul9uJAna-Nb' }
            ]},
            { icon: '📌', label: 'PA Vận Hành, PAUCSC', href: 'https://drive.google.com/drive/folders/1XgfRZK2lSRBx9k6BM0f2ohRxxKwWL11_' },
            { icon: '🖼️', label: 'Hình Ảnh Thiết Bị', href: 'https://cmsihn-my.sharepoint.com/:f:/g/personal/phongdt_ialy_evn_com_vn/IgBQS4w4ZpMsTbSyh3Nw_vlrAQyh_cbsF2E0wunNzx3ahpc' }
          ]
        },
        {
          category: 'kt', num: '03', title: 'Kiểm Tra, Giám Sát Thiết Bị', badge: '2 mục', color: 'red', order: 3,
          subItems: [
            { icon: '🔍', label: 'Kiểm Tra Thiết Bị IALY', href: 'https://drive.google.com/drive/folders/1s2kDujtDHdIqyyw42p6FnurbjuHOEvzX' },
            { icon: '🔍', label: 'Kiểm Tra Thiết Bị IALY MR', href: 'https://script.google.com/macros/s/AKfycbzXw1lhW_EZTvpa-izGvwy694U7UI1p72gegmuE_MmsrQna2LvP98tf4PNuS1tPMsid/exec' }
          ]
        },
        {
          category: 'kt', num: '04', title: 'Nhật Ký Vận Hành, Sửa Chữa', badge: '3 mục', color: 'red', order: 4,
          subItems: [
            { icon: '📒', label: 'Nhật Ký Huy Động NSMO', href: 'https://docs.google.com/document/d/1dbG68KdXtm-JHKZUlB3bmD3K70u5HpRC/edit' },
            { icon: '📒', label: 'Nhật Ký Sửa Chữa', href: 'https://1drv.ms/x/c/c276a28b233ec5ac/IQCvDkX1K80nSbcdAUF7eSV8AWigSL5aZ3XY_WBuH9xPolM?e=XJ2vba' },
            { icon: '🧪', label: 'Nhật Ký (Thử Nghiệm)', href: 'https://cmsihn-my.sharepoint.com/:x:/r/personal/phongdt_ialy_evn_com_vn/Documents/41.%20Dung%20Chung%20VHIALY/4.%20App%20d%C3%B9ng%20chung%20PXVH%20Ialy/Nhat%20ky%20sua%20chua%20(Thu%20nghiem).xlsx?d=w9c05cb78d4c94dfc978f5b116e28c81a&csf=1&web=1&e=L7DH1k' }
          ]
        },
        {
          category: 'kt', num: '05', title: 'Sáng Kiến, Cải Tiến Kỹ Thuật', badge: '2 mục', color: 'red', order: 5,
          subItems: [
            { icon: '💡', label: 'Đề Xuất Các Giải Pháp', href: 'https://docs.google.com/spreadsheets/d/1i_6Cf_M5gZLRzjypYAjkmdpBn8IMg85J/edit' },
            { icon: '📈', label: 'Theo Dõi Sáng Kiến', href: 'https://docs.google.com/spreadsheets/d/1DEOmxuiR33qIwaYwk8-Oo7cBta_zG2S_/edit' }
          ]
        },
        {
          category: 'kt', num: '06', title: 'Tồn Tại Thiết Bị', badge: '4 mục', color: 'red', order: 6,
          subItems: [
            { icon: '🏭', label: 'IALY', href: 'https://cmsihn-my.sharepoint.com/:x:/r/personal/phongdt_ialy_evn_com_vn/Documents/41.%20Dung%20Chung%20VHIALY/4.%20App%20d%C3%B9ng%20chung%20PXVH%20Ialy/S%E1%BB%95%20l%C3%A0m%20vi%E1%BB%87c.xlsx?d=w8f87d4c4c6b143d992d4ef62362825e1&csf=1&web=1&e=h9Gyt1' },
            { icon: '🏭', label: 'IALY Mở Rộng', childItems: [
              { icon: '🔗', label: 'Tồn Tại Thiết Bị AH', href: 'https://docs.google.com/spreadsheets/d/1zu9oBVFiHrg_DDftq3CtrHxuyOcrgHp9/edit?gid=1692653087' },
              { icon: '🔗', label: 'Theo Dõi Tồn Tại IMR', href: 'https://docs.google.com/spreadsheets/d/19k2_MWH-5L27ANZiNET3rzGp6QOILzWW/edit?gid=1993960551' },
              { icon: '🔗', label: 'Tồn Tại IMR 04.2026', href: 'https://docs.google.com/spreadsheets/d/1ECvCkmkjTyyzxis5sjo-65HkBzO935f7/edit?gid=435248262' }
            ]}
          ]
        },
        { category: 'kt', num: '07', title: 'Danh Mục Tài Sản & TB.CTr', badge: 'Link', color: 'red', order: 7, href: 'https://docs.google.com/spreadsheets/d/1XclzSMqjCH5z_rYpvUpzdW9DSwRLdxRB/edit' },
        { category: 'kt', num: '08', title: 'Thông Tin Sự Cố', badge: 'Link', color: 'red', order: 8, href: 'https://cmsihn-my.sharepoint.com/:f:/r/personal/phongdt_ialy_evn_com_vn/Documents/41.%20Dung%20Chung%20VHIALY/4.%20App%20d%C3%B9ng%20chung%20PXVH%20Ialy/Th%C3%B4ng%20tin%20s%E1%BB%B1%20c%E1%BB%91?csf=1&web=1&e=5RldRa' },

        // CATEGORY: QT
        { category: 'qt', num: '01', title: 'Chỉ Tiêu Kinh Tế Kỹ Thuật', badge: 'Link', color: 'grn', order: 1, href: 'https://drive.google.com/drive/folders/1vljTtVGxHAz9iLyVNADL7rT648u2gY_X' },
        { category: 'qt', num: '02', title: 'KPI Phân Xưởng', badge: 'Link', color: 'grn', order: 2, href: 'https://drive.google.com/drive/folders/1sPbWy_9n0OgtIEP_gHf7i07aTGe5bWno' },
        { category: 'qt', num: '03', title: 'Nhiệm Vụ Trọng Tâm PXVH IALY', badge: 'Link', color: 'grn', order: 3, href: 'https://drive.google.com/drive/folders/1aqnQAXpW7zRsxbb72WLJUkj67lLw3p1s' },
        {
          category: 'qt', num: '04', title: 'Lịch Tuần, Theo Dõi Cơm Ca', badge: '3 mục', color: 'grn', order: 4,
          subItems: [
            { icon: '📅', label: 'Lịch Công Tác Tuần HC', href: 'https://drive.google.com/drive/folders/1SWAB8E6S1SDUcFhDk0XwLtcBpG-GS7Xy' },
            { icon: '📅', label: 'Lịch Công Tác Tuần Kíp', href: 'https://docs.google.com/spreadsheets/d/18D7dvEjtBK5Vf-rDHgeu9GOwsU2NAT_rQKZJhPOFjuQ/edit' },
            { icon: '🍱', label: 'Bảng Theo Dõi Cơm Ca', href: 'https://script.google.com/macros/s/AKfycbwo8YVh0YbMLg3KSMoULVRG3moktSEodmY-H3ppk1ZJ0iia6hKxC-xkCKi6-WtKlBpG/exec' }
          ]
        },
        {
          category: 'qt', num: '05', title: 'Link Phản Ánh, Đề Xuất', badge: '2 mục', color: 'grn', order: 5,
          subItems: [
            { icon: '💬', label: 'Link Phản Ánh, Góp Ý', href: 'https://drive.google.com/drive/folders/1fSLUJFBRACJdyFy6ezbxg1XhXDFCnkia' },
            { icon: '✍️', label: 'Góp Ý Quy Trình, Quy Định', href: 'https://docs.google.com/document/d/1e5kKATyn7GnpaUe49BALOvm_tMfwk1TodfQprkUKlzI/edit' }
          ]
        },
        { category: 'qt', num: '06', title: 'Tạo Lịch Đổi Ca, Đơn Nghỉ Phép', badge: 'Link', color: 'grn', order: 6, href: 'https://ltc.pxvhialy.vn/' },
        { category: 'qt', num: '07', title: 'Lệnh Hành Chính, Lệnh Kỹ Thuật', badge: 'Link', color: 'grn', order: 7, href: 'https://docs.google.com/spreadsheets/d/1CniRcNXsQk_Tmgzic8XRN9rmEDZBG545/edit?gid=1608148786' },

        // CATEGORY: AT
        { category: 'at', num: '01', title: 'Tồn Tại, Điểm Không Phù Hợp', badge: 'Link', color: 'blu', order: 1, href: 'https://sites.google.com/view/ialymr2026' },
        {
          category: 'at', num: '02', title: 'Công Tác Môi Trường', badge: '2 mục', color: 'blu', order: 2,
          subItems: [
            { icon: '🌿', label: 'IALY', href: 'https://sites.google.com/view/ialy/cong-tac-moi-truong-1' },
            { icon: '🌿', label: 'IALY Mở Rộng', href: 'https://sites.google.com/view/ialy/cong-tac-moi-truong' }
          ]
        },
        { category: 'at', num: '03', title: 'PCTT & TKCN', badge: 'Link', color: 'blu', order: 3, href: 'https://drive.google.com/drive/folders/1xSU7ED0JQLsNwSLkCfZw4RrIUYlKhtOI' },
        {
          category: 'at', num: '04', title: 'An Toàn Vệ Sinh Lao Động', badge: '5 mục', color: 'blu', order: 4,
          subItems: [
            { icon: '📋', label: 'Kiến Nghị Của An Toàn Viên', href: 'https://docs.google.com/document/d/1UuomnSgMttRdUefrsLtbx10mm_E-JXjo/edit' },
            { icon: '📋', label: 'Biên Bản Phổ Biến ATVSLĐ', href: 'https://drive.google.com/drive/folders/1-RtBoAc_tAw0cTXziqjO8FSmg_bCOd1x' },
            { icon: '✅', label: 'Hậu Kiểm PCT, LCT', href: 'https://docs.google.com/spreadsheets/d/1G-lCDwCpmT1UdmhiCNOb7o-ZneZdQja2iREI8k8ahQA/edit?gid=500441660' },
            { icon: '⭐', label: 'Thực Hành Tốt 5S', href: 'https://drive.google.com/drive/folders/1TKTNvd059wUAyU0qIJJD8CQSN0i5VodN' },
            { icon: '🔥', label: 'Công Tác PCCC & CNCH', childItems: [
              { icon: '🔗', label: 'IALY', href: 'https://sites.google.com/view/ialy/cong-tac-pccc-1' },
              { icon: '🔗', label: 'IALY Mở Rộng', href: 'https://sites.google.com/view/ialy/cong-tac-pccc' }
            ]}
          ]
        },
        {
          category: 'at', num: '05', title: 'Nhận Diện Mối Nguy — ĐGRR', badge: '2 mục', color: 'blu', order: 5,
          subItems: [
            { icon: '🔎', label: 'IALY', href: 'https://drive.google.com/drive/folders/1BwdrRU2_wrBk_t9lZle0P0I0T1a24u1_' },
            { icon: '🔎', label: 'IALY Mở Rộng', href: 'https://drive.google.com/drive/folders/1PWsG3ljx97TARKo-zyLWvNAbgSa8HLRE' }
          ]
        },
        { category: 'at', num: '06', title: 'HSE', badge: 'Link', color: 'blu', order: 6, href: 'https://drive.google.com/drive/folders/1wLDX5W6WfKA9pXzb-K7sXrfhai3fBHux' },
        { category: 'at', num: '07', title: 'Theo Dõi Phong Trào Diệt Chuột', badge: 'Link', color: 'blu', order: 7, href: 'https://cdbpialy.vercel.app/' }
      ];

      for (const item of defaultData) {
        const newDocRef = doc(collection(db, 'portal_items'));
        batch.set(newDocRef, {
          ...item,
          updatedAt: serverTimestamp()
        });
      }
      
      console.log("Committing batch...");
      await batch.commit();
      console.log("Batch committed successfully!");
      alert("Đã khởi tạo dữ liệu mặc định thành công!");
    } catch (e: any) {
      console.error("Seed error:", e);
      alert("Lỗi khi khởi tạo dữ liệu: " + (e.message || "Không xác định"));
    } finally {
      setIsSeeding(false);
    }
  };

  const categories = PORTAL_CATEGORIES;

  return (
    <div className="flex flex-col gap-8 pb-20">
      <div className="flex justify-between items-center bg-white p-6 rounded-3xl border border-slate-100 shadow-sm">
        <div>
          <h2 className="text-2xl font-black text-slate-900 tracking-tight">QUẢN LÝ CỔNG THÔNG TIN</h2>
          <p className="text-xs text-slate-400 font-bold   mt-1">Hỗ trợ menu đa cấp (Cấp 1 - Cấp 2 - Cấp 3)</p>
        </div>
        <button 
          onClick={seedDefaultData}
          disabled={isSeeding}
          className="flex items-center gap-2 px-6 py-2.5 rounded-xl bg-slate-100 text-slate-600 text-xs font-black transition-all hover:bg-slate-200 disabled:opacity-50"
        >
          {isSeeding ? <RefreshCw size={14} className="animate-spin" /> : <RotateCcw size={14} />}
          Khởi tạo dữ liệu mẫu
        </button>
      </div>

      <div className="grid grid-cols-1 gap-12">
        {categories.map(cat => (
          <div key={cat.id} className="space-y-6">
            <div className="flex items-center justify-between border-b border-slate-100 pb-4 ml-2">
              <h3 className="text-lg font-black   text-slate-700 flex items-center gap-3">
                 <div className={`w-3 h-3 rounded-full bg-${cat.color}-500 shadow-lg shadow-${cat.color}-500/20`} />
                 {cat.label}
              </h3>
              <div className="flex items-center gap-2">
                {copiedPortalItem && (
                  <button 
                    onClick={() => pastePortalItem(cat.id as any)}
                    className="flex items-center gap-2 px-4 py-2.5 rounded-xl bg-amber-500 text-white text-xs font-black shadow-lg shadow-amber-500/30 hover:scale-105 active:scale-95 transition-all"
                    title={`Dán "${copiedPortalItem.title}" vào nhóm này`}
                  >
                    <ClipboardPaste size={14} /> Dán mục Cấp 1
                  </button>
                )}
                <button 
                  onClick={() => startAdd(cat.id as any)}
                  className={`flex items-center gap-2 px-6 py-2.5 rounded-xl text-white text-xs font-black transition-all ${
                    cat.color === 'red' ? 'bg-red-600 shadow-red-600/30' : 
                    cat.color === 'grn' ? 'bg-green-600 shadow-green-600/30' : 
                    'bg-blue-600 shadow-blue-600/30'
                  } shadow-xl hover:scale-105 active:scale-95`}
                >
                  <Plus size={14} /> Thêm mục chính (Cấp 1)
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
              {items.filter(i => i.category === cat.id).map(item => (
                <div key={item.id} className="bg-white p-6 rounded-[2.5rem] border border-slate-100 shadow-sm relative group hover:shadow-xl hover:-translate-y-1 transition-all overflow-hidden border-b-4 border-b-slate-50">
                  <div className="flex items-start justify-between gap-3 mb-4">
                    <div className="flex items-center gap-4 min-w-0 flex-1">
                      <div className={`w-10 h-10 shrink-0 rounded-2xl flex items-center justify-center text-xs font-black shadow-inner ${
                        item.color === 'red' ? 'bg-red-50 text-red-600' : 
                        item.color === 'grn' ? 'bg-green-50 text-green-600' : 
                        'bg-blue-50 text-blue-600'
                      }`}>{item.num}</div>
                      <div className="min-w-0">
                        <h4 className="font-black text-slate-800 text-[15px] leading-tight break-words">{item.title}</h4>
                        {item.badge && (
                          <span className="block truncate text-[13px] font-black text-slate-400 tracking-tighter" title={item.badge}>{item.badge}</span>
                        )}
                      </div>
                    </div>
                    <div className="flex gap-1 shrink-0">
                      <button type="button" onClick={() => duplicatePortalItem(item)} className="p-2 bg-slate-50 text-slate-400 hover:text-green-600 rounded-xl transition-colors" title="Nhân bản mục này ngay">
                        <Copy size={14} />
                      </button>
                      <button type="button" onClick={() => copyPortalItem(item)} className="p-2 bg-slate-50 text-slate-400 hover:text-amber-600 rounded-xl transition-colors" title="Copy vào bộ nhớ tạm">
                        <ClipboardPaste size={14} />
                      </button>
                      <button type="button" onClick={() => startEdit(item)} className="p-2 bg-slate-50 text-slate-400 hover:text-blue-600 rounded-xl transition-colors" title="Chỉnh sửa">
                        <Edit2 size={14} />
                      </button>
                      <button type="button" onClick={() => handleDelete(item.id)} className="p-2 bg-slate-50 text-slate-400 hover:text-red-600 rounded-xl transition-colors" title="Xóa">
                        <Trash2 size={14} />
                      </button>
                    </div>
                  </div>
                  
                  <div className="flex flex-col gap-1.5 mt-2">
                    {item.href ? (
                      <div className="text-[13px] text-slate-400 font-bold flex items-center gap-2 bg-slate-50/50 p-2 rounded-lg">
                        <ExternalLink size={10} className="text-blue-500" /> 
                        <span className="truncate">{item.href}</span>
                      </div>
                    ) : (
                      <div className="flex items-center gap-2 px-2">
                        <div className="flex -space-x-1.5 overflow-hidden">
                          {item.subItems?.map((_, i) => (
                            <div key={i} className="inline-block h-5 w-5 rounded-full ring-2 ring-white bg-slate-100 flex items-center justify-center text-[8px] font-black">{i+1}</div>
                          ))}
                        </div>
                        <span className="text-[13px] text-slate-400 font-black  tracking-tighter">
                          {item.subItems?.length || 0} mục cấp 2
                        </span>
                      </div>
                    )}

                    {copiedPortalItem && (
                      <button
                        type="button"
                        onClick={() => pastePortalItemToPortalItemDirectly(item)}
                        className="w-full mt-2 py-2 px-3 bg-blue-50 text-blue-700 hover:bg-blue-600 hover:text-white rounded-xl text-xs font-black flex items-center justify-center gap-1.5 transition-all border border-blue-300/60 border-dashed shadow-sm"
                        title={`Dán mục Cấp 1 "${copiedPortalItem.title}" làm Cấp 2 vào "${item.title}"`}
                      >
                        <ClipboardPaste size={13} /> Dán Cấp 1 ("{copiedPortalItem.title}") vào đây
                      </button>
                    )}

                    {copiedSubItem && (
                      <button
                        type="button"
                        onClick={() => pasteSubItemToPortalItemDirectly(item)}
                        className="w-full mt-2 py-2 px-3 bg-amber-50 text-amber-700 hover:bg-amber-500 hover:text-white rounded-xl text-xs font-black flex items-center justify-center gap-1.5 transition-all border border-amber-300/60 border-dashed shadow-sm"
                        title={`Dán mục Cấp 2 "${copiedSubItem.label || 'Mục'}" vào "${item.title}"`}
                      >
                        <ClipboardPaste size={13} /> Dán Cấp 2 ("{copiedSubItem.label || 'Mục'}")
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>
        ))}
      </div>

      <AnimatePresence>
        {isEditing && (
          <div className="fixed inset-0 z-[100] flex items-center justify-center p-4">
            <motion.div 
              initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
              onClick={() => setIsEditing(null)}
              className="absolute inset-0 bg-slate-900/60 backdrop-blur-md"
            />
            <motion.div 
              initial={{ scale: 0.95, opacity: 0, y: 30 }}
              animate={{ scale: 1, opacity: 1, y: 0 }}
              exit={{ scale: 0.95, opacity: 0, y: 20 }}
              className="bg-white w-full max-w-3xl rounded-[3rem] shadow-2xl relative z-10 overflow-hidden flex flex-col max-h-[90vh]"
            >
              <div className="p-8 border-b border-slate-50 flex items-center justify-between sticky top-0 bg-white z-20">
                <div>
                  <h3 className="text-xl font-black  tracking-tighter text-slate-900">
                    {isEditing === 'new' ? 'Cấu hình mục mới (Cấp 1)' : 'Chỉnh sửa mục chính'}
                  </h3>
                  <p className="text-[13px] font-black text-slate-400  ">Cấp 1 là Accordion chính ngoài giao diện</p>
                </div>
                <button onClick={() => setIsEditing(null)} className="p-3 hover:bg-slate-50 rounded-full transition-all hover:rotate-90">
                  <X size={20} />
                </button>
              </div>

              <div className="p-8 space-y-8 overflow-y-auto custom-scrollbar">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
                  <div className="space-y-3">
                    <label className="text-[13px] font-black   text-slate-400 ml-1">Số thứ tự hiển thị</label>
                    <input 
                      type="text" 
                      value={editingItem.num || ''} 
                      placeholder="01, 02..."
                      onChange={e => setEditingItem({...editingItem, num: e.target.value})}
                      className="w-full px-5 py-4 bg-slate-50 border border-slate-100 rounded-2xl text-sm font-black text-slate-900 focus:ring-4 focus:ring-blue-500/10 outline-none transition-all"
                    />
                  </div>
                  <div className="space-y-3">
                    <label className="text-[13px] font-black   text-slate-400 ml-1">Thứ tự sắp xếp (số)</label>
                    <input 
                      type="number" 
                      value={editingItem.order || 0} 
                      onChange={e => setEditingItem({...editingItem, order: parseInt(e.target.value)})}
                      className="w-full px-5 py-4 bg-slate-50 border border-slate-100 rounded-2xl text-sm font-black text-slate-900 focus:ring-4 focus:ring-blue-500/10 outline-none transition-all"
                    />
                  </div>
                </div>

                <div className="space-y-3">
                  <label className="text-[13px] font-black   text-slate-400 ml-1">Tiêu đề mục (Cấp 1)</label>
                  <input 
                    type="text" 
                    placeholder="Nhập tiêu đề mục chính..."
                    value={editingItem.title || ''} 
                    onChange={e => setEditingItem({...editingItem, title: e.target.value})}
                    className="w-full px-5 py-4 bg-slate-50 border border-slate-100 rounded-2xl text-base font-black text-slate-900 focus:ring-4 focus:ring-blue-500/10 outline-none transition-all"
                  />
                </div>

                <div className="grid grid-cols-2 gap-8">
                  <div className="space-y-3">
                    <label className="text-[13px] font-black   text-slate-400 ml-1">Nhãn hiển thị (Badge)</label>
                    <input 
                      type="text" 
                      value={editingItem.badge || ''} 
                      placeholder="Link, 2 mục..."
                      onChange={e => setEditingItem({...editingItem, badge: e.target.value})}
                      className="w-full px-5 py-4 bg-slate-50 border border-slate-100 rounded-2xl text-sm font-bold text-slate-900"
                    />
                  </div>
                  <div className="space-y-3">
                    <label className="text-[13px] font-black   text-slate-400 ml-1">Cấu trúc nội dung</label>
                    <div className="flex p-1 bg-slate-100 rounded-2xl gap-1">
                      <button 
                        onClick={() => setEditingItem({...editingItem, href: '', subItems: []})}
                        className={`flex-1 py-3 rounded-xl text-[13px] font-black  transition-all ${
                          !editingItem.subItems?.length ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-400'
                        }`}
                      >Link trực tiếp</button>
                      <button 
                         onClick={() => setEditingItem({...editingItem, href: undefined, subItems: editingItem.subItems?.length ? editingItem.subItems : [{icon:'📄', label:''}]})}
                        className={`flex-1 py-3 rounded-xl text-[13px] font-black  transition-all ${
                          editingItem.subItems?.length ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-400'
                        }`}
                      >Đa cấp</button>
                    </div>
                  </div>
                </div>

                {(!editingItem.subItems || editingItem.subItems.length === 0) ? (
                  <div className="space-y-3 bg-blue-50/50 p-6 rounded-[2rem] border border-blue-100 shadow-inner">
                    <label className="text-[13px] font-black   text-blue-400 ml-1">Đường dẫn trực tiếp (Cấp 1)</label>
                    <div className="relative">
                      <input 
                        type="text" 
                        value={editingItem.href || ''} 
                        placeholder="https://..."
                        onChange={e => setEditingItem({...editingItem, href: e.target.value})}
                        className="w-full px-5 py-4 bg-white border border-blue-100 rounded-2xl text-sm font-medium text-blue-900 focus:ring-4 focus:ring-blue-500/20 outline-none"
                      />
                      <ExternalLink size={18} className="absolute right-5 top-1/2 -translate-y-1/2 text-blue-300" />
                    </div>
                  </div>
                ) : (
                  <div className="space-y-6">
                    <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                      <div className="flex items-center gap-2">
                        <ChevronDown size={16} className="text-slate-400" />
                        <label className="text-[13px] font-black   text-slate-600">Danh sách mục con cấp 2</label>
                      </div>
                      <div className="flex items-center gap-2">
                        {copiedPortalItem && (
                          <button 
                            type="button"
                            onClick={() => pastePortalItemAsSubItem()}
                            className="flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-blue-600 text-white text-[13px] font-black  hover:scale-105 active:scale-95 transition-all shadow-md shadow-blue-600/20"
                            title={`Dán mục Cấp 1 "${copiedPortalItem.title}" thành mục Cấp 2`}
                          >
                            <ClipboardPaste size={10} /> Dán Cấp 1 ({copiedPortalItem.title})
                          </button>
                        )}
                        {copiedSubItem && (
                          <button 
                            type="button"
                            onClick={() => pasteSubItem()}
                            className="flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-amber-500 text-white text-[13px] font-black  hover:scale-105 active:scale-95 transition-all shadow-md shadow-amber-500/20"
                            title={`Dán mục cấp 2 "${copiedSubItem.label || 'Mục'}"`}
                          >
                            <ClipboardPaste size={10} /> Dán Cấp 2 ({copiedSubItem.label || 'Mục'})
                          </button>
                        )}
                        <button 
                          type="button"
                          onClick={addSubItem}
                          className="flex items-center gap-1.5 px-4 py-1.5 rounded-full bg-slate-900 text-white text-[13px] font-black  hover:scale-105 active:scale-95 transition-all"
                        > <Plus size={10} /> Thêm cấp 2</button>
                      </div>
                    </div>
                    
                    <div className="space-y-8">
                      {editingItem.subItems.map((sub, idx) => (
                        <div key={idx} className="bg-slate-50/70 p-6 rounded-[2.5rem] border border-slate-200/60 relative group-sub shadow-sm">
                          <div className="absolute -top-3 left-6 px-3 py-1 bg-white border border-slate-200 rounded-lg text-[13px] font-black text-slate-400   shadow-sm">
                            Mục cấp 2 #{idx + 1}
                          </div>
                          
                          <div className="flex flex-col gap-4">
                            <div className="flex items-center gap-3">
                              <input 
                                type="text" 
                                value={sub.icon} 
                                onChange={e => updateSubItem(idx, 'icon', e.target.value)}
                                className="w-12 h-12 text-center bg-white border border-slate-200 rounded-2xl text-lg shadow-sm"
                              />
                              <input 
                                type="text" 
                                placeholder="Tiêu đề mục cấp 2..."
                                value={sub.label} 
                                onChange={e => updateSubItem(idx, 'label', e.target.value)}
                                className="flex-1 bg-white border border-slate-200 rounded-2xl px-5 h-12 text-sm font-black text-slate-900 focus:ring-4 focus:ring-blue-500/10 outline-none shadow-sm"
                              />
                              <div className="flex items-center gap-1 bg-white border border-slate-200 rounded-2xl px-2 h-12 shadow-sm">
                                <button
                                  type="button"
                                  onClick={() => duplicateSubItem(idx)}
                                  className="p-1.5 text-slate-400 hover:text-green-600 transition-colors"
                                  title="Nhân bản mục Cấp 2 này"
                                >
                                  <Copy size={16} />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => copySubItem(idx)}
                                  className="p-1.5 text-slate-400 hover:text-amber-600 transition-colors"
                                  title="Copy mục Cấp 2 vào bộ nhớ tạm"
                                >
                                  <ClipboardPaste size={16} />
                                </button>
                                <div className="w-[1px] h-5 bg-slate-200 mx-0.5" />
                                <button
                                  type="button"
                                  disabled={idx === 0}
                                  onClick={() => moveSubItem(idx, 'up')}
                                  className="p-1.5 text-slate-400 hover:text-blue-600 disabled:opacity-25 disabled:hover:text-slate-400 transition-colors"
                                  title="Di chuyển lên"
                                >
                                  <ArrowUp size={16} />
                                </button>
                                <button
                                  type="button"
                                  disabled={idx === (editingItem.subItems?.length || 0) - 1}
                                  onClick={() => moveSubItem(idx, 'down')}
                                  className="p-1.5 text-slate-400 hover:text-blue-600 disabled:opacity-25 disabled:hover:text-slate-400 transition-colors"
                                  title="Di chuyển xuống"
                                >
                                  <ArrowDown size={16} />
                                </button>
                                <div className="w-[1px] h-5 bg-slate-200 mx-0.5" />
                                <button
                                  type="button"
                                  disabled={idx === 0}
                                  onClick={() => demoteSubItem(idx)}
                                  className="p-1.5 text-slate-400 hover:text-amber-600 disabled:opacity-25 disabled:hover:text-slate-400 transition-colors"
                                  title="Hạ xuống Cấp 3 (thành mục con của mục cấp 2 phía trên)"
                                >
                                  <CornerDownRight size={16} />
                                </button>
                              </div>
                              <button type="button" onClick={() => removeSubItem(idx)} className="p-3 text-slate-300 hover:text-red-500 transition-colors" title="Xóa mục cấp 2">
                                <Trash2 size={18} />
                              </button>
                            </div>

                            <div className="flex items-center gap-4 px-2">
                                <label className="text-[13px] font-black text-slate-400  ">Loại cấp 2:</label>
                                <div className="flex gap-4">
                                    <label className="flex items-center gap-2 cursor-pointer">
                                        <input 
                                            type="radio" 
                                            name={`sub-type-${idx}`}
                                            checked={sub.childItems === undefined || sub.childItems === null}
                                            onChange={() => updateSubItem(idx, 'childItems', undefined)}
                                            className="w-4 h-4 text-blue-600 focus:ring-blue-500"
                                        />
                                        <span className="text-[13px] font-bold text-slate-600">Link trực tiếp</span>
                                    </label>
                                    <label className="flex items-center gap-2 cursor-pointer">
                                        <input 
                                            type="radio" 
                                            name={`sub-type-${idx}`}
                                            checked={sub.childItems !== undefined && sub.childItems !== null}
                                            onChange={() => updateSubItem(idx, 'childItems', [{icon: '🔗', label: '', href: ''}])}
                                            className="w-4 h-4 text-blue-600 focus:ring-blue-500"
                                        />
                                        <span className="text-[13px] font-bold text-slate-600">Có mục con cấp 3</span>
                                    </label>
                                </div>
                            </div>

                            {(sub.childItems === undefined || sub.childItems === null) ? (
                              <div className="relative ml-2">
                                <input 
                                  type="text" 
                                  placeholder="Đường dẫn mục cấp 2 (Link)..."
                                  value={sub.href || ''} 
                                  onChange={e => updateSubItem(idx, 'href', e.target.value)}
                                  className="w-full bg-white border border-slate-200 rounded-2xl px-5 h-11 text-xs text-blue-900 font-bold shadow-sm"
                                />
                                <ExternalLink size={14} className="absolute right-4 top-1/2 -translate-y-1/2 text-slate-200" />
                              </div>
                            ) : (
                                <div className="ml-8 space-y-4 pt-2 border-l-2 border-slate-200 pl-6">
                                    <div className="flex items-center justify-between">
                                        <span className="text-[13px] font-black text-slate-400   flex items-center gap-2">
                                            <Layers size={10} /> Danh sách cấp 3
                                        </span>
                                        <div className="flex items-center gap-2">
                                            {copiedChildItem && (
                                                <button
                                                    type="button"
                                                    onClick={() => pasteChildItem(idx)}
                                                    className="text-[13px] font-black text-amber-600 bg-amber-50 px-2.5 py-1 rounded-full  hover:bg-amber-100 transition-colors flex items-center gap-1"
                                                    title={`Dán mục cấp 3 "${copiedChildItem.label || 'Mục'}"`}
                                                >
                                                    <ClipboardPaste size={9} /> Dán Cấp 3
                                                </button>
                                            )}
                                            <button 
                                                type="button"
                                                onClick={() => addChildItem(idx)}
                                                className="text-[13px] font-black text-blue-600  hover:underline"
                                            >+ Thêm cấp 3</button>
                                        </div>
                                    </div>
                                    <div className="space-y-4">
                                        {sub.childItems.map((child, cIdx) => (
                                            <div key={cIdx} className="bg-white p-4 rounded-2xl border border-slate-200 shadow-xs space-y-3 relative">
                                                <div className="flex items-center gap-2">
                                                    <input 
                                                        type="text" 
                                                        value={child.icon} 
                                                        onChange={e => updateChildItem(idx, cIdx, 'icon', e.target.value)}
                                                        className="w-8 h-8 text-center bg-slate-50 border border-slate-200 rounded-lg text-xs"
                                                    />
                                                    <input 
                                                        type="text" 
                                                        placeholder="Tiêu đề cấp 3..."
                                                        value={child.label} 
                                                        onChange={e => updateChildItem(idx, cIdx, 'label', e.target.value)}
                                                        className="flex-1 bg-slate-50 border border-slate-200 rounded-lg px-3 py-1 text-[13px] font-black text-slate-900 outline-none"
                                                    />
                                                    <div className="flex items-center gap-0.5 bg-slate-50 border border-slate-200 rounded-lg px-1 py-0.5">
                                                        <button
                                                            type="button"
                                                            onClick={() => duplicateChildItem(idx, cIdx)}
                                                            className="p-1 text-slate-400 hover:text-green-600 transition-colors"
                                                            title="Nhân bản mục Cấp 3 này"
                                                        >
                                                            <Copy size={12} />
                                                        </button>
                                                        <button
                                                            type="button"
                                                            onClick={() => copyChildItem(idx, cIdx)}
                                                            className="p-1 text-slate-400 hover:text-amber-600 transition-colors"
                                                            title="Copy mục Cấp 3 vào bộ nhớ tạm"
                                                        >
                                                            <ClipboardPaste size={12} />
                                                        </button>
                                                        <div className="w-[1px] h-3 bg-slate-200 mx-0.5" />
                                                        <button
                                                            type="button"
                                                            disabled={cIdx === 0}
                                                            onClick={() => moveChildItem(idx, cIdx, 'up')}
                                                            className="p-1 text-slate-400 hover:text-blue-600 disabled:opacity-25 disabled:hover:text-slate-400 transition-colors"
                                                            title="Di chuyển lên"
                                                        >
                                                            <ArrowUp size={13} />
                                                        </button>
                                                        <button
                                                            type="button"
                                                            disabled={cIdx === (sub.childItems?.length || 0) - 1}
                                                            onClick={() => moveChildItem(idx, cIdx, 'down')}
                                                            className="p-1 text-slate-400 hover:text-blue-600 disabled:opacity-25 disabled:hover:text-slate-400 transition-colors"
                                                            title="Di chuyển xuống"
                                                        >
                                                            <ArrowDown size={13} />
                                                        </button>
                                                        <div className="w-[1px] h-3 bg-slate-200 mx-0.5" />
                                                        <button
                                                            type="button"
                                                            onClick={() => promoteChildItem(idx, cIdx)}
                                                            className="p-1 text-slate-400 hover:text-blue-600 transition-colors"
                                                            title="Nâng lên Cấp 2"
                                                        >
                                                            <CornerUpLeft size={13} />
                                                        </button>
                                                        <button
                                                            type="button"
                                                            disabled={cIdx === 0}
                                                            onClick={() => demoteChildItem(idx, cIdx)}
                                                            className="p-1 text-slate-400 hover:text-amber-600 disabled:opacity-25 disabled:hover:text-slate-400 transition-colors"
                                                            title="Hạ xuống Cấp 4 (thành mục con của mục cấp 3 phía trên)"
                                                        >
                                                            <CornerDownRight size={13} />
                                                        </button>
                                                    </div>
                                                    <button 
                                                        type="button"
                                                        onClick={() => removeChildItem(idx, cIdx)}
                                                        className="p-1.5 text-slate-300 hover:text-red-500 transition-colors"
                                                    >
                                                        <Trash2 size={12} />
                                                    </button>
                                                </div>

                                                <div className="flex items-center gap-4 px-1.5">
                                                    <label className="text-[8px] font-black text-slate-400  ">Loại cấp 3:</label>
                                                    <div className="flex gap-4">
                                                        <label className="flex items-center gap-1.5 cursor-pointer">
                                                            <input 
                                                                type="radio" 
                                                                name={`child-type-${idx}-${cIdx}`}
                                                                checked={child.grandChildItems === undefined || child.grandChildItems === null}
                                                                onChange={() => {
                                                                  updateChildItemMultiple(idx, cIdx, { grandChildItems: undefined, href: '' });
                                                                }}
                                                                className="w-3.5 h-3.5 text-blue-600 focus:ring-blue-500"
                                                            />
                                                            <span className="text-[13px] font-bold text-slate-600">Link trực tiếp</span>
                                                        </label>
                                                        <label className="flex items-center gap-1.5 cursor-pointer">
                                                            <input 
                                                                type="radio" 
                                                                name={`child-type-${idx}-${cIdx}`}
                                                                checked={child.grandChildItems !== undefined && child.grandChildItems !== null}
                                                                onChange={() => {
                                                                  updateChildItemMultiple(idx, cIdx, { grandChildItems: [{icon: '🔗', label: '', href: ''}], href: undefined });
                                                                }}
                                                                className="w-3.5 h-3.5 text-blue-600 focus:ring-blue-500"
                                                            />
                                                            <span className="text-[13px] font-bold text-slate-600">Có mục con cấp 4</span>
                                                        </label>
                                                    </div>
                                                </div>

                                                {(child.grandChildItems === undefined || child.grandChildItems === null) ? (
                                                  <input 
                                                      type="text" 
                                                      placeholder="Link chi tiết cấp 3..."
                                                      value={child.href || ''} 
                                                      onChange={e => updateChildItem(idx, cIdx, 'href', e.target.value)}
                                                      className="w-full bg-slate-50 border border-slate-200 rounded-lg px-3 py-1.5 text-[13px] text-blue-900 font-bold outline-none"
                                                  />
                                                ) : (
                                                  <div className="ml-4 space-y-3 pt-2 border-l-2 border-slate-200 pl-4 bg-slate-50/50 p-3 rounded-xl border border-slate-200/50">
                                                    <div className="flex items-center justify-between">
                                                      <span className="text-[8px] font-black text-slate-400   flex items-center gap-1.5">
                                                        <Layers size={9} /> Danh sách cấp 4
                                                      </span>
                                                      <div className="flex items-center gap-2">
                                                        {copiedGrandChildItem && (
                                                          <button
                                                            type="button"
                                                            onClick={() => pasteGrandChildItem(idx, cIdx)}
                                                            className="text-[8px] font-black text-amber-600 bg-amber-50 px-2 py-0.5 rounded-full  hover:bg-amber-100 transition-colors flex items-center gap-1"
                                                            title={`Dán mục cấp 4 "${copiedGrandChildItem.label || 'Mục'}"`}
                                                          >
                                                            <ClipboardPaste size={8} /> Dán cấp 4
                                                          </button>
                                                        )}
                                                        <button 
                                                          type="button"
                                                          onClick={() => addGrandChildItem(idx, cIdx)}
                                                          className="text-[13px] font-black text-purple-600  hover:underline"
                                                        >+ Thêm cấp 4</button>
                                                      </div>
                                                    </div>
                                                    <div className="space-y-2">
                                                      {child.grandChildItems.map((grand, gIdx) => (
                                                        <div key={gIdx} className="flex items-center gap-1.5 bg-white p-2 rounded-xl border border-slate-200/60 shadow-xs">
                                                          <input 
                                                            type="text" 
                                                            value={grand.icon} 
                                                            onChange={e => updateGrandChildItem(idx, cIdx, gIdx, 'icon', e.target.value)}
                                                            className="w-7 h-7 text-center bg-slate-50 border border-slate-100 rounded-md text-xs outline-none"
                                                          />
                                                          <input 
                                                            type="text" 
                                                            placeholder="Tiêu đề cấp 4..."
                                                            value={grand.label} 
                                                            onChange={e => updateGrandChildItem(idx, cIdx, gIdx, 'label', e.target.value)}
                                                            className="flex-1 bg-slate-50 border border-slate-100 rounded-md px-2 py-1 text-[13px] font-black text-slate-900 outline-none"
                                                          />
                                                          <input 
                                                            type="text" 
                                                            placeholder="Link cấp 4..."
                                                            value={grand.href} 
                                                            onChange={e => updateGrandChildItem(idx, cIdx, gIdx, 'href', e.target.value)}
                                                            className="flex-1 bg-slate-50 border border-slate-100 rounded-md px-2 py-1 text-[13px] text-blue-900 font-bold outline-none"
                                                          />
                                                          <div className="flex items-center gap-0.5 bg-slate-50 border border-slate-100 rounded-md px-0.5 py-0.5">
                                                            <button 
                                                              type="button"
                                                              onClick={() => duplicateGrandChildItem(idx, cIdx, gIdx)}
                                                              className="p-0.5 text-slate-400 hover:text-green-600 transition-colors"
                                                              title="Nhân bản mục Cấp 4 này"
                                                            >
                                                              <Copy size={11} />
                                                            </button>
                                                            <button 
                                                              type="button"
                                                              onClick={() => copyGrandChildItem(idx, cIdx, gIdx)}
                                                              className="p-0.5 text-slate-400 hover:text-amber-600 transition-colors"
                                                              title="Copy mục Cấp 4 vào bộ nhớ tạm"
                                                            >
                                                              <ClipboardPaste size={11} />
                                                            </button>
                                                            <div className="w-[1px] h-3 bg-slate-200 mx-0.5" />
                                                            <button 
                                                              type="button"
                                                              disabled={gIdx === 0}
                                                              onClick={() => moveGrandChildItem(idx, cIdx, gIdx, 'up')}
                                                              className="p-0.5 text-slate-400 hover:text-blue-600 disabled:opacity-25 disabled:hover:text-slate-400 transition-colors"
                                                              title="Di chuyển lên"
                                                            >
                                                              <ArrowUp size={11} />
                                                            </button>
                                                            <button 
                                                              type="button"
                                                              disabled={gIdx === (child.grandChildItems?.length || 0) - 1}
                                                              onClick={() => moveGrandChildItem(idx, cIdx, gIdx, 'down')}
                                                              className="p-0.5 text-slate-400 hover:text-blue-600 disabled:opacity-25 disabled:hover:text-slate-400 transition-colors"
                                                              title="Di chuyển xuống"
                                                            >
                                                              <ArrowDown size={11} />
                                                            </button>
                                                            <div className="w-[1px] h-3 bg-slate-200 mx-0.5" />
                                                            <button
                                                              type="button"
                                                              onClick={() => promoteGrandChildItem(idx, cIdx, gIdx)}
                                                              className="p-0.5 text-slate-400 hover:text-blue-600 transition-colors"
                                                              title="Nâng lên Cấp 3"
                                                            >
                                                              <CornerUpLeft size={11} />
                                                            </button>
                                                          </div>
                                                          <button 
                                                            type="button"
                                                            onClick={() => removeGrandChildItem(idx, cIdx, gIdx)}
                                                            className="p-1 text-slate-300 hover:text-red-500 transition-colors"
                                                          >
                                                            <Trash2 size={10} />
                                                          </button>
                                                        </div>
                                                      ))}
                                                    </div>
                                                  </div>
                                                )}
                                            </div>
                                        ))}
                                    </div>
                                </div>
                            )}
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>

              <div className="p-8 border-t border-slate-50 bg-slate-50/50 flex gap-4 sticky bottom-0 z-20">
                <button 
                  onClick={() => setIsEditing(null)}
                  className="flex-1 py-4 rounded-2xl text-sm font-black text-slate-500 bg-white border border-slate-200 hover:bg-slate-50 transition-all active:scale-95"
                >Hủy bỏ</button>
                <button 
                  onClick={handleSave}
                  className="flex-1 py-4 rounded-2xl text-sm font-black text-white bg-slate-900 shadow-2xl shadow-slate-900/20 hover:scale-[1.02] active:scale-95 transition-all"
                >Cập nhật nội dung</button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* Floating Clipboard Status Bar */}
      <AnimatePresence>
        {(copiedPortalItem || copiedSubItem || copiedChildItem || copiedGrandChildItem) && (
          <motion.div 
            initial={{ opacity: 0, y: 30 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 30 }}
            className="fixed bottom-6 left-6 z-50 bg-slate-900 text-white px-5 py-3.5 rounded-2xl shadow-2xl border border-amber-500/40 flex items-center gap-4 text-xs font-bold max-w-xl"
          >
            <div className="flex items-center gap-2 text-amber-400 shrink-0">
              <ClipboardPaste size={16} className="animate-bounce" />
              <span>
                {copiedPortalItem ? `Đã copy Cấp 1: "${copiedPortalItem.title}"` : 
                 copiedSubItem ? `Đã copy Cấp 2: "${copiedSubItem.label || 'Mục'}"` : 
                 copiedChildItem ? `Đã copy Cấp 3: "${copiedChildItem.label || 'Mục'}"` : 
                 `Đã copy Cấp 4: "${copiedGrandChildItem?.label || 'Mục'}"`}
              </span>
            </div>
            <div className="text-[13px] text-slate-300 font-normal border-l border-slate-700 pl-3 hidden sm:block">
              {copiedPortalItem ? 'Bấm "Dán mục Cấp 1" ở tiêu đề nhóm HOẶC bấm "Dán Cấp 1" trên thẻ mục khác để lồng làm Cấp 2' :
               copiedSubItem ? 'Mở mục muốn dán hoặc bấm "Dán Cấp 2" trên thẻ' :
               'Mở mục Cấp 1 bất kỳ để Dán vào Cấp 2 tương ứng'}
            </div>
            <button 
              type="button"
              onClick={() => {
                setCopiedPortalItem(null);
                setCopiedSubItem(null);
                setCopiedChildItem(null);
                setCopiedGrandChildItem(null);
                showToast("Đã xóa bộ nhớ tạm");
              }}
              className="px-2.5 py-1 bg-red-500/20 text-red-300 hover:bg-red-500 hover:text-white rounded-lg text-[13px]  font-black transition-colors shrink-0"
            >
              Hủy
            </button>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Floating Toast Notification */}
      <AnimatePresence>
        {toastMessage && (
          <motion.div 
            initial={{ opacity: 0, y: 20, scale: 0.95 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 20, scale: 0.95 }}
            className="fixed bottom-6 right-6 z-50 bg-slate-900/95 text-white backdrop-blur-md px-5 py-3 rounded-2xl shadow-2xl border border-slate-700/50 flex items-center gap-3 text-xs font-bold"
          >
            <div className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
            <span>{toastMessage}</span>
          </motion.div>
        )}
      </AnimatePresence>
      
      <style>{`
        .custom-scrollbar::-webkit-scrollbar {
          width: 6px;
        }
        .custom-scrollbar::-webkit-scrollbar-track {
          background: transparent;
        }
        .custom-scrollbar::-webkit-scrollbar-thumb {
          background: #e3e9f1;
          border-radius: 10px;
        }
        .custom-scrollbar::-webkit-scrollbar-thumb:hover {
          background: #e3e9f1;
        }
      `}</style>
    </div>
  );
}
