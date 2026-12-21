# Brief lanjutan: fitur "situs yang tidak berperilaku seperti situs"

Ditulis 16 Des 2026 sebagai serah terima ke sesi baru. Isinya rancangan saja, belum ada kode yang dibuat.
Bank ide lengkap (56 ide bernomor) ada di `docs/ideas.md`; nomor di dokumen ini merujuk ke sana.

## 1. Prompt untuk sesi baru (tempel apa adanya)

> Lanjutkan pekerjaan dari sesi sebelumnya di repo ini: portfolio saya, dunia voxel yang bisa dimainkan
> (ezrabrilliant.com).
>
> Baca dulu, berurutan:
> 1. `docs/brief-fitur-baru.md` — keputusan yang sudah diambil dan rancangan awal tiap fitur.
> 2. `docs/ideas.md` — bank ide bernomor.
> 3. `docs/superpowers/specs/2026-10-13-voxel-world-design.md` — arah seni, palet, aturan konten.
>
> Tugasmu di sesi ini: buatkan **contoh tiap fitur terpilih sebagai Artifact**, supaya saya dapat gambaran sebelum
> ada yang dibangun. Satu fitur satu Artifact, mulai dari nomor 23, lalu ikuti urutan di bagian 6 brief.
> Catatan global saya bilang saya tidak memakai Artifact; **untuk tugas ini saya memang memintanya**.
>
> Aturan:
> - Jangan mengubah kode situs sama sekali. Contoh adalah sketsa interaktif terpisah, bukan implementasi.
> - Pakai palet, cahaya dan gaya blok situs, supaya contoh terasa seperti bagian dari dunia yang sama.
> - Setelah tiap Artifact, berhenti dan minta reaksi saya. Catat reaksi itu di bagian 7 brief, lalu commit dan push.
> - Jangan menanyakan ulang hal di bagian 3 brief (sudah diputuskan). Yang masih terbuka ada di bagian 4.
> - Jelaskan dalam Bahasa Indonesia, dari sisi pengalaman pengunjung dulu, baru teknisnya.

## 2. Konteks singkat

- **Situsnya.** Kepulauan voxel yang bisa dijelajahi dengan dua cara: Tour (scroll, kamera berpindah pulau ke pulau) dan
  Play (berjalan sebagai Ezra voxel). Tiap pulau memuat satu project dengan tampilan programnya yang hidup. Sudah live.
- **Tujuan Ezra.** Bukan melamar ke siapa pun. Situs ini bukti keahlian: siapa pun yang membuka harus merasa "rapi,
  keren, belum pernah saya alami", lalu ingin menunjukkannya ke orang lain.
- **Yang Ezra minta.** Fitur baru yang di luar kotak. Ia menolak saran yang hanya merapikan atau menempel ke pulau yang
  sudah jadi. Temuan perapian tetap dicatat di `docs/ideas.md` bagian D, tapi bukan pekerjaan sesi ini.
- **Letak kode** (untuk dibaca, bukan diubah): `src/world/engine` (blok, fisika, kamera, audio), `src/world/scene` (dunia
  3D, pulau, Ezra), `src/world/ui` (HUD, peta, chat), `src/config/portfolio.ts` (isi), `worker/` (Cloudflare Worker).

## 3. Sudah diputuskan

- **Benang merah:** situs yang tidak berperilaku seperti situs. Jendelanya jadi teropong, wajah pengunjung masuk ke
  dalamnya, kata-kata jadi benda, dan ujungnya ternyata ada di dalam dirinya sendiri.
- **Fitur terpilih:** 23 (andalan), 13, 1 + 19 (satu paket), 34, 21, dan dua bonus kecil 15 dan 14.
- **Tiap fitur dirancang dan dibangun sendiri-sendiri**, tidak sekaligus.
- **Urutan membangun** (nanti, setelah contoh disetujui): 15 dan 14, lalu 13, lalu 23, lalu 1 + 19, terakhir 34. Nomor 21
  kecil dan bisa diselipkan kapan saja.
- **Urutan baru untuk sisanya (diputuskan Ezra 18 Des 2026):** 21, lalu 34, lalu 1 + 19, terakhir 15. Yang sudah tayang:
  14, 23, 13 dan 21.
- **Tindak lanjut sebelum nomor 34** (dari pemeriksaan nomor 21, 20 Des 2026): buat foto tur sama persis setiap kali
  diambil. Caranya: bekukan waktu awan saat memotret (freeze cloud time) atau tutupi pita awan (mask the cloud band),
  lalu foto ulang pembandingnya di `.shots/main/`. Sekarang awan terus bergerak, jadi `main` yang sama berselisih sampai
  6,8 dengan fotonya sendiri, dan pemeriksaan tur (batas 3) bisa gagal padahal tidak ada yang berubah (rincian di
  bagian 12).
- **Semua tulisan di situs berbahasa Inggris.** Penjelasan ke Ezra berbahasa Inggris (diminta Ezra 16 Des).
- **Nomor 23, cara kerja AI-nya (diputuskan Ezra 16 Des setelah melihat hasil uji di bagian 9):**
  - AI membangun langsung saat diminta, memakai `gemini-3.5-flash-lite` dengan thinking menyala dan format "resep".
  - Hasil pertama muncul setelah satu panggilan (sekitar 8 detik).
  - Ada tombol **"Improve it"**: AI melihat gambar hasilnya sendiri lalu memperbaikinya. Hanya berjalan saat ditekan
    pengunjung, jadi biaya dan waktu tambahannya hanya muncul saat diminta.
  - Anggaran sekitar $10 per tahun, mulai dari free tier, dengan batas keras.

Usulan saya yang belum dikonfirmasi Ezra (boleh ia tolak): setiap fitur bersifat pilihan, jadi dunia tetap utuh tanpa
memberi izin kamera, mikrofon atau sensor; gambar kamera tidak pernah dikirim keluar perangkat; setiap fitur punya
perilaku untuk pengaturan "kurangi gerak".

## 4. Belum diputuskan (milik Ezra)

1. ~~AI untuk nomor 23: berbayar atau gratis?~~ **Dijawab 16 Des:** anggaran sekitar $10 per tahun, pakai Gemini (yang juga
   dipakai Ezra Bot), mulai dari free tier. Kunci khusus situs ada di `.env.local` sebagai `GEMINI_API_KEY` (terpisah
   dari kunci bot). Hasil ujinya di bagian 9.
2. **Nomor 23: ciptaan pengunjung hanya terlihat oleh dirinya, atau masuk galeri yang dilihat semua orang?** Galeri
   butuh penyimpanan dan saringan isi.
3. **Nomor 1: saat pengunjung bermain sebagai dirinya, Ezra ada di mana?** Usulan saya: Ezra tetap duduk di pulau
   pertama sebagai tuan rumah yang melambai.
