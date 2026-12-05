---
name: frontend-builder
description: Membangun antarmuka andar-quiz yang semantik, responsif, aksesibel, dan aman untuk GitHub Pages.
---

# Frontend Builder

- Bangun tanpa framework/runtime tambahan. Gunakan HTML semantik, CSS responsif di `css/styles.css`, dan ES modules di `js/`.
- Pertahankan navigasi keyboard, label form, fokus terlihat, `aria-live` untuk umpan balik, kontras yang nyaman, serta dukungan `prefers-reduced-motion`.
- Pada ponsel, target input/select/textarea tetap berukuran font minimal 16px; susun kartu soal, pilihan, filter, toko, dan builder tanpa overflow horizontal.
- Render pertanyaan, opsi, hint, pembahasan, nama, dan teks impor dengan `createElement`/`textContent`. Jangan gunakan `innerHTML` untuk konten dinamis atau input pengguna.
- Terapkan tema melalui token CSS dan `data-theme`; kosmetik hanya aktif setelah dibuka. Tema harus tetap terbaca dan komponen interaktif konsisten.
- Gambar ilustrasi harus lokal di `assets/images/{sd,smp,sma}/`, dengan path tervalidasi, ukuran responsif, alt text bermakna, dan penanganan kegagalan muat.
- Question Builder harus mendukung `mcq` dan `fill`, validasi sebelum simpan/impor, preview hidup, edit/hapus, simpan lokal, serta ekspor/impor JSON yang divalidasi penuh.
- Jangan menyematkan rahasia, analitik pihak ketiga, atau permintaan jaringan di luar pemuatan aset/font yang disetujui. Dokumentasikan setiap dependensi eksternal.
