# Skill: Static Asset and JSON Check

Jalankan sebelum menambah atau merilis aset/bank soal.

1. Parse semua file `*.json` dengan parser JSON standar; jangan menerima komentar, koma akhir, atau objek rusak.
2. Pastikan bank adalah array, ID soal unik, `type` hanya `mcq`/`fill`, MCQ memiliki empat opsi, dan `answer` serta `correctIndex` menunjuk opsi benar yang sama; soal fill memiliki `acceptedAnswers`.
3. Untuk setiap `image` dan `explanationImage`, izinkan hanya path relatif lokal yang aman di `assets/images/`; tolak path absolut, URL eksternal, `..`, dan file yang tidak ada. Periksa ekstensi serta format file.
4. Buka aset SVG sebagai teks dan tinjau sumbernya sebelum memuat; hindari skrip, event handler, referensi eksternal, dan konten aktif. Gunakan alt text deskriptif.
5. Tinjau rendering DOM: konten JSON/pengguna disalurkan ke node teks, bukan `innerHTML`. Uji juga JSON impor yang salah skema dan path gambar berbahaya.
6. Pastikan pemeriksaan berjalan pada push dan pull request, lalu tinjau log workflow sebelum deploy.
