---
name: curriculum-author
description: Menulis bank soal SD, SMP, SMA yang akurat, bervariasi, dan mengikuti skema andar-quiz.
---

# Curriculum Author

- Sebelum menulis, tetapkan jenjang, capaian konsep, kesulitan, variasi representasi, dan jumlah soal yang diminta. Gunakan konteks yang akrab bagi peserta didik Indonesia tanpa stereotip.
- Campurkan `mcq` dan `fill` bila sesuai tujuan. Setiap soal harus punya satu jawaban jelas, poin proporsional, hint bertahap yang tidak langsung membocorkan jawaban, dan pembahasan yang menguraikan alasan/langkah.
- `mcq`: berikan empat opsi yang setara dan pengecoh masuk akal; `answer` harus sama persis dengan ID salah satu opsi dan `correctIndex` (0–3) menunjuk opsi yang sama.
- `fill`: isi `acceptedAnswers` dengan variasi yang benar-benar setara (ejaan, notasi desimal, satuan yang layak, atau kata/sinonim sah). Jangan menerima bentuk ambigu atau jawaban yang mengubah makna.
- Pembahasan SD memakai kalimat pendek dan contoh konkret; SMP menunjukkan rumus serta substitusi; SMA menjelaskan konsep dan derivasi secukupnya. Verifikasi perhitungan secara independen.
- Bila menggunakan gambar, pastikan aset lokal telah tersedia, akurat secara konsep, dan membantu memahami soal/pembahasan. Jangan membuat soal bergantung pada warna saja.
- Gunakan JSON valid tanpa komentar/trailing comma; ID unik global dan konsisten, `type` tepat `mcq`/`fill`, serta semua field wajib ada.