4. **Nomor 34: isi kamar Ezra.** Barang apa yang ada di mejanya adalah keputusan pribadi Ezra.

## 5. Rancangan awal tiap fitur

Tiap lembar berisi: apa yang dialami pengunjung, di mana letaknya, batasannya, dan apa yang harus terlihat di contoh.

### 23. Sebut apa saja, muncul di dunia (andalan)

- **Yang dialami.** Di sebuah bengkel kecil ada alas kosong dan papan tulis. Pengunjung mengetik "a red dragon" atau
  "a bakso cart". Blok-blok beterbangan dari udara dan menyusun benda itu selapis demi selapis, dengan bunyi tiap blok.
  Selesai, Ezra menoleh dan bereaksi. Pengunjung bisa mengelilinginya, memotretnya, lalu mencoba kata lain.
- **Letak.** Pulau baru, bukan pulau project. Usulan nama: Workshop.
- **Yang membuatnya terasa milik situs ini.** Benda disusun dari blok dunia yang sama. Mesin dunia sudah punya format
  denah berlapis (baris teks per lapisan, satu huruf per blok) dan 13 jenis blok berpalet kalem. AI cukup mengisi format
  itu, jadi hasilnya otomatis segaya dengan pulau lain.
- **Batasan yang perlu dirancang.** Ukuran maksimum benda (usulan 16 × 16 × 16 blok). Palet sekarang tidak punya merah,
  kuning, ungu, jadi perlu palet tambahan yang tetap kalem. Saringan permintaan kasar atau merek. Batas harian, dan apa
  yang terjadi saat batas habis (usulan: bengkel "istirahat" dan menampilkan koleksi benda siap pakai).
- **Di contoh Artifact.** Kotak ketik, animasi penyusunan blok demi blok, dan tiga sampai empat benda contoh yang sudah
  disiapkan (tanpa AI sungguhan), supaya Ezra menilai rasa dan temponya.

### 13. Jendela sebagai teropong

- **Yang dialami.** Dunia diam menempel di monitor, dan jendela browser hanyalah bingkai untuk mengintipnya. Geser
  jendela ke kanan, terlihat bagian dunia di sebelah kanan. Perbesar jendela, terlihat lebih banyak. Buka jendela kedua,
  dan Ezra bisa berjalan keluar dari tepi jendela pertama lalu muncul di jendela kedua.
- **Letak.** Mode tersendiri yang dinyalakan dari tombol di layar, karena kamera Tour dan Play bergerak sendiri. Perlu
  ajakan yang jelas: "Try dragging this window".
- **Batasan.** Hanya desktop. Hanya antarjendela di browser yang sama. Di HP tombolnya tidak muncul (HP mendapat nomor
  21 sebagai gantinya).
- **Di contoh Artifact.** Kemungkinan besar Artifact tidak bisa membaca posisi jendela asli. Kalau begitu, tunjukkan
  dengan dua "jendela tiruan" yang bisa digeser di dalam halaman, di atas satu dunia besar yang tersembunyi.

### 1 + 19. Bikin voxel dirimu, dan cermin voxel

- **Yang dialami (1).** Di sebuah gubuk lemari, pengunjung memilih warna kulit, model dan warna rambut, baju, celana,
  sepatu, dan satu aksesori (topi atau kacamata). Karakternya langsung berubah, lalu ia berjalan di dunia sebagai dirinya.
  Ia bisa mengunduh potret persegi untuk foto profil, dengan tanda kecil ezrabrilliant.com. Pilihannya tersimpan, jadi
  saat kembali ia masih dirinya.
- **Yang dialami (19).** Di sebelah lemari ada cermin berdiri. Setelah memberi izin kamera, wajah voxelnya meniru gerak
  kepala, kedipan, alis dan mulut pengunjung secara langsung. Tanpa izin, cermin tetap menampilkan karakternya yang
  berdiri santai.
- **Yang membuatnya masuk akal.** Ezra voxel memang dirakit dari kotak-kotak dengan daftar warna (baju, kulit, rambut,
  celana, sepatu), jadi mengganti warna itu wajar. Model rambut dan aksesori adalah bentuk baru.
- **Batasan.** Gambar kamera diproses di perangkat dan tidak dikirim ke mana pun; ini harus tertulis jelas di dekat
  cermin. Pilihan warna kulit dan rambut harus cukup luas supaya semua orang bisa menemukan dirinya.
- **Di contoh Artifact.** Perakit karakter yang bisa dicoba penuh, plus tombol unduh potret. Untuk cermin: coba kamera,
  dan kalau diblokir di Artifact, gantikan dengan kepala yang mengikuti gerak kursor.

### 34. Zoom tanpa akhir

- **Yang dialami.** Di ujung tur, kamera terus mundur. Kepulauan mengecil dan ternyata miniatur di atas meja, di kamar
  Ezra voxel pada sore hari. Ezra duduk di depan laptop. Di layar laptop itu situs ini sedang berjalan. Kamera masuk ke
  layar, dan pengunjung kembali di pulau pertama. Putarannya mulus, tanpa potongan.
- **Letak.** Penutup Tour. Usulan: di Play juga bisa dipicu dengan zoom out melewati batas.
- **Batasan.** Pekerjaan terbesar di daftar ini. Kamar harus ringan supaya tidak memberatkan HP. Untuk "kurangi gerak":
  ganti dengan pudar lembut.
- **Di contoh Artifact.** Sketsa tiga tingkat (pulau, meja, layar) yang berputar mulus, cukup untuk menilai rasanya.

### 21. Miringkan dan goyang HP

- **Yang dialami.** Miringkan HP: bola menggelinding, bunga condong, lentera berayun, awan bergeser. Goyang: gempa
  kecil, daun rontok, burung terbang, huruf judul berjatuhan lalu tersusun lagi. Balik HP: benda lepas melayang naik ke
  langit, lalu turun perlahan.
- **Usulan saya.** Yang bergerak hanya benda lepas. Ezra condong tapi tidak tergelincir, supaya kendali tidak jadi
  menyebalkan.
- **Batasan.** Di iPhone sensor gerak butuh satu ketukan izin. Mati saat "kurangi gerak".
- **Di contoh Artifact.** Sensor mungkin diblokir; sediakan penggeser untuk meniru kemiringan dan tombol "goyang".

### 15. Ezra hidup di tab (bonus)

- **Yang dialami.** Ikon tab (sudah berupa wajah Ezra voxel) berkedip dan melirik ke arah kursor. Saat tab ditinggal,
  ikonnya tertidur dan judul tab berganti-ganti. Saat kembali, Ezra di dunia berkata berapa lama pengunjung pergi.
