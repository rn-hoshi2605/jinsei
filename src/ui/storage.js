// IndexedDB への保存（端末・ブラウザごとに進行中の人生を1件）
import { serialize, loadSave } from '../engine/save.js';

const DB_NAME = 'jinsei-nanshume';
const STORE = 'saves';
const KEY = 'current';

function openDb() {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('このブラウザでは端末内保存（IndexedDB）が使えません'));
      return;
    }
    const req = indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = () => req.result.createObjectStore(STORE);
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error || new Error('保存領域を開けません'));
    req.onblocked = () => reject(new Error('保存領域が他のタブで使用中です'));
  });
}

function tx(mode, fn) {
  return openDb().then(
    (db) =>
      new Promise((resolve, reject) => {
        const t = db.transaction(STORE, mode);
        const store = t.objectStore(STORE);
        let result;
        const r = fn(store);
        if (r) r.onsuccess = () => (result = r.result);
        t.oncomplete = () => {
          db.close();
          resolve(result);
        };
        t.onerror = () => {
          db.close();
          reject(t.error || new Error('保存に失敗しました'));
        };
        t.onabort = () => {
          db.close();
          reject(t.error || new Error('保存が中断されました'));
        };
      }),
  );
}

export function readRaw() {
  return tx('readonly', (s) => s.get(KEY));
}

/** 保存。書き込み完了（トランザクション完了）まで待つ。 */
export async function writeState(state) {
  const rec = serialize(state);
  await tx('readwrite', (s) => s.put(rec, KEY));
  return rec.savedAt;
}

export function clearSave() {
  return tx('readwrite', (s) => s.delete(KEY));
}

/**
 * 読み込み。壊れている・未対応の版のときは error を返し、元データは消さない。
 * 戻り値: { state, savedAt } | { state: null, error, raw } | { state: null }
 */
export async function loadCurrent() {
  let raw;
  try {
    raw = await readRaw();
  } catch (e) {
    return { state: null, error: e };
  }
  if (!raw) return { state: null };
  try {
    const { state, savedAt } = loadSave(raw);
    return { state, savedAt };
  } catch (e) {
    return { state: null, error: e, raw };
  }
}
