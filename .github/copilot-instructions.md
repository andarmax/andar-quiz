# Petunjuk proyek andar-quiz

- Bangun aplikasi sebagai situs statis tanpa backend, build step, framework, atau dependensi runtime. `index.html`, `css/`, `js/`, `data/`, dan `assets/` harus dapat disajikan langsung oleh GitHub Pages; pertahankan `.nojekyll`.
- Gunakan bahasa Indonesia untuk UI, dokumentasi pengguna, contoh soal, dan komunikasi proyek. Pertahankan istilah teknis pada nama field dan tipe data yang memang menjadi kontrak.
- Modul JavaScript menggunakan ES modules. Bank soal adalah JSON UTF-8 berupa array; setiap bank wajib dapat diparse dan setiap `id` unik secara global. Tipe soal yang didukung hanya `mcq` dan `fill`.
- Render teks soal, pembahasan, jawaban, impor, serta input pengguna dengan `document.createElement`, `textContent`, dan atribut/properti DOM. Jangan menaruh data atau input pengguna ke `innerHTML`, `outerHTML`, atau string HTML.
- Gambar harus berupa aset lokal di `assets/images/`, memakai path relatif yang aman. Sediakan alt text, validasi path dan referensi aset, serta jangan menganggap URL eksternal tepercaya.
- Semua progres, poin, ID soal yang sudah dicoba/diberi hadiah, mistake bank, tema, soal kustom, dan item terbuka disimpan di `localStorage` dengan penanganan data rusak/penyimpanan gagal yang jelas. Jangan menambah layanan server atau mengirim data belajar keluar dari perangkat.
- Poin hanya diberikan pada jawaban benar pertama untuk suatu ID soal; jawaban salah sebelum benar tidak menghilangkan hak hadiah, sedangkan retry setelah hadiah, impor duplikat, dan mode tantangan tidak boleh menggandakan hadiah. Harga bantuan dan kosmetik harus terlihat, konsisten, dan tidak mengunci akses terhadap pembelajaran inti.
- Pertahankan HTML semantik, aksesibilitas keyboard, layout responsif, dan ukuran teks input minimal 16px pada ponsel untuk mencegah auto-zoom. Uji perubahan pada viewport sempit dan lebar.
- Sebelum perubahan siap digabung/deploy, parse seluruh JSON, periksa referensi gambar, tinjau keamanan DOM, dan jalankan pemeriksaan yang relevan.