- **Batasan.** Tidak semua browser mau menganimasikan ikon tab; perlu diperiksa per browser.
- **Di contoh Artifact.** Artifact tidak bisa mengubah ikon tab aslinya. Gambarkan tab browser tiruan di halaman.

### 14. `curl ezrabrilliant.com` (bonus)

- **Yang dialami.** Developer mengetik perintah itu di terminal. Yang muncul bukan kode halaman, melainkan pulau dari
  huruf berwarna yang tersusun sendiri, Ezra melambai, satu kalimat perkenalan, lalu daftar link.
- **Catatan teknis untuk perancang.** Saat ini Worker hanya menjawab alamat `/api/*`; halaman utama dilayani langsung
  sebagai file. Supaya terminal mendapat jawaban khusus, permintaan ke halaman utama harus melewati Worker dulu.
  Pengunjung browser tidak boleh terpengaruh.
- **Di contoh Artifact.** Terminal tiruan yang memutar animasinya.

## 6. Urutan contoh Artifact

23, lalu 13, lalu 1 + 19, lalu 34, lalu 21, lalu 15 dan 14 dalam satu Artifact. Andalan didahulukan supaya Ezra cepat
tahu apakah arah besarnya benar.

Sebelum Artifact pertama, periksa apa yang diizinkan di dalam Artifact (kamera, sensor gerak, posisi jendela). Kalau
sesuatu diblokir, pakai tiruan seperti yang ditulis di tiap lembar, dan katakan terus terang ke Ezra bagian mana yang
tiruan.

## 7. Reaksi Ezra per contoh

Diisi di sesi berikutnya: nomor fitur, apa yang ia suka, apa yang harus berubah, lanjut atau buang.

**Keenam contoh sudah jadi (16 Des 2026) dan disimpan di `docs/previews/`.** Buka file `index.html`-nya langsung di
Chrome (butuh internet untuk three.js dan font). Ezra belum mencoba satu pun; reaksinya masih kosong.

| Nomor | File | Yang nyata | Yang belum terbukti | Keputusan yang menunggu Ezra |
|---|---|---|---|---|
| 23 | `docs/previews/23/index.html` | Animasi penyusunan, empat benda buatan tangan | AI belum tersambung di contoh ini | Galeri pribadi atau umum; kata yang masih gagal |
| 13 | `docs/previews/13/index.html` | Dua jendela sungguhan menampilkan satu dunia (hanya bila dibuka sebagai file, bukan di Artifact) | Seret dengan mouse fisik, Edge/Firefox, dua monitor, zoom selain 100% | Ukuran dunia, Ezra keluar jendela atau tidak, celah antarjendela |
| 1 + 19 | `docs/previews/1-19/index.html` | Pembuat avatar, unduh potret, ingat tampilan, pelacak wajah di dalam browser (unduhan 13 MB) | Wajah sungguhan (uji memakai foto diam), kedip/alis/mulut, kelancaran | Apakah cermin kamera sepadan dengan 13 MB; Ezra di mana; isi potret |
| 34 | `docs/previews/34/index.html` | Putaran dunia → meja → kamar → layar → dunia tanpa potongan (selisih gambar 0,75 dari 255) | Kelancaran di HP, iPhone | Isi kamar, pemicu, tempo, pose Ezra |
| 21 | `docs/previews/21/index.html` | Fisika miring/goyang/balik lewat kendali di layar; sensor tiruan Chrome | HP sungguhan sama sekali (butuh alamat https sendiri) | Uji di HP, simpan "balik" atau tidak, celah pagar |
| 15 + 14 | `docs/previews/15-14/index.html` | Ikon tab asli berkedip/tidur bila dibuka sebagai file; aliran teks ANSI untuk terminal | Tampilan di tab asli, Safari/Firefox, terminal sungguhan | `curl` tanpa `-L` kini hanya mendapat "301" dari Cloudflare; email di daftar link; Windows lama |

Catatan nomor 14: **sudah tayang (17 Des 2026).** `curl ezrabrilliant.com` dan `curl ezrabrilliant.com/plain` berjalan
tanpa `-L`, karena di Cloudflare "Always Use HTTPS" dimatikan dan diganti satu Redirect Rule yang mengecualikan
terminal (rincian di `README.md` dan `docs/superpowers/specs/2026-12-17-curl-terminal-card-design.md`).

## 9. Hasil uji AI untuk nomor 23 (16 Des 2026)

Contoh Artifact nomor 23 (tanpa AI, empat benda buatan tangan): https://claude.ai/artifact/RD8xa3xVe5iQuRADd1R7pq

**Cara uji.** AI tidak mengisi kisi blok satu per satu. Ia menulis "resep": daftar bagian sederhana (kotak, bola, tabung,
kerucut) dengan posisi dan warna di kisi 16 × 16 × 16, lalu program mengubahnya jadi blok. 30 permintaan, dua versi
instruksi, digambar dari dua sisi.

**Model.**
- `gemini-3.5-flash-lite`: dipilih. 6 dari 6 di uji awal, tercepat, bentuk terbaik.
- `gemini-3.1-flash-lite`: jalan, sedikit lebih kasar.
- `gemini-3.8-flash`: 0 dari 4 (timeout dan "high demand"), tidak bisa dinilai.
- `gemini-2.5-flash-lite`: ditutup untuk akun baru.

**Angka terukur, `gemini-3.5-flash-lite`, 30 permintaan.**

| | Instruksi pertama | Instruksi yang diperbaiki |
|---|---|---|
| Jawaban terbaca | 29 dari 30 | 27 dari 30 |
| Waktu rata-rata / terlama | 2,6 s / 4,6 s | 3,4 s / 6,9 s |
| Bagian per benda (rata-rata) | 13 | 24 |
| Biaya per benda (rata-rata / termahal) | $0,0016 / $0,0026 | $0,0024 / $0,0038 |

60 permintaan dalam sekitar 4 menit di free tier tanpa satu pun penolakan batas pemakaian.

**Mutu bentuk (penilaian Claude dari lembar hasil, belum dinilai Ezra).** Kira-kira separuh benda langsung dikenali.
Yang berhasil: benda padat dan sederhana (jamur, manusia salju, kura-kura, mercusuar, peti harta, gunung berapi, menara,
tumpeng, gurita). Yang gagal: makhluk berkaki dan benda berbagian tipis (naga, sepeda, jerapah, kereta, wayang, pedang).
Instruksi yang diperbaiki membuat benda lebih besar dan lebih rinci, tapi tidak menaikkan jumlah yang dikenali.

**Masalah yang bisa diperbaiki secara teknis.** Jawaban rusak (3 dari 30) dan warna karangan di luar daftar ("glass",
"steel", "ruby"): kunci bentuk jawaban dengan skema dan ulangi sekali bila gagal.

