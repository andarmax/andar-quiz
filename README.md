# andar-quiz

**andar-quiz** adalah aplikasi kuis edukasi interaktif untuk SD, SMP, dan SMA. Kredit developer: **ANDAR**. Aplikasi hanya memakai HTML, CSS, ES modules, JSON, dan `localStorage`; tidak ada backend, akun, atau build step. Bank soal dan ilustrasi menjadi file statis yang dapat disajikan GitHub Pages.

Repository: [andarmax/andar-quiz](https://github.com/andarmax/andar-quiz)

## Menjalankan secara lokal

Karena browser memblokir `fetch()` JSON dari halaman `file://`, jalankan server HTTP statis dari folder proyek. Contoh dengan Python:

```bash
python3 -m http.server 8000
```

Buka `http://localhost:8000`. Tidak ada dependensi npm yang perlu dipasang. Progres, poin, tema, mistake bank, unlockables, dan soal kustom tersimpan pada browser/perangkat yang digunakan.

## Fitur

- Latihan pilihan ganda dan isian untuk tiga jenjang, dengan filter jenjang/mapel/tipe, hint, pembahasan, poin, streak, dan mode tantangan 45 detik.
- Bank contoh berisi 27 soal (9 per jenjang), termasuk 18 soal tambahan dengan sembilan ilustrasi SVG lokal baru.
- Hadiah diberikan hanya untuk jawaban benar pertama per ID soal; pengulangan dan retry tidak menghasilkan poin lagi.
- Toko tema, petunjuk sekali pakai, dan akses untuk mencoba ulang soal pada mistake bank.
- Ringkasan sesi mencatat benar/salah, akurasi, rincian jenjang/mapel, poin, dan streak; soal yang salah dapat diulang.
- Question Builder mendukung live preview, edit/hapus, validasi, sisip simbol matematika/sains, impor/ekspor JSON, dan penyimpanan lokal.
- Progres dapat diekspor sebagai cadangan JSON bertanggal dan dipulihkan setelah konfirmasi; cadangan yang tidak valid atau versinya tidak dikenal ditolak.
- Tema kertas standar, malam, samudra, senja, Kertas Kotak Matematika, dan Papan Tulis Gelap; tema tambahan dibuka memakai poin.
- PWA dapat dipasang dan menggunakan Service Worker untuk memuat aplikasi dan bank soal inti saat offline setelah kunjungan pertama. Peramban memerlukan HTTPS (GitHub Pages sudah menyediakan HTTPS).
- Efek suara sintetis ringan memakai Web Audio API dan dapat dimatikan dari header.
- Konten dinamis dibuat lewat DOM API (`createElement`/`textContent`); gambar kustom dibatasi pada path lokal di `assets/images/`.

## Menambah bank soal

Simpan array JSON di `data/questions-sd.json`, `data/questions-smp.json`, atau `data/questions-sma.json`. Setiap ID harus unik lintas semua bank.

Contoh soal isian:

```json
{
  "id": "smp-mat-001",
  "jenjang": "SMP",
  "mapel": "Matematika",
  "type": "fill",
  "points": 20,
  "question": "Jika luas persegi adalah 144 cm², berapa panjang sisinya (dalam cm)?",
  "image": "assets/images/smp/persegi.svg",
  "acceptedAnswers": ["12", "12 cm"],
  "hint": "Sisi persegi adalah akar kuadrat dari luasnya.",
  "explanation": "Luas = sisi², maka sisi = √144 = 12 cm karena 12 × 12 = 144."
}
```

Soal `mcq` menggunakan empat `options` berupa array `{ "id": "A", "text": "..." }`, `answer` yang sama dengan salah satu ID pilihan, dan `correctIndex` (0–3) yang menunjuk opsi benar tersebut. Isian memakai array `acceptedAnswers`. `hint` dan `explanation` wajib diisi; `image`/`explanationImage` opsional dan harus menunjuk gambar lokal yang tersedia. Untuk soal kustom, gunakan Question Builder agar data tervalidasi sebelum disimpan.

## Deploy ke GitHub Pages

1. Push semua file proyek ke branch utama pada `andarmax/andar-quiz`.
2. Pada repository GitHub, buka **Settings → Pages**.
3. Di bagian build/deployment, pilih **Deploy from a branch**, pilih branch utama dan folder **/(root)**, lalu simpan.
4. Tunggu workflow validasi JSON dan proses Pages selesai; URL situs akan muncul di halaman Pages. Setelah kunjungan pertama, aplikasi dan soal inti tersedia offline; buka dengan HTTPS untuk menginstal ke layar utama.

`index.html` berada di root dan `.nojekyll` menonaktifkan pemrosesan Jekyll. Gunakan HTTPS Pages; aplikasi tidak mengirim jawaban atau progres ke server.

## Agen, skill, dan validasi

- Instruksi repository ada di `.github/copilot-instructions.md`.
- Agen khusus ada di `.github/agents/`: `quiz-architect`, `frontend-builder`, `curriculum-author`, dan `qa-reviewer`.
- Skill penulisan bank soal, ekonomi poin, dan pemeriksaan aset/JSON ada di `.github/skills/`.
- `.github/workflows/validate-json.yml` memvalidasi setiap file JSON pada `push`, `pull_request`, atau pemicu manual (**Actions → Validate JSON → Run workflow**).

Sebelum rilis, periksa juga ID duplikat, semua referensi gambar, hasil hitung dan pembahasan, jalur aman untuk konten dinamis, serta tampilan desktop/ponsel. Jika mengubah aset aplikasi yang dicache, perbarui daftar `CORE_ASSETS` dan naikkan `CACHE_NAME` pada `sw.js` agar pengguna menerima cache baru.
