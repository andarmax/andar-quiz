# Skill: Question Bank Authoring

Gunakan skill ini saat menambah atau menyunting bank soal di `data/`.

1. Tetapkan jenjang, mapel, kompetensi, tingkat kesulitan, dan tujuan soal.
2. Ikuti field wajib: ID unik, `jenjang`, `mapel`, `type`, `points`, `question`, `hint`, dan `explanation`.
3. Untuk `mcq`, buat empat opsi dengan ID stabil (mis. A–D), satu jawaban benar yang dicantumkan pada `answer`, `correctIndex` 0–3 yang menunjuk opsi sama, dan pengecoh yang mengungkap miskonsepsi umum tanpa menjebak lewat bahasa.
4. Untuk `fill`, sediakan beberapa `acceptedAnswers` hanya untuk bentuk yang betul-betul ekuivalen: spasi/kapitalisasi dinormalisasi otomatis, tanda desimal `,`/`.` didukung, dan satuan perlu dinyatakan eksplisit bila bermakna.
5. Hint mengarahkan langkah berikutnya, bukan menyalin jawaban. Tulis pembahasan lengkap: konsep/rumus, substitusi atau alasan, hasil, dan satuan.
6. Sesuaikan bahasa dengan usia: SD konkret dan sederhana; SMP tunjukkan relasi/rumus; SMA terangkan alasan konseptual dan langkah aljabar.
7. Kaitkan hanya ilustrasi lokal yang telah diperiksa di `assets/images/`; sertakan `image` atau `explanationImage` seperlunya dan jangan menjadikan warna satu-satunya petunjuk.
8. Parse ulang JSON, cek ID duplikat, uji jawaban ekuivalen dan pengecoh, lalu minta tinjauan materi bila konsep memerlukan ketelitian khusus.