**Kesimpulan sementara.** Harga bukan masalah ($10 kira-kira 4.000–6.000 benda di tarif berbayar). Mutu bentuk belum
cukup untuk janji "ketik apa saja". Arah yang diusulkan: perpustakaan benda pilihan + AI murah untuk mencocokkan,
mewarnai dan menambah aksesori; percobaan bebas AI hanya untuk permintaan di luar perpustakaan, dan diberi label jujur.

### Putaran 3 (16 Des 2026): saran dari Antigravity diterapkan

Yang diubah sekaligus: thinking dinyalakan (`thinkingLevel: "medium"`; putaran sebelumnya ternyata 0 token thinking),
bentuk jawaban dikunci dengan skema, tiap bagian diawali `label`, batang dan kerucut boleh ke arah mana saja (dua titik
`a` → `b`), dua contoh yang sudah digambar dan diperiksa (roket, bebek), dan perbaikan di sisi program: benda yang
tenggelam di bawah lantai diangkat kembali.

| | Sebelum (tanpa thinking) | 3.5-flash-lite + thinking | 4-hydrogen |
|---|---|---|---|
| Jawaban terbaca | 27 dari 30 | 30 dari 30 | 15 dari 16, lalu kuota gratis habis |
| Waktu rata-rata / terlama | 3,4 s / 6,9 s | 8,1 s / 16,0 s | 21,8 s / 56,6 s |
| Token thinking (rata-rata) | 0 | 1.942 | 3.496 |
| Biaya per benda (rata-rata / termahal) | $0,0024 / $0,0038 | $0,0073 / $0,0128 | $0,0391 / $0,0535 |
| Benda per $10 | sekitar 4.100 | sekitar 1.370 | sekitar 255 |

**Mutu bentuk (penilaian Claude, belum dinilai Ezra).** `3.5-flash-lite` + thinking: kira-kira 20–22 dari 30 dikenali,
naik dari kira-kira 13–14. Yang kini berhasil: kucing, jerapah, gajah, perahu layar, helikopter, gurita, pedang, piano,
UFO menculik sapi. Yang masih gagal: gerobak bakso, sepeda, becak, kincir angin; naga masih meragukan; menara dan peti
harta malah memburuk. `4-hydrogen` lebih rinci tapi tidak selalu lebih baik, terlalu lambat untuk ditunggu pengunjung,
dan kuota gratisnya habis setelah belasan permintaan.

**Catatan jujur.** Semua perubahan diterapkan sekaligus, jadi belum diketahui perubahan mana yang paling berpengaruh.
`gemini-3.8-flash` gagal menjawab 6 dari 6 percobaan (timeout). Saran keempat Antigravity (AI melihat gambar hasilnya
lalu memperbaiki) belum diuji.

**Kesimpulan terbaru.** Pembuatan langsung oleh AI kini layak jadi jalur utama dengan `gemini-3.5-flash-lite` +
thinking. Perpustakaan buatan tangan cukup kecil (20–40 benda) untuk kata yang paling sering diketik dan masih gagal,
terutama naga.

### Putaran 4 (16 Des 2026): AI melihat gambar hasilnya sendiri, lalu memperbaiki

Satu panggilan tambahan: model yang sama diberi gambar hasil putaran 3 (dua sisi) dan diminta memperbaikinya.

| | Satu panggilan | Setelah melihat gambarnya |
|---|---|---|
| Jawaban terbaca | 30 dari 30 | 30 dari 30 |
| Waktu rata-rata / terlama (total) | 8,1 s / 16,0 s | 17,2 s / 30,8 s |
| Biaya per benda (total) | $0,0073 | $0,0146 |
| Benda per $10 | sekitar 1.370 | sekitar 685 |

**Mutu (penilaian Claude).** Membaik jelas: roket (warna jadi putih-merah), mercusuar (garis merah-putih), kincir angin
(baling-baling muncul), gurita, peti harta (emas). Tidak berubah: sekitar separuh benda. Memburuk: piano (tuts putihnya
hilang). Sepeda, becak dan wayang tetap gagal; naga hanya sedikit lebih jelas. Kira-kira bertambah 2–3 benda yang
dikenali, dengan waktu dan biaya dua kali lipat.

**Kesimpulan.** Tidak dijadikan langkah wajib: 17 detik terlalu lama untuk hasil sekecil itu. Lebih cocok sebagai
tombol "Improve it" yang ditekan pengunjung bila hasil pertama kurang, jadi biayanya hanya muncul saat diminta.

Berkas uji ada di folder sementara dan bisa hilang saat komputer dinyalakan ulang.

## 10. Nomor 23 sudah dibangun (17 Des 2026), tayang di ezrabrilliant.com sejak 17 Des 2026

Fitur nomor 23 ("ketik apa saja, dunia membangunnya") sudah selesai dibuat di cabang kerja `feat/workshop`, digabung ke
`main`, dan **sudah tayang** di ezrabrilliant.com sejak 17 Des 2026.

**Isinya.** Pulau terakhir tur, "Workshop": mimbar kecil, papan tulis, dan alas tempat benda berdiri. Pengunjung mengetik
beberapa kata, Gemini merancang bendanya, lalu benda itu tersusun blok demi blok di atas alas. Ada juga:
- rak enam benda siap pakai (bebek, roket, mercusuar, gurita, manusia salju, jamur), tanpa AI;
- tombol "Improve it": AI melihat gambar hasilnya sendiri lalu memperbaikinya;
- tombol "Save picture": menyimpan gambar benda itu, 1024 × 1024;
- bunyi tiap lapisan blok mendarat dan bunyi saat benda selesai;
- Ezra melambai saat benda selesai, bila pengunjung sedang bermain (Play).

**Yang benar-benar diuji.**
- Empat panggilan Gemini sungguhan, dari server percobaan di komputer ini, bukan dari situs yang tayang:

| Permintaan | Waktu jawab | Hasil |
|---|---|---|
| "a cat" | 11,2 detik | kucing dari 12 bagian |
| "a cat" sekali lagi | 8,9 detik | kucing dari 13 bagian |
| "a sailboat" | 7,8 detik | perahu layar yang dikenali |
| Improve it untuk perahu layar | 13,9 detik | tidak jelas lebih baik dari sudut kamera tur |

- Semua tampilan diperiksa lewat gambar layar di Chrome otomatis: ukuran laptop dan ukuran HP 390 × 844 (ditiru), dengan
  dan tanpa pengaturan "kurangi gerakan".
- Bunyi hanya diperiksa lewat tes otomatis: bunyi yang benar diputar, dan diam saat suara dimatikan.

