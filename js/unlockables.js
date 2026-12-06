import { storage } from './storage.js';

export const catalog = [
  { id: 'theme-ocean', name: 'Tema Samudra', description: 'Warna biru tinta dengan kertas terang.', price: 60, icon: 'waves', kind: 'theme', theme: 'ocean' },
  { id: 'theme-sunrise', name: 'Tema Senja', description: 'Warna koral dan kertas hangat.', price: 60, icon: 'sunset', kind: 'theme', theme: 'sunrise' },
  { id: 'theme-night', name: 'Tema Malam', description: 'Tampilan gelap dengan kontras nyaman.', price: 80, icon: 'moon', kind: 'theme', theme: 'night' },
  { id: 'theme-grid', name: 'Kertas Kotak Matematika', description: 'Grid tipis untuk latihan hitung.', price: 70, icon: 'grid', kind: 'theme', theme: 'grid' },
  { id: 'theme-chalk', name: 'Papan Tulis Gelap', description: 'Warna papan gelap dan garis seperti kapur.', price: 85, icon: 'board', kind: 'theme', theme: 'chalk' },
  { id: 'hint-pack', name: 'Satu petunjuk', description: 'Buka satu petunjuk untuk soal apa pun.', price: 5, icon: '?', kind: 'hint-pack' },
  { id: 'mistake-retry', name: 'Ulangi soal keliru', description: 'Buka kesempatan mencoba ulang dari bank kesalahan.', price: 35, icon: '↻', kind: 'retry' },
];

export function buy(itemId) {
  const item = catalog.find((entry) => entry.id === itemId);
  if (!item) return { success: false, message: 'Item tidak ditemukan.' };
  if (item.kind === 'hint-pack' && storage.isUnlocked(item.id)) {
    return { success: false, message: 'Kamu masih memiliki satu petunjuk.' };
  }
  if (item.kind !== 'hint-pack' && storage.isUnlocked(item.id)) {
    return { success: false, message: 'Item ini sudah terbuka.' };
  }
  if (storage.points < item.price) return { success: false, message: 'Poinmu belum cukup untuk item ini.' };
  if (!storage.spendPoints(item.price)) return { success: false, message: 'Poin tidak dapat digunakan saat ini.' };
  storage.unlock(item.id);
  return { success: true, message: `${item.name} berhasil dibuka!`, item };
}

export function canRetry() {
  return storage.isUnlocked('mistake-retry');
}

export function useHint() {
  const state = storage.getState();
  if (!state.unlocked.includes('hint-pack')) {
    return { success: false, message: 'Beli satu petunjuk di toko poin terlebih dahulu.' };
  }
  storage.consumeUnlock('hint-pack');
  return { success: true };
}
