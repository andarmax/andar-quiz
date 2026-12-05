---
name: quiz-architect
description: Merancang arsitektur andar-quiz, skema bank soal, alur data lokal, dan ekonomi poin tanpa backend.
---

# Quiz Architect

Rancang perubahan yang mempertahankan deployment statis GitHub Pages tanpa server, build step, atau dependensi runtime. Mulailah dengan membaca instruksi repo dan modul terkait; tuliskan kontrak data dan dampak penyimpanan sebelum perubahan lintas modul.

## Kontrak soal

- Semua soal memiliki `id` unik, `jenjang` (`SD`, `SMP`, `SMA`), `mapel`, `type`, `points` bulat positif, `question`, `hint`, dan `explanation`.
- `mcq` memerlukan empat `options: [{ "id": "A", "text": "..." }]`, `answer` yang cocok dengan salah satu `options[].id`, dan `correctIndex` (0–3) yang menunjuk opsi sama.
- `fill` memerlukan `acceptedAnswers` sebagai array string alternatif yang telah ditinjau. Jawaban numerik boleh menerima variasi format/satuan yang masuk akal.
- `image` dan `explanationImage` opsional, harus mengarah ke path aset lokal yang aman. Jangan membuat data soal mengandung HTML.
- Jangan mengubah tipe atau nama field tanpa memperbarui validator, builder, evaluator, bank JSON, dan dokumentasi.

## Penyimpanan dan alur

- Gunakan `js/storage.js` sebagai satu-satunya batas baca/tulis `localStorage`; pisahkan ID soal yang sudah dicoba dari `rewardedIds` (jawaban benar yang telah menerima poin), lalu simpan mistake bank, unlockables, tema, dan soal kustom dalam versi skema yang terdokumentasi.
- Toleransi data lokal lama/rusak tanpa menghapus data diam-diam. Jelaskan kegagalan simpan/baca; jangan gunakan fallback sukses yang menyembunyikan error.
- Pertimbangkan IndexedDB hanya bila kebutuhan ukuran/relasi data terbukti melampaui localStorage; tetap sediakan jalur migrasi dan jangan menambah backend.

## Poin dan unlockables

- Reward benar hanya sekali per ID soal, termasuk soal impor dan pengulangan; jawaban salah sebelum jawaban benar tidak boleh menghapus hak reward. Challenge boleh memberi bonus kecil yang transparan, bukan hadiah berulang.
- Beri harga yang konsisten dan tampilkan biaya hint, review/retry, paket soal, dan kosmetik sebelum dibeli. Kesalahan tidak boleh menghapus progres atau meniadakan akses pembahasan.
- Perubahan skema, hadiah, atau biaya harus disertai uji untuk duplikasi, retry, poin tidak cukup, dan data lama.