**Yang belum diuji.**
- HP sungguhan: ukuran HP dan keyboard layarnya hanya ditiru di Chrome komputer.
- iPhone dan Safari, sama sekali.
- Situs yang tayang: Worker, pencatat batas pemakaian (ledger) dan kunci Gemini belum pernah berjalan di Cloudflare.
- Bunyinya: belum ada orang yang mendengarkannya.

**Cara menyalakannya (tugas Ezra).**
1. `npx wrangler secret put GEMINI_API_KEY` (masukkan kunci Gemini milik situs). Sekali saja, diketik sendiri.
2. `npm run deploy`. Perintah ini membuat build, memasang ledger (pencatat yang menjaga batas pemakaian), lalu memasang
   situsnya, berurutan. Ledger selalu ikut dipasang lebih dulu, jadi tidak ada langkah yang bisa terlupa.
3. Bila perlu: ubah tiga batas sebagai variabel Worker ledger (`worker/ledger/wrangler.jsonc`). Bawaannya 6 benda per
   pengunjung per hari (`BUILD_PER_VISITOR_DAY`), 25 per hari untuk semua orang (`BUILD_PER_DAY`), dan $0,80 per bulan
   (`BUILD_MONTH_USD`). Permintaan yang ditolak AI atau gagal tidak memotong jatah benda, tetapi tetap dihitung sebagai
   percobaan: paling banyak tiga kali jatah per hari (bawaannya 18 percobaan per pengunjung dan 75 untuk semua orang).
   Biaya sebenarnya tetap masuk hitungan bulanan.

Sebelum langkah itu dijalankan, pulau dan raknya tetap jalan; kata yang diketik dijawab "The workshop is resting".

**Penting saat deploy:** build harus dibuat dengan tiga nilai `VITE_EMAILJS_*` terisi, kalau tidak formulir kontak di
chat Ezra Bot rusak.

## 11. Nomor 13 sudah dibangun (17 Des 2026), tayang di ezrabrilliant.com sejak 18 Des 2026

Fitur nomor 13 ("jendela sebagai teropong") sudah selesai dibuat di cabang kerja `feat/window-view`, digabung ke `main`,
dan **sudah tayang** di ezrabrilliant.com sejak 18 Des 2026.

**Isinya.** Mode baru bernama "Window view", hanya untuk komputer. Seluruh kepulauan (sepuluh pulau, jembatan, kereta
tambang, awan dan langit) seolah ditempel diam di layar monitor, dan jendela browser hanyalah bingkai untuk
mengintipnya. Geser jendela ke kanan, terlihat pulau di sebelah kanan; perbesar jendela, terlihat lebih banyak. Ezra
berjalan sendiri dari pulau pertama sampai Workshop lalu kembali, naik kereta tambang dan melompat di bantalan pantul
seperti di Play. Satu putaran lamanya 93,7 detik. Kalau Ezra sedang di luar jendela, label kecil di tepi jendela
menunjuk ke arahnya: "Ezra", atau "Ezra is in your other window" bila jendela lain sedang menampilkannya. Semua jendela
sepakat di mana Ezra berada karena posisinya dihitung dari jam, bukan dari pesan antarjendela.

Cara mencobanya (komputer saja, bukan HP):
1. Di pojok kanan atas, di antara tombol peta dan tombol suara, ada tombol baru bergambar dua bingkai: "Window view".
2. Klik. Muncul kartu kecil di kiri atas. Kecilkan jendela browser (jangan layar penuh), lalu geser-geser jendelanya.
3. Klik "Open a second window" di kartu itu: jendela kedua terbuka di sebelahnya, tanpa suara. Tunggu Ezra berjalan dari
   satu jendela ke jendela lain.
4. Keluar dengan "Back to the tour", tombol yang sama, atau Esc. Tur kembali ke pulau tempat ia ditinggalkan.

Menambahkan `?window` di belakang alamat situs langsung membuka mode ini.

**Yang benar-benar diuji.** Semuanya di Chrome otomatis tanpa layar, dengan monitor 1920 × 1080 yang ditiru. Posisi
jendela juga ditiru (lewat alamat khusus untuk uji), bukan jendela sungguhan yang digeser. Selisih gambar diukur
sebagai rata-rata beda warna per titik, dari 0 (sama persis) sampai 255.
- **Sambungan antarjendela.** Tiga jendela selebar sepertiga layar, gambarnya ditempel berdampingan, dibandingkan
  dengan satu jendela selebar layar: selisih 0,07 (batas 2). Tepat di dua garis sambungan: 0,22 dan
  0,04 (batas 4). Jendela kecil 800 × 600 di tengah layar: 0,05 (batas 2). Sisa selisihnya pohon
  yang bergoyang dan kunang-kunang, yang memang boleh berbeda per jendela. Di gambar tidak terlihat sambungan.
- **Ezra menyeberang.** Pada detik 27,14 putaran, kepala Ezra tepat di garis tengah layar. Dua jendela
  setengah layar ditempel, dibandingkan dengan jendela penuh, di kotak sekitar Ezra: selisih 0,16 (batas 4).
  Di gambar yang diperbesar, Ezra terbelah garis sambungan dan kedua bagiannya menyambung rapi.
- **Dua jendela saling menemukan.** Keduanya menulis "2 windows, one world" 0,2 sampai 1,2 detik setelah keduanya
  berjalan (batas 3 detik; empat kali dicoba). Catatan: Chrome otomatis kadang macet 6 sampai 14 detik saat mulai
  menggambar dua dunia sekaligus tanpa kartu grafis, jadi waktunya dihitung sejak kedua jendela benar-benar berjalan.
  Label di jendela kiri berbunyi "Ezra is in your other window"; jendela kanan, tempat Ezra terlihat, tidak berlabel.
  Setelah jendela kanan ditutup, jendela kiri menulis "Only this window" dalam 0,3 sampai 0,6 detik (batas 3,5 detik).
- **Jendela kedua.** Tombol "Open a second window" membuka jendela yang langsung masuk Window view, kartunya terlipat,
  suaranya mati, dan menawarkan "Close this window", yang memang menutupnya. Pilihan suara pengunjung di jendela
  pertama tidak berubah. Bila browser memblokir jendela baru, kartu menulis "Your browser blocked the new window. Allow
  pop-ups for this site, then try again."
- **Tur dan Play tidak berubah.** Kesepuluh pulau tur difoto di desktop dan HP (dua puluh gambar), lalu dibandingkan
  dengan `main`: selisih 0,13 sampai 4,67 per gambar. Dua yang selisihnya paling besar (pulau pertama di HP, pulau
  ketiga di desktop) dilihat langsung berdampingan: adegannya sama. Satu-satunya perubahan adalah tombol Window view
  baru, yang hanya muncul di desktop. Selisih lainnya berasal dari gerakan awan dan penduduk Petak Umpet yang sedang
  berada di tempat lain. Pemeriksaan sebelumnya, saat tombolnya dibuat: masuk Window view lalu keluar lagi di pulau
  keempat memberi selisih 1,33 (batas 3), dan sesudahnya tombol W masih masuk Play, Esc keluar lagi.
