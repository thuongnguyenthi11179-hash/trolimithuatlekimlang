import type { GradeLevel } from '../types/art';

export interface LocalGalleryItem {
  id: string;
  submissionId: string;
  artworkTitle: string;
  topic: string;
  gradeLevel: GradeLevel;
  classLabel: string;
  displayAuthor: string;
  curatorIntro: string;
  thumbnailDataUrl: string;
  totalScore: number;
  createdAtMs: number;
  isLocalUpload: true;
}

const DB_NAME = 'lkl_art_gallery_db';
const DB_VERSION = 1;
const STORE_NAME = 'artworks';
const FALLBACK_STORAGE_KEY = 'lkl_local_gallery_items_v1';

function openGalleryDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof window === 'undefined' || !('indexedDB' in window)) {
      reject(new Error('IndexedDB không khả dụng trên trình duyệt này.'));
      return;
    }

    const request = window.indexedDB.open(DB_NAME, DB_VERSION);

    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME, { keyPath: 'id' });
      }
    };

    request.onsuccess = () => resolve(request.result);
    request.onerror = () =>
      reject(request.error || new Error('Không thể mở kho lưu trữ bài vẽ cục bộ.'));
  });
}

function readFallbackStorage(): LocalGalleryItem[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(FALLBACK_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (item): item is LocalGalleryItem =>
        Boolean(item && typeof item.id === 'string' && typeof item.thumbnailDataUrl === 'string')
    );
  } catch {
    return [];
  }
}

function writeFallbackStorage(items: LocalGalleryItem[]): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(FALLBACK_STORAGE_KEY, JSON.stringify(items));
  } catch {
    // If localStorage quota is full, keep the most recent entries
    let trimmed = [...items];
    while (trimmed.length > 1) {
      trimmed = trimmed.slice(0, trimmed.length - 1);
      try {
        window.localStorage.setItem(FALLBACK_STORAGE_KEY, JSON.stringify(trimmed));
        return;
      } catch {
        // Keep trimming until it fits
      }
    }
    throw new Error('Bộ nhớ trình duyệt đã đầy, vui lòng xóa bớt ảnh cũ trước khi tải thêm.');
  }
}

export async function getLocalGalleryItems(): Promise<LocalGalleryItem[]> {
  const merged = new Map<string, LocalGalleryItem>();

  try {
    const db = await openGalleryDb();
    const idbItems = await new Promise<LocalGalleryItem[]>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const store = tx.objectStore(STORE_NAME);
      const req = store.getAll();
      req.onsuccess = () => resolve((req.result as LocalGalleryItem[]) || []);
      req.onerror = () => reject(req.error || new Error('Không thể đọc danh sách bài vẽ.'));
      tx.oncomplete = () => db.close();
      tx.onabort = () => db.close();
    });

    for (const item of idbItems) {
      if (item && typeof item.id === 'string') {
        merged.set(item.id, { ...item, isLocalUpload: true });
      }
    }
  } catch {
    // Fall back silently to localStorage if IndexedDB is blocked
  }

  for (const item of readFallbackStorage()) {
    if (!merged.has(item.id)) {
      merged.set(item.id, { ...item, isLocalUpload: true });
    }
  }

  return Array.from(merged.values()).sort((a, b) => (b.createdAtMs || 0) - (a.createdAtMs || 0));
}

export async function saveLocalGalleryItem(
  item: LocalGalleryItem,
  compactThumbnailDataUrl?: string
): Promise<void> {
  try {
    const db = await openGalleryDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      const store = tx.objectStore(STORE_NAME);
      store.put({ ...item, isLocalUpload: true });
      tx.oncomplete = () => {
        db.close();
        resolve();
      };
      tx.onerror = () => {
        db.close();
        reject(tx.error || new Error('Không thể lưu bài vẽ vào kho cục bộ.'));
      };
      tx.onabort = () => {
        db.close();
        reject(tx.error || new Error('Lưu bài vẽ bị gián đoạn.'));
      };
    });
    return;
  } catch {
    // Fall back to localStorage with compact thumbnail
    const fallbackItem: LocalGalleryItem = {
      ...item,
      thumbnailDataUrl: compactThumbnailDataUrl || item.thumbnailDataUrl,
      isLocalUpload: true,
    };
    const existing = readFallbackStorage().filter((x) => x.id !== fallbackItem.id);
    writeFallbackStorage([fallbackItem, ...existing]);
  }
}

export async function deleteLocalGalleryItem(id: string): Promise<void> {
  try {
    const db = await openGalleryDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      const store = tx.objectStore(STORE_NAME);
      store.delete(id);
      tx.oncomplete = () => {
        db.close();
        resolve();
      };
      tx.onerror = () => {
        db.close();
        reject(tx.error || new Error('Không thể xóa bài vẽ cục bộ.'));
      };
      tx.onabort = () => {
        db.close();
        reject(tx.error || new Error('Xóa bài vẽ bị gián đoạn.'));
      };
    });
  } catch {
    // Ignore IDB failure and continue cleaning localStorage
  }

  const remaining = readFallbackStorage().filter((item) => item.id !== id);
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(FALLBACK_STORAGE_KEY, JSON.stringify(remaining));
    } catch {
      // Ignore storage errors on delete
    }
  }
}