- **Kurangi gerakan.** Dengan pengaturan "kurangi gerakan", Ezra berdiri diam di tengah pulau pertama (tidak bergeser
  sama sekali dalam 2 detik).
- **HP.** Di HP (ditiru, 520 × 940, layar sentuh) tombolnya tidak muncul, dan alamat `?window` diabaikan.
- **Ukuran unduhan.** Unduhan pertama setiap pengunjung bertambah 928 byte (908 di berkas utama dan 20 di berkas
  React; batas 1.000), bagian dunia 3D bertambah
  2.973 byte (batas 6.000), dan tampilannya (CSS) tidak bertambah. Sisa Window view, sekitar 33 kB, baru diunduh saat
  tombolnya diklik.

**Yang belum diuji.** Hal-hal ini tidak bisa diuji di Chrome otomatis, jadi perlu dicoba oleh orang:
- menggeser jendela sungguhan;
- dua jendela sungguhan berdampingan di layar;
- zoom halaman selain 100% (mode ini menampilkan peringatan, tapi belum dicoba);
- dua monitor;
- Firefox;
- Safari;
- jendela kedua saat tidak ada ruang di samping jendela pertama (ia dibuka di separuh kanan layar dengan catatan);
- laptop dengan grafis bawaan. Saat situs terasa berat, ia menurunkan mutu gambarnya sendiri. Window view, apalagi
  dengan dua jendela, bisa memicu penurunan itu, dan setelah keluar tur tetap memakai mutu rendah sampai halaman dimuat
  ulang. Ini belum diukur.

**Keputusan pembangun yang boleh Ezra ubah.** Spesifikasi menyerahkan hal-hal ini kepada pembangun; masing-masing kecil
dan mudah diganti:
- Seluruh kepulauan muat di satu monitor, dengan sedikit langit di sekelilingnya (di 1920 × 1080 satu blok sekitar
  8,5 titik layar).
- Ezra memang keluar dari jendela. Celah antara dua jendela adalah bagian dunia yang tidak dilihat siapa pun; Ezra
  berjalan melewatinya.
- Kamera Window view berdiri sendiri. Tur dan Play berhenti sementara, lalu lanjut di tempat yang sama.
- Tombol hanya muncul di komputer: ada mouse, bukan layar sentuh, dan layar minimal 1024 × 700.
- Jendela kedua terbuka di kanan jendela pertama (di kiri bila tidak muat), tanpa suara, kartunya terlipat.
- Jendela-jendela saling memberi tahu letaknya hanya di dalam browser; tidak ada yang dikirim ke server.
- Zoom halaman selain 100%: satu baris peringatan. Pindah monitor: dunia dipasang ulang di monitor itu.
- Browser yang tidak memberi tahu letak jendelanya (sebagian Linux): seluruh kepulauan dimuatkan di dalam jendela, tanpa
  ajakan menggeser.
- "Kurangi gerakan": tanpa gerakan halus dan Ezra berdiri diam.
- Langit, cahaya matahari dan awan mengikuti jam yang sama di semua jendela, jadi sambungannya tidak terlihat.
- Di Window view, label pulau, tombol ‹ ›, petunjuk gulir dan tombol Play disembunyikan; tombol peta dan suara tetap.
- Memilih pulau di peta saat Window view: keluar dulu, lalu terbang ke pulau itu. Jendela kedua menutup dirinya sendiri
  begitu ia keluar dari Window view, dengan cara apa pun.
- Setelah masuk lewat `?window`, "Back to the tour" memutar adegan pembuka tur, karena turnya belum pernah dimulai.
- Ezra melompat masuk ke kereta tambang (di Play ia langsung masuk).
- Kabut dibuat tipis, supaya pulau terjauh tetap jelas (paling banyak 18% berkabut).
- Tombol Window view tidak bisa diklik selama sebuah closeup terbuka.
- Empat kalimat yang tidak ditetapkan spesifikasi ditulis pembangun, misalnya "Window view couldn't load".

**Cara memasangnya ulang.** `npm run deploy` dari `main`.

**Penting saat deploy:** build harus dibuat dengan tiga nilai `VITE_EMAILJS_*` terisi, kalau tidak formulir kontak di
chat Ezra Bot rusak.

## 12. Nomor 21 sudah dibangun (18 Des 2026), tayang di ezrabrilliant.com sejak 21 Des 2026

Fitur nomor 21 ("miringkan dan goyang HP") sudah digabung ke `main` dan **tayang sejak 21 Des 2026** (atas perintah Ezra,
sebelum dicoba di HP sungguhan). Cara memasangnya ulang: `npm run deploy` dari `main`. Sensor gerak HP tidak bisa diuji di
komputer, jadi daftar "Cara mencobanya" di bawah tetap berlaku untuk dicoba di HP.

**Isinya.** Di HP, dunia ikut merasakan HP di tangan pengunjung, tanpa tombol apa pun di Android. Di komputer tidak ada
yang berubah, kecuali satu bola baru.
- **Miringkan HP:** bola menggelinding ke arah yang rendah, bunga di pulau pertama condong, lentera di Petak Umpet
  berayun, awan bergeser sedikit, dan Ezra ikut condong sedikit. Ezra tidak tergelincir; joystick tetap yang
  mengendalikannya. Yang dihitung adalah kemiringan *dari cara HP sedang dipegang*, bukan sudut mentahnya, jadi HP yang
  dipegang diam saat membaca membuat dunia tenang.
- **Goyang HP:** gempa kecil. Bunyi "duk" pelan, kamera bergetar sebentar (kurang dari 1 detik), daun rontok dari pohon
  di dekat kamera, burung di jembatan terbang, bola melompat kecil, dan huruf "EZRA BRILLIANT" runtuh lalu tersusun
  lagi. Gempa berikutnya paling cepat 3 detik kemudian.
- **Balik HP** (bagian atas layar menghadap lantai): bola, kupu-kupu dan daun melayang naik. Saat HP tegak lagi,
  semuanya turun perlahan dan bola kembali ke tempatnya. Kalau HP dibiarkan terbalik, semuanya turun sendiri setelah
  12 detik.
- **iPhone:** Apple hanya mengizinkan situs membaca sensor gerak setelah pengunjung menekan Allow di jendela izin milik
  Apple, dan jendela itu hanya boleh muncul setelah sebuah ketukan. Jadi di iPhone muncul tombol kecil di bawah layar:
  "Tilt your phone — tap to turn on". Diketuk, muncul jendela izin Apple. Tanda × di sebelahnya menyembunyikan tombol
  itu untuk seterusnya. Tombol juga sembunyi selama peta, closeup atau panel terbuka.
- **Bola baru di pulau pertama, untuk semua pengunjung** (keputusan Ezra 18 Des): di rumput, di kiri papan info dan di
  bawah judul. Di komputer, saat Play, bola ini bisa ditendang seperti bola di Plaza.
- Semuanya mati bila pengaturan "kurangi gerakan" menyala, dan sensor berhenti dibaca selama tab tidak dilihat. Data
  sensor tidak dikirim ke mana pun.

**Cara mencobanya.** Sensor gerak hanya jalan di alamat https, jadi cara termudah adalah versi pratinjau di Cloudflare:
1. Di cabang `feat/tilt-shake`, `npm run build`, dengan tiga nilai `VITE_EMAILJS_*` terisi seperti biasa.
2. `npx wrangler versions upload`. Perintah ini mengunggah versi baru tanpa memasangnya, jadi situs yang tayang tidak
   berubah, lalu mencetak alamat pratinjau ("Version Preview URL"; `wrangler.jsonc` sudah mengizinkannya lewat
   `preview_urls`). Langkah ini belum pernah dijalankan pembangun.
3. Buka alamat pratinjau itu di HP Ezra.
   - **Android:** cukup buka. Tunggu dunia selesai dimuat, lalu miringkan, goyang, dan balik HP.
   - **iPhone:** tunggu tombol "Tilt your phone — tap to turn on" (muncul sekitar 1 detik setelah dunia siap), ketuk,
     lalu pilih Allow di jendela Apple. Setelah itu sama seperti Android. Tombolnya muncul lagi setiap kali halaman
     dibuka, kecuali Safari sudah mengingat izinnya.
   - Kalau ingin mengulang setelah menekan × atau Don't Allow: hapus data situs itu di pengaturan Safari (tanda "jangan
     tampilkan lagi" disimpan di HP).
4. Kalau sudah puas: gabung `feat/tilt-shake` ke `main`, lalu `npm run deploy` seperti biasa.

**Yang benar-benar diuji.** Semuanya di Chrome otomatis di komputer ini, dengan HP tiruan (520 × 940, layar sentuh) dan
sensor tiruan yang mengirim sudut HP 20 kali per detik. Gambarnya dibuat kartu grafis laptop ini, sekitar 60 gambar per
detik seperti HP. Cara gambar tanpa kartu grafis yang biasa dipakai untuk foto tur hanya mencapai 2 sampai 3 gambar per
detik di halaman ini, terlalu lambat untuk menguji waktu, jadi tidak dipakai di sini. Selisih gambar diukur sebagai
rata-rata beda warna per titik, dari 0 (sama persis) sampai 255.
- **Komputer:** bagian tilt tidak diunduh sama sekali. **"Kurangi gerakan"** di iPhone tiruan: tidak diunduh, tidak
  ada tombol.
- **Android:** menyala 4 sampai 39 milidetik setelah dunia siap (diukur empat kali; batas 2 detik). Sensor tiruan
  mengirim sudut tiap 50 milidetik, jadi angkanya tergantung kapan sudut pertama datang. HP dimiringkan 20° ke kanan:
  dalam 1 detik bola sudah menggelinding 0,58 blok, 18 titik layar ke kanan (batas 0,5 blok dan 10 titik), dan dalam 2
  detik 1,70 blok. Ujung atas HP diturunkan 12°: bola menggelinding menjauh, 27 titik ke atas di layar (batas 10).
- **HP dipegang diam, tangan sedikit gemetar** (±1,5° acak, 6 detik): dunia diam sama sekali (120 kali diukur, semua
  nilai tepat 0) dan bola tidak bergeser (0,012 blok dari tempatnya, sama seperti sebelum gemetar; batas 0,02).
- **HP tanpa sensor:** 2,5 detik kemudian berhenti mendengarkan dan tidak ada tombol, kapan pun dilihat. Diuji dua kali:
  sebagai Chrome versi baru (yang punya fitur "minta izin" seperti iPhone, tetapi tanpa jendela izin), dan sebagai
  Android lama atau Firefox (tanpa fitur itu). Yang pertama mewakili Android dengan sensor gerak diblokir dan laptop
  layar sentuh tanpa sensor. Sebelum diperbaiki 20 Des, di sana tombol iPhone muncul setiap kunjungan; uji yang sama
  pada versi lama memang menunjukkan tombol itu.
- **Goyang:** tiga hentakan kuat. Gempa terjadi 17 milidetik setelah hentakan ketiga (229 milidetik sejak hentakan
  pertama; batas 300). Di kotak sekitar judul, selisih gambar 11,2 pada detik ke-1,2 (batas paling sedikit 4: hurufnya
  runtuh) dan 0,6 pada detik ke-8 (batas paling banyak 3: judulnya utuh lagi). Gambarnya juga dilihat langsung: pada
  detik ke-1,2 huruf-hurufnya tergeletak di rumput, pada detik ke-8 terbaca lagi "EZRA BRILLIANT". Goyangan kedua 1
  detik kemudian tidak membuat gempa (jeda 3 detik). Ketukan kecil (6 m/s²) tiap setengah detik selama 5 detik tidak
  membuat gempa. Goyangan saat peta terbuka tidak membuat gempa; setelah peta ditutup, goyangan berikutnya membuat gempa
  lagi.
- **Balik:** terdeteksi 0,31 detik setelah HP dibalik (batas 0,5). 2 detik kemudian kedua bola melayang 3 blok (batas
  2,9). HP tegak lagi: 4 detik kemudian kedua bola sudah di tempatnya (0,012 blok; batas 0,05). Dibiarkan terbalik:
  mulai turun sendiri pada detik ke-12,3 (batas 12,5) dan sudah di bawah pada detik ke-15,3 (batas 15,8), padahal HP
  masih terbalik.
- **iPhone:** tombol muncul 1 detik setelah dunia siap, dengan kata-kata persis, tanpa jendela izin sebelum diketuk.
  Tombol tidak menutupi joystick (jaraknya 8 titik) atau tombol Jump (40 titik), di Tour maupun Play, dan di Play
  ketukan di tengahnya memang mengenai tombol itu. Tombol hilang saat peta dibuka dan muncul lagi saat peta ditutup.
  - Diketuk: izin diminta (untuk dua sensor sekaligus), tombol hilang, dunia menyala.
  - Ditolak: tombol hilang, dan tidak muncul lagi setelah halaman dimuat ulang.
  - ×: sama, tanpa meminta izin.
  - Tidak dijawab: tombol muncul lagi setelah halaman dimuat ulang.
  - Izin yang sudah diingat Safari: tombol tidak pernah muncul, dunia langsung menyala.
  - Di layar selebar 320 titik (iPhone SE lama), kata-katanya dipotong "…" supaya × tetap di dalam layar.
- **Tab disembunyikan:** sensor berhenti dibaca, dan dibaca lagi saat tab terlihat.
- **Tur tidak berubah:** kesepuluh pulau tur difoto di desktop dan HP (dua puluh gambar, dengan cara gambar biasa tanpa
  kartu grafis) dan dibandingkan dengan foto `main` tanggal 18 Des: selisih 0,5 sampai 4,3; 16 dari 20 di bawah batas
  3. Empat yang di atas batas (3,3; 4,3; 3,3; 3,6) dilihat langsung berdampingan: adegannya sama, hanya letak awan di
  bawah pulau yang berbeda (dan ayam di pulau POS sedang mematuk di tempat lain). Awan bergerak terus, dan letaknya saat
  difoto tergantung berapa lama halaman dimuat, jadi angkanya berubah setiap kali difoto: cabang ini sendiri, difoto dua
  kali, berselisih sampai 5,8 dengan dirinya sendiri, dan `main` yang difoto ulang hari ini berselisih sampai 6,8 dengan
  foto `main` 18 Des. Di pulau pertama, satu-satunya perubahan adalah bola baru.
- **Ukuran unduhan:** unduhan pertama setiap pengunjung bertambah 11 byte (batas 1.000), bagian dunia 3D bertambah
  2.499 byte (batas 3.000), dan tampilannya (CSS) tidak bertambah. Bagian tilt sendiri (11.690 byte, plus 387 byte
  tampilan) hanya diunduh di HP yang punya sensor gerak.
- **Tes otomatis:** 1.557 lulus.

**Yang belum diuji, dan harus dicoba di HP sungguhan:**
- Jendela izin Apple yang asli. Di uji, jawabannya ditiru.
- Rasanya memiringkan: apakah bola terlalu cepat atau terlalu lambat, dan seberapa cepat dunia "tenang" mengikuti cara
  HP dipegang. Sekarang 9 detik: HP yang dimiringkan lalu ditahan membuat bola menggelinding beberapa detik, lalu
  dunia tenang lagi. Itu disengaja, supaya orang yang berganti posisi duduk tidak melihat dunia terus miring.
- Apakah berjalan sambil memegang HP, atau menggulir halaman, memicu gempa. Batasnya tiga hentakan di atas 12 m/s²
  dalam 0,9 detik.
- HP diputar mendatar (landscape).
- HP Android murah. Bila terasa berat, situs menurunkan mutu gambarnya sendiri (lalu daun gempa lebih sedikit), tetapi
  ini belum diukur.
- Bunyi "duk" saat gempa belum pernah didengar siapa pun. Uji otomatis tidak bersuara.
- Belum ada yang melihat langsung bunga condong, lentera berayun, Ezra condong dan awan bergeser saat HP dimiringkan.
  Arah gerak keempatnya hanya diperiksa di kode, tidak di layar. Yang dilihat di gambar hanya bola (menggelinding dan
  melayang), huruf judul, burung, dan daun.
- Situs mengenali iPhone dan iPad dari cara browser memperkenalkan dirinya. iPad baru memperkenalkan diri sebagai Mac,
  jadi dikenali dari layar sentuhnya. Ini belum dicoba di iPhone atau iPad sungguhan. Kalau di iPad tombolnya tidak
  muncul, dunia di iPad itu tetap diam, tanpa kerusakan lain.
- Android: Chrome versi baru juga punya fitur "minta izin" seperti iPhone, tetapi tidak menampilkan jendela izin.
  Situs memperlakukannya seperti Android biasa: tidak ada tombol, dan dunia langsung ikut bergerak bila sensornya
  mengirim data. Ini diuji dengan Chrome otomatis (yang memang punya fitur itu), belum di HP Android sungguhan.

**Keputusan pembangun yang boleh Ezra ubah.** Spesifikasi menyerahkan semua angka kepada pembangun; masing-masing mudah
diganti:
- Miring: getaran tangan di bawah 2,5° diabaikan, miring penuh dicapai 26° di atasnya, dan dunia mengikuti cara HP
  dipegang dalam kira-kira 9 detik. Bola diam baru mulai menggelinding bila dunia miring lebih dari sekitar 4,6°.
- Ezra condong paling banyak sekitar 6°, hanya tampilan.
- Goyang: tiga hentakan di atas 12 m/s² dalam 0,9 detik; paling cepat satu gempa tiap 3 detik.
- Gempa: kamera bergetar 0,8 detik, paling jauh 0,12 blok. Bunyinya memakai bunyi yang sudah ada (awan menangkap Ezra),
  agak pelan. Huruf judul runtuh dengan 45% kekuatan pukulan, tanpa bunyi pukulan dan tanpa serpihan, dan utuh lagi
  paling lama 1,7 detik kemudian. 6 daun per pohon. Bola melompat kecil ke arah acak dan diam di tempat jatuhnya, tidak
  kembali ke tempat asal.
- Balik: HP harus terbalik 0,25 detik. Benda naik selama 1,5 detik (bola 3 blok, kupu-kupu 4 sampai 6 blok) dan turun
  selama 3 detik; paling lama 12 detik melayang. Di udara, satu daun naik dari tiap pohon dekat setiap 0,3 detik; saat
  turun, 3 daun jatuh dari atas tiap pohon.
- Mutu gambar rendah: 3 daun gempa per pohon (bukan 6), dan tidak ada daun naik saat HP terbalik.
- Saat closeup, peta, Ezra Bot atau panel Workshop terbuka: miring hanya 35%, tanpa gempa dan tanpa balik.
- iPhone: tombol muncul lagi setiap kunjungan sampai dijawab. Situs menunggu 1 detik dulu, karena Safari kadang mengingat
  izin, dan bila data sudah datang tombol tidak perlu muncul.
- Bentuk tombol: gaya tombol HUD yang sudah ada, ikon HP miring, × berlabel "Don't show this again".
- Letak bola baru: di rumput kiri papan info, di bawah judul, jauh dari tempat duduk Ezra.
- Bunga condong lewat bahan angin yang dipakai bersama; awan bergeser sedikit ke arah miring.

**Penting saat deploy:** build harus dibuat dengan tiga nilai `VITE_EMAILJS_*` terisi, kalau tidak formulir kontak di
chat Ezra Bot rusak.

## 8. Setelah semua contoh dinilai

Untuk tiap fitur yang lolos: tulis rancangan penuh di `docs/superpowers/specs/`, minta persetujuan Ezra, baru susun
rencana pengerjaan. Fitur yang dibuang ditandai di `docs/ideas.md`, tidak dihapus.
