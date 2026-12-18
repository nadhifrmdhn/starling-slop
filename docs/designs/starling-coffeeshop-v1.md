# Starling-to-Coffeeshop: Game Web 3D Isometrik Zero-to-Hero (V1)

*   **Author:** nadhiframa
*   **Status:** Proposed (Revised after 5-Stage Review)
*   **Date:** 2026-12-18

--------------------------------------------------------------------------------

## Overview

Dokumen ini merancang **Versi 1 (V1)** dari game web simulasi bisnis kopi Indonesia bergaya **3D low-poly isometrik** yang berjalan langsung di browser PC dan layar sentuh HP (responsif Portrait dan Landscape) dengan biaya hosting Rp 0 di Cloudflare Pages. Pemain menjalani perjalanan *zero to hero* dalam satu kawasan perkantoran Indonesia yang sama: memulai dari 1 sepeda *starling* (gerobak kopi sepeda), berkembang menjadi armada 2–3 sepeda listrik berbox kopi keliling yang dikelola lewat antarmuka smartphone dalam game, hingga menyewa dan mengoperasikan 1 ruko coffeeshop 1 lantai di pinggir jalan kawasan tersebut.

Target pemain utamanya adalah pekerja kantoran dan pemain kasual yang bermain santai selama 2–5 menit di sela kesibukan kerja, serta tetap dapat membiarkan game berjalan di monitor kedua atau menutup tab (*idle* dan *AFK-safe*) tanpa risiko bangkrut diam-diam. V1 dibangun secara solo oleh non-developer dengan bantuan AI menggunakan TypeScript + Three.js, memakai arsitektur simulasi headless yang dipisahkan dari pabrik mesh 3D prosedural sehingga gaya visual khusus (`.glb`) dapat ditukar pada rilis berikutnya tanpa menulis ulang logika game.

### Glosarium Istilah Lokal & Makna Mekaniknya

*   **Starling (Starbucks Keliling):** Unit jualan awal berupa sepeda ontel dengan termos air panas dan rentengan kopi sachet berkapasitas terbatas (30 gelas per muatan).
*   **Sepeda Listrik Kopi Keliling:** Unit jualan Fase 2 berupa sepeda listrik berbox pendingin kopi siap saji (serupa konsep gerai kopi sepeda listrik keliling perkotaan) dengan kapasitas 40–50 gelas dan kecepatan gerak lebih tinggi.
*   **Ngetem:** Berhenti di salah satu titik ramai (Lobi Kantor, Taman/Kantin, Halte) untuk otomatis melayani pembeli yang lewat.
*   **Satpol-X:** Instansi ketertiban parodi fiktif yang memicu alert razia berdurasi 15 detik di zona pinggir jalan; pemain dapat menekan 1 tombol pindah ke gang aman, membayar negosiasi, atau terkena denda bila waktu habis.
*   **Pungli:** Pungutan liar oleh tokoh preman parodi lokal di lokasi ngetem dengan pilihan bayar, nego berpeluang, atau pindah lokasi.
*   **Kasbon Agen / Pinjol Kilat:** Pinjaman darurat nominal kecil dengan biaya tinggi dan jatuh tempo singkat; keterlambatan memicu efek *debt collector* parodi yang menurunkan minat pembeli.
*   **Kredit UMKM:** Pinjaman modal usaha dengan cicilan harian tetap untuk mempercepat pembelian sepeda listrik atau sewa ruko coffeeshop.
*   **Saweria / Trakteer:** Platform donasi sukarela eksternal di Indonesia untuk mendukung pembuat game secara non-kompetitif.

## The Problem

1.  **Celah Hiburan Web Ringan Bertema Budaya Harian Indonesia:** Game simulasi lokal bergaya diorama 3D sudut tetap dari atas (seperti *Warung Life Simulator*) menunjukkan minat pasar pada tema keseharian dan komedi satir lokal, namun umumnya hadir sebagai aplikasi unduhan ratusan megabyte di toko aplikasi. Pekerja kantoran yang ingin bermain singkat di browser PC atau HP saat jeda kerja terhambat oleh kebutuhan instalasi, ukuran unduhan besar, atau keharusan membuat akun.
2.  **Benturan Ritme antara Game Aktif dan Game Idle di Jam Kerja:** Game simulasi yang menuntut perhatian penuh menghukum pekerja saat harus rapat mendadak, sedangkan game *idle* murni tanpa tantangan jam ramai, cuaca, atau drama berisiko kehilangan daya tarik pada sesi awal.
3.  **Risiko Gagal Bangun pada Proyek 3D Solo Non-Developer:** Menggabungkan dunia 3D bebas dengan kamera orbit penuh, banyak fase berbeda arsitektur, dan pembuatan aset grafis final sekaligus pada proyek pertama berisiko membuat proyek terhenti sebelum selesai dan membebani memori WebGL pada Safari iOS serta HP Android kelas menengah.

**Solusi yang Diusulkan:**
Membangun V1 sebagai *vertical slice* ringkas berdurasi 20–45 menit (4–9 hari in-game) di satu kawasan perkantoran 3D isometrik (target boot awal `<= 4 MB`, batas keras `<= 5 MB`, total aset `< 15 MB`, nol login/server). Inti simulasi bisnis berjalan deterministik di modul TypeScript murni tanpa ketergantungan Three.js/DOM, seluruh 3 fase memakai satu abstraksi `SalesUnit`, dan visual V1 memakai pabrik mesh prosedural tipis yang membaca dimensi langsung dari peta grid 2D.

## Goals

*   **G1 — Satu Siklus Zero-to-Hero Utuh (20–45 Menit / 4–9 Hari In-Game):** Pemain menyelesaikan perjalanan lengkap dari Fase 1 (1 sepeda starling) → Fase 2 (sepeda listrik + 2–3 rider yang ditugaskan dari UI Smartphone) → Fase 3 (menyewa ruko coffeeshop 1 lantai terbuka, upgrade *manual brew* ke mesin espresso, dan etalase camilan) tanpa kebuntuan (*soft-lock*).
*   **G2 — Hibrida Aktif + Idle yang Aman di Jam Kerja:**
    *   Penjualan berjalan otomatis saat *ngetem* maupun saat tab ditutup. Pendapatan *offline* dibatasi secara seragam oleh **sisa stok (`stockCups`)** dan jendela waktu maksimum 4 jam (tanpa restok otomatis saat offline) sehingga jeda rapat tidak pernah melompati fase permainan.
    *   Tersedia mini-game racik manual 1 jempol opsional (+40% tips & layanan instan 1 gelas), jam ramai (pagi Lobi, siang Taman/Kantin, sore Halte), dan cuaca dinamis (cerah, hujan, panas).
    *   Membiarkan tab terbuka di monitor kedua tidak membekukan penjualan pasif (hanya menghentikan pemicu bahaya), dan menutup tab tidak pernah menyebabkan bangkrut atau kekalahan razia diam-diam.
*   **G3 — Empat Drama Satir & Pemulihan Utang Tanpa Hapus Save:** Empat kejadian parodi fiktif (`SATPOL_ZONE_ALERT`, `PUNGLI_EXTORTION`, `VIRAL_CUSTOMER`, `COMPETITOR_PRICE_WAR`) berjalan melalui penjadwal anti-tumpuk. Pinjaman berjenjang (`KASBON_PINJOL` dan `KREDIT_UMKM`) menerapkan segel operasional sementara yang hanya membekukan tingkat aset tertinggi tanpa menghapus upgrade permanen, dengan biaya tebusan terjangkau (~1–2 menit main aktif) dan isi ulang konsinyasi darurat bila kas dan stok habis.
*   **G4 — Performa Web Ringan & Kontrol Lintas Perangkat:** Dimainkan di browser desktop (WASD/panah + klik-tujuan) dan layar sentuh HP (responsif Portrait dan Landscape, kontrol tunggal **Tap-to-Move**) dengan target boot awal `<= 4 MB` (batas keras `<= 5 MB`), total V1 `< 15 MB`, target `>= 30 FPS` pada HP Android kelas menengah (Mali-G52 / Adreno 610) dan Safari iOS 16+, serta hosting Rp 0 di Cloudflare Pages.
*   **G5 — Pemisahan Logika & Antarmuka Aset Visual:** Seluruh logika ekonomi, navigasi, drama, pinjaman, dan *offline* terisolasi di `src/sim/` (tanpa impor Three.js, React, atau global browser), sedangkan tampilan entitas 3D dihasilkan melalui satu fungsi pabrik mesh berindeks `AssetId` agar pergantian ke model `.glb` kustom pada rilis lanjutan tidak menyentuh kode simulasi.
*   **G6 — Persistensi Lokal Portabel & Validasi 20–50 Pemain:**
    *   Save `localStorage` berversi (`schemaVersion: 1`) dengan salinan cadangan otomatis dan transfer PC ↔ HP melalui kode `ST1:` (`fflate` + CRC32).
    *   Tautan donasi Saweria/Trakteer menyimpan progres secara sinkron sebelum membuka tab baru.
    *   Tombol `? / Feedback` selalu tersedia sejak detik 0 di `TopHud` (tautan *pre-filled* Google/Tally Form), panel `?debug=1` untuk QA, dan Cloudflare Web Analytics. Target validasi kohor 20–50 pemain uji: minimal **70% responden** menyelesaikan penjualan pertama tanpa panduan eksternal dan minimal **25% responden** melaporkan kembali bermain pada Hari ke-2 (`day2Return`).

## Non-Goals

*   **NG1 — Ekspansi Interior Lantai 2 & Kustomisasi Dekorasi Slot (Dijadwalkan ke V1.1):** Tombol pindah Lantai 2 dan penggantian gaya kursi, meja, serta warna dinding/wallpaper ditunda ke V1.1 setelah alur inti 3 fase tervalidasi.
*   **NG2 — Pipeline Aset `.glb` & Gaya Visual Final (Dijadwalkan ke V1.2):** `GLTFLoader`, `MeshoptDecoder`, skrip validasi `.glb`, dan *prefetch* model 3D tidak dibangun di V1 karena V1 menggunakan mesh prosedural low-poly.
*   **NG3 — Akun Login, Backend Server, Papan Peringkat & SDK Iklan (Dijadwalkan ke V2):** Login Google, *cloud save* otomatis, database server, papan peringkat online, pembelian item berbayar, kode promo kosmetik, dan antarmuka/SDK iklan berhadiah ditunda hingga validasi V1 selesai.
*   **NG4 — Dunia 3D Open-World Bebas, Fisika 3D & Virtual Joystick Mobile:** Tidak membangun peta multi-kota dengan kamera orbit 360°, kejar-kejaran fisika 3D, library fisika 3D (Rapier/Cannon/Ammo), maupun virtual joystick layar sentuh di HP.
*   **NG5 — Mekanik Non-Inti:** Tidak membuat sistem memasak makanan mendalam, penempatan furnitur bebas geser satu per satu, maupun animasi 3D naik-turun tangga.

## Locked Decisions

Seluruh keputusan arsitektur (`OQ1–OQ4`) telah dikunci sebelum perancangan teknis:

*   **OQ1 (Lapisan UI Overlay):** **React + Zustand + Tailwind CSS v4** dengan pembaruan snapshot terbatas `4–10 Hz` (`100–250 ms`).
*   **OQ2 (Ritme Waktu & Offline):** **1 hari in-game = 5 menit nyata (300 detik)**; batas akumulasi *offline* maksimum **4 jam (14.400 detik)** dengan aturan seragam berbasis sisa stok (`stockCups`).
*   **OQ3 (Pengkodean Transfer Save PC ↔ HP):** **`fflate`** (Deflate standar + Base64URL + IEEE 802.3 CRC32) dengan format `ST1:<crc32hex>:<base64url>`.
*   **OQ4 (Validasi Uji Coba 20–50 Pemain):** **100% tanpa kode server** memakai Cloudflare Web Analytics + tombol `? / Feedback` sejak detik 0 menuju Google/Tally Form *pre-filled* + tombol Salin Laporan Debug.

## Open Questions

None.

## Critical User Journeys (CUJs)

### CUJ 1: 60 Detik Pertama & Siklus Jualan Fase 1 (Starling Aktif + Idle)

*   **Given:** Pemain baru membuka URL Cloudflare Pages di browser PC atau HP (Portrait/Landscape) tanpa akun; `localStorage` kosong; unduhan awal selesai dalam batas `<= 5 MB`.
*   **When:** Game terbuka pada jalanan distrik perkantoran dengan petunjuk awal bertahap yang diturunkan langsung dari counter progres (penanda bercahaya di Lobi Kantor bertuliskan *"Ngetem di sini!"*, indikator 30 gelas, dan ruko bertuliskan *"DISEWAKAN"*). Pemain mengetuk/mengklik area Lobi Kantor untuk menggerakkan sepeda, mulai menjual otomatis, mencoba mini-game racik manual 1 jempol saat tombol bonus muncul, lalu bergerak ke Agen Grosir saat stok menipis.
*   **Then:**
    *   Sepeda bergerak mengikuti grid jalanan 2D tanpa tersangkut.
    *   Pembeli datang dan kas bertambah dalam bilangan bulat Rupiah (`integer IDR`).
    *   Mini-game racik memberi bonus `+40%` tips dan layanan instan 1 gelas tanpa menutupi jalanan.
    *   Pengisian stok di Agen Grosir menambah `stockCups` sesuai kas, dan progres tersimpan otomatis ke `localStorage`.

### CUJ 2: Jeda Kerja Kantor (Monitor Kedua & Pindah Tab) Tanpa Bangkrut Diam-Diam

*   **Given:** Pemain berada di Fase 1, 2, atau 3 dengan stok gelas tersisa dan memiliki pinjaman aktif atau risiko razia di jalanan.
*   **When:**
    1.  Pemain mengklik aplikasi kerja di monitor lain (`window.blur`) atau melewati batas waktu diam (`60 detik`) sambil membiarkan tab tetap terlihat selama 15 menit; ATAU
    2.  Pemain menutup tab / berpindah tab (`visibilitychange: hidden`) / mengunci layar HP selama 2 jam, lalu membuka game kembali.
*   **Then:**
    *   Pada skenario monitor kedua (tab tetap terlihat), penjualan pasif dan render 3D tetap berjalan hingga stok habis, sementara pemicu drama, timer razia, dan eskalasi gagal bayar dijeda (`hazardsPaused = true`).
    *   Pada skenario tab tersembunyi/tertutup, simulasi berhenti dan progres tersimpan otomatis; saat kembali (`>= 120 detik` dan ada gelas terjual), sistem menghitung penjualan *offline* deterministik dari sisa `stockCups` saja (efisiensi 50%, tanpa restok otomatis, tanpa drama baru, tanpa penalti utang) lalu menampilkan modal *"Laporan Cuan"*.
    *   Jika razia Satpol-X sedang aktif saat tab ditinggalkan, timer razia membeku di sisa detiknya dan muncul overlay *"Ketuk untuk Lanjut — Razia Berlangsung"* sebelum hitungan mundur berjalan kembali.

### CUJ 3: Fase 2 (Armada Sepeda Listrik) & Penanganan 4 Drama Satir Parodi

*   **Given:** Pemain telah mengumpulkan modal (atau mengambil Kredit UMKM) untuk meningkatkan sepeda ke sepeda listrik dan merekrut 2–3 rider melalui ikon Smartphone.
*   **When:** Pemain menugaskan rider ke titik ramai berbeda (Lobi Kantor, Taman/Kantin, Halte) dan mengisi ulang stok mereka lewat tombol *"Restok Semua"* di tab Stok Smartphone, sementara cuaca berganti dan `DramaDirector` memicu `SATPOL_ZONE_ALERT` (banner alert 15 detik + 1 ketuk pindah ke gang aman) atau `PUNGLI_EXTORTION`, `VIRAL_CUSTOMER`, maupun `COMPETITOR_PRICE_WAR`.
*   **Then:**
    *   Seluruh rider menghasilkan penjualan melalui aturan `SalesUnit` yang sama dengan pemain.
    *   Kejadian drama tidak pernah menumpuk (maksimal 1 aktif + 1 antrean notifikasi Smartphone) dan tidak muncul saat modal lain sedang terbuka.
    *   Setiap pilihan drama menampilkan label efek mekanik eksplisit (perubahan kas, pengali permintaan/harga, atau perpindahan unit) di bawah teks komedi satirnya.

### CUJ 4: Gagal Bayar Cicilan (Fase 1, 2, atau 3), Segel Operasional Sementara & Pemulihan Anti-Soft-Lock

*   **Given:** Pemain memiliki pinjaman aktif (`KASBON_PINJOL` di Fase 1–2 atau `KREDIT_UMKM` di Fase 2–3) dan gagal melunasi cicilan melewati masa tenggang (2 hari in-game berturut-turut saat `cashIdr` tidak mencukupi) hingga kas menyentuh Rp 0 dan stok habis.
*   **When:** Sistem mengeksekusi eskalasi utang: penanda keterlambatan → efek *debt collector* parodi → status segel sementara (`isSealed = true`) pada tingkat aset tertinggi yang sudah terbuka (armada rider di Fase 2; ruko coffeeshop di Fase 3; di Fase 1 hanya efek *debt collector* tanpa penyegelan sepeda utama).
*   **Then:**
    *   Seluruh upgrade permanen dan kepemilikan aset tetap utuh (tidak dihapus); biaya harian (`dailyUpkeepIdr`) dan bunga pinjaman dibekukan selama `isSealed = true`; `cashIdr` dijepit minimum `0`.
    *   Pemain tetap bebas berjalan (`EXPLORE`), bermain mini-game racik (`BREW_MINIGAME`), dan membuka Smartphone (`PHONE_UI`) karena `isSealed` terpisah dari `activeModal`.
    *   Ketika `cashIdr < minRestockCostIdr && stockCups === 0`, Agen Grosir mengaktifkan tombol **Isi Ulang Konsinyasi Darurat (10 gelas tanpa uang muka)** dan gangguan *debt collector* berhenti sementara.
    *   Setelah pemain membayar `reclaimFeeIdr` (dibatasi setara ~15–20 gelas laba bersih / 1–2 menit main aktif) di tab Pinjaman, `isSealed` kembali `false` dan operasional ruko/armada pulih utuh.

### CUJ 5: Fase 3 (Buka Ruko Coffeeshop 1 Lantai & Upgrade Mesin Espresso)

*   **Given:** Pemain telah mengumpulkan uang sewa ruko (`Rp 650.000`) dari hasil starling, armada sepeda listrik, dan/atau Kredit UMKM.
*   **When:** Pemain menyewa ruko di tab Ruko Smartphone, mengarahkan karakter masuk ke zona `SHOPHOUSE_INTERIOR` (atap dan dinding depan otomatis disembunyikan), meningkatkan mesin *manual brew* ke mesin espresso (`Rp 400.000`), dan memasang etalase camilan (`Rp 220.000`) sambil mempertahankan 2–3 rider di luar.
*   **Then:**
    *   Ruko berubah secara visual menjadi kedai aktif di peta yang sama; harga jual per gelas dan laju layanan naik sesuai `BALANCE_CONFIG` sementara armada sepeda listrik di luar tetap menghasilkan pemasukan.
    *   Pemain tetap dapat berjalan di dalam maupun luar kedai serta memakai mini-game racik opsional dengan performa tetap dalam batas NFR (`>= 30 FPS`, `< 15 MB`).

### CUJ 6: Transfer Save PC ↔ HP, Proteksi Error & Umpan Balik Uji Coba

*   **Given:** Pemain bermain di PC kantor lalu ingin melanjutkan progres di HP, atau menemui gangguan `webglcontextlost` / error runtime saat uji coba 20–50 pemain.
*   **When:** Pemain menyalin kode `ST1:` dari modal Ekspor/Impor Save di PC lalu menempelkannya di HP (termasuk skenario kode terpotong/spasi ekstra), mengklik tautan Saweria/Trakteer, atau menekan tombol `? / Feedback` di `TopHud`.
*   **Then:**
    *   Impor kode valid memulihkan progres utuh; kode rusak atau melebihi batas panjang ditolak dengan pesan error spesifik tanpa mengubah progres berjalan.
    *   Tautan Saweria/Trakteer selalu menyimpan progres (`flushNow()`) secara sinkron sebelum membuka tab baru.
    *   Tombol `? / Feedback` terbuka sejak detik 0 dan mengarah ke Google/Tally Form *pre-filled*; bila terjadi crash atau `webglcontextlost` yang gagal pulih, layar pemulihan menampilkan opsi *Muat Ulang*, *Pulihkan Save Cadangan*, dan *Salin Laporan Debug* (lengkap dengan fallback `<textarea>` bila clipboard diblokir WebView).

--------------------------------------------------------------------------------

## Technical Plan (Architecture)

### 1. Batas Arsitektur & Aliran Data Searah

Arsitektur V1 membagi proyek menjadi empat lapisan utama dengan aliran data searah. Aturan lint melarang modul simulasi (`src/sim/`) mengimpor Three.js, React, Howler, Zustand, `fflate`, maupun mengakses global browser sehingga seluruh logika permainan berjalan deterministik di Node/Vitest.

```mermaid
flowchart TD
    Contracts["src/contracts/ + src/data/ (Types, Balance Config, Incidents, 2D District Map)"]
    Sim["src/sim/ (Pure Headless Engine: Simulation Tick, Offline Resolver, 2D NavGrid)"]
    Runtime["src/runtime/ (GameController Loop, AFK/Hazard Pause, SaveManager + fflate, AudioManager)"]
    Render["src/render/ (Three.js Isometric Scene, Procedural EntityMeshFactory, Pointer/Keyboard Input)"]
    UI["src/ui/ (React + Zustand + Tailwind HUD, Smartphone Drawer, Modals, ErrorBoundary)"]

    Contracts --> Sim
    Contracts --> Runtime
    Contracts --> Render
    Contracts --> UI
    UI -->|"Dispatch Intent / Settings"| Runtime
    Render -->|"Ground Tap / WASD Intent"| Runtime
    Runtime -->|"stepSimulation / simulateOffline"| Sim
    Sim -->|"GameState + SimEvent[]"| Runtime
    Runtime -->|"Per-Frame Interpolation"| Render
    Runtime -->|"Throttled Snapshot (4-10 Hz)"| UI
```

### 2. Inti Simulasi Headless (`src/sim/`)

*   **Model Waktu & AFK Tanpa Beku Total di Monitor Kedua:**
    *   Waktu in-game berjalan monotonik (`1 hari = 300 detik`: Pagi Lobi, Siang Taman/Kantin, Sore Halte) menggunakan langkah waktu tetap (*fixed timestep*) dan generator angka acak berbenih (*seeded PRNG*) yang tersimpan di dalam `GameState` agar tes bot selalu deterministik.
    *   Saat tab tetap terlihat (`visibilityState === 'visible'`), kehilangan fokus jendela atau diam `>= 60 detik` hanya mengaktifkan `hazardsPaused` (penjualan pasif dan render tetap berjalan; pemicu drama, timer razia, dan eskalasi gagal bayar dijeda).
    *   Saat tab disembunyikan atau ditutup (`hidden`/`pagehide`), simulasi berhenti dan progres disimpan; saat dibuka kembali, `simulateOffline` menghitung penjualan deterministik **hanya dari sisa `stockCups`** (dibatasi maksimum 4 jam, efisiensi 50%, tanpa restok otomatis, tanpa bahaya).
*   **Abstraksi Terpadu `SalesUnit` & Kalkulasi Langsung:**
    *   Sepeda starling, sepeda listrik pemain, rider Fase 2, dan meja bar coffeeshop berbagi satu struktur `SalesUnit` dengan mata uang bilangan bulat Rupiah (`integer IDR`).
    *   Laju layanan, permintaan, dan harga efektif dihitung melalui satu fungsi murni deterministik (`computeEffectiveRate`) yang menggabungkan jam ramai, cuaca (cerah, hujan, panas—tanpa gauge es terpisah), status perang harga/viral, dan *debt collector*.
    *   Mini-game racik manual 1 jempol memberikan bonus langsung satu kali pada gelas yang diracik (`+40%` tips & layanan instan) tanpa menyimpan daftar buff sementara.
    *   Restok Fase 1 dilakukan dengan menuju Agen Grosir; mulai Fase 2 terbuka tombol 1 ketuk *"Restok Semua"* di tab Stok Smartphone untuk mengisi ulang seluruh unit aktif dari `cashIdr`.
*   **Status Ortogonal (Bebas Soft-Lock), Drama & Pinjaman:**
    *   Status antarmuka (`activeModal: ModalKind | null`), alert jalanan non-pemblokir (`activeAlert: SatpolAlert | null`), dan status segel bisnis (`isSealed: boolean`) dipisahkan secara ortogonal sehingga pemain tetap bisa bergerak, meracik kopi, dan membuka Smartphone saat dalam masa pemulihan segel.
    *   `DramaDirector` membatasi maksimal 1 kejadian aktif + 1 antrean notifikasi Smartphone dengan jeda tenang minimum 90 detik aktif dan nol pemicu saat modal terbuka atau `hazardsPaused`.
    *   `KASBON_PINJOL` dan `KREDIT_UMKM` berbagi satu mesin cicilan harian. Gagal bayar melewati masa tenggang menyegel hanya tingkat aset tertinggi (armada di Fase 2, ruko di Fase 3; sepeda pemain tetap jalan), membekukan bunga & biaya harian, menetapkan `reclaimFeeIdr` terjangkau (~1–2 menit main aktif), dan menyediakan tombol konsinyasi darurat gratis 10 gelas di Agen Grosir khusus saat kas kurang dari harga restok minimum dan stok `0`.
*   **Navigasi Grid 2D Terpadu:** Satu peta grid okupansi 2D (`districtMap.json`) melayani seluruh 6 zona, pathfinding Tap-to-Move pemain, rute rider Fase 2, dan pemeriksaan tabrakan geser ringan untuk WASD PC (tanpa mesin fisika 3D).

### 3. Renderer 3D Isometrik & Pemisahan Visual (`src/render/`)

*   **Satu Sumber Kebenaran Spasial:** Dimensi bangunan, batas zona, titik gang aman, dan pintu ruko didefinisikan satu kali di `districtMap.json`. Pabrik mesh prosedural tipis (`createEntityMesh(assetId, footprintMeters)`) merender geometri low-poly V1 langsung dari dimensi tersebut—menghilangkan risiko ketidaksesuaian ukuran sekaligus menyiapkan satu titik batas bersih untuk mengganti fungsi tersebut dengan `.glb` kustom di V1.2.
*   **Kamera, Cutaway & Performa Statis Mobile:**
    *   Kamera ortografik sudut tetap menghitung frustum dalam **meter dunia** yang dinormalisasi terhadap rasio aspek layar (`aspect = width / height`) sehingga jarak pandang jalanan konsisten antara Portrait HP (`360×640`) dan Landscape PC (`1920×1080`).
    *   Cutaway ruko 1 lantai dipicu langsung secara diskret saat `playerZone === 'SHOPHOUSE_INTERIOR'` dengan menyembunyikan grup atap/dinding depan.
    *   Performa dijaga lewat pengaturan statis ringan (pembatasan DPR, pencahayaan 2 sumber, `MeshLambertMaterial`, *blob shadow* transparan tanpa shadow map dinamis, tanpa *post-processing*), serta penangan tunggal `webglcontextlost` dan `webglcontextrestored` pada elemen `<canvas>`.
*   **Kontrol Lintas Perangkat:** Memakai Pointer Events API dengan penjagaan target kanvas agar ketukan UI tidak bocor ke dunia 3D. HP menggunakan **Tap-to-Move** sebagai kontrol tunggal; PC menggunakan WASD/panah dan klik-tujuan.

### 4. Lapisan UI React & Jembatan Runtime (`src/ui/`, `src/runtime/`)

*   **Kepemilikan DOM Tegas:** `<canvas>` dimiliki oleh HTML induk di luar kontainer `#ui-root` milik React sehingga inisialisasi WebGL dan input tidak pernah berpacu dengan proses mount React.
*   **Store Zustand Terbatas:** `gameController` mendorong proyeksi snapshot state ke `hudStore` pada laju `4–10 Hz` (atau segera saat event diskret) untuk mengurangi beban rekonsiliasi React dan alokasi objek per detik; seluruh perintah tombol (termasuk bisu audio) dikirim kembali ke `Runtime` sehingga `Runtime` dan `Render` tidak pernah bergantung pada `src/ui/`.
*   **Onboarding Berbasis Counter:** Petunjuk 60 detik pertama diturunkan langsung dari counter state (`totalCupsSold`, `restockCount`, `phase`) tanpa modul tracker terpisah. Tombol `? / Feedback` tersedia sejak detik 0 di `TopHud`.
*   **Persistensi Ringkas & Portabel:** Satu modul `saveManager` mengelola penyimpanan `localStorage` dengan salinan cadangan otomatis sebelum setiap tulis, validator skema TypeScript murni (menolak `NaN`/`Infinity` dan mengunci auto-save bila mendeteksi `schemaVersion` lebih tinggi), kode transfer `ST1:` memakai `fflate` + IEEE 802.3 CRC32 (dengan batas ukuran input sebelum dekompresi), serta banner non-destruktif berbasis event `storage` saat tab lain aktif.
*   **Audio, Monetisasi & QA Tanpa Server:** Audio dikelola `Howler.js` memakai pasangan `.webm` + `.mp3` agar kompatibel di Safari iOS dengan tombol bisu permanen. Tautan Saweria/Trakteer selalu memanggil penyimpanan sinkron lebih dulu. Validasi 20–50 pemain memakai Cloudflare Web Analytics (aktif hanya pada build produksi), tautan Google/Tally Form *pre-filled* 4 field, React `ErrorBoundary` + listener error global dengan Salin Laporan Debug, serta panel `?debug=1`.

--------------------------------------------------------------------------------

## Alternatives Considered

### Alternative A: Dunia 3D Open-World Bebas dengan Kamera Orbit Penuh & Multi-Kota

*   **Pros:** Memberikan eksplorasi spasial luas lintas distrik tanpa batas jalan tunggal.
*   **Cons:** Membutuhkan streaming peta besar, konsumsi memori WebGL yang melampaui batas tab Safari iOS (~250–350 MB), kontrol kamera dua jari yang menyulitkan pemakaian satu tangan di HP, dan lipat ganda kebutuhan aset 3D.
*   **Reason for Rejection:** Tidak sesuai dengan target sesi santai 2–5 menit di browser HP dan melampaui kapasitas pembangunan solo. Diganti dengan 3D isometrik sudut tetap pada satu kawasan perkantoran.

### Alternative B: Visual 2D Isometrik atau Memotong Fase 2 & 3 Menjadi Layar Kemenangan V1

*   **Pros:** Ukuran unduhan lebih kecil (< 2 MB), tanpa kompleksitas WebGL, dan waktu bangun awal lebih pendek.
*   **Cons:** Menghilangkan daya tarik visual diorama 3D yang menjadi inti konsep serta memutus siklus progresi armada sepeda listrik dan coffeeshop dalam V1.
*   **Reason for Rejection:** Identitas 3D low-poly isometrik dan pengalaman 3 fase utuh hingga coffeeshop 1 lantai dipertahankan sebagai nilai inti V1; pemangkasan cakupan dilakukan dengan memindahkan Lantai 2 dan dekorasi slot ke V1.1 serta memotong pipeline `.glb` hingga V1.2.

### Alternative C: Bangkrut Permanen (Hapus Save) atau Penggantian Segel Menjadi Potong Omzet Otomatis

*   **Pros:** Bangkrut permanen memberi konsekuensi *survival* keras; potong omzet otomatis menghilangkan status `isSealed` dan tombol konsinyasi darurat sepenuhnya.
*   **Cons:** Bangkrut permanen meningkatkan risiko *churn* pekerja kantoran yang sedang rapat; potong omzet otomatis mengurangi momen drama satir "ruko disegel *debt collector*" yang diinginkan konsep.
*   **Reason for Rejection:** Bangkrut permanen ditolak karena bertentangan dengan target retensi kasual; untuk V1 dipilih **segel sementara ringan** (`isSealed: boolean` + `reclaimFeeIdr` terjangkau ~1–2 menit main + konsinyasi gratis saat kas dan stok nol) agar drama satir tetap terasa tanpa *soft-lock*.

### Alternative D: Login Akun Google, Backend Server & Papan Peringkat Online Sejak V1

*   **Pros:** Sinkronisasi progres otomatis lintas PC–HP, papan peringkat kompetitif, dan telemetri corong otomatis tanpa mengisi form.
*   **Cons:** Menimbulkan biaya operasional server, pemeliharaan autentikasi dan privasi data, serta gesekan pendaftaran akun sebelum inti gameplay teruji oleh 20–50 pemain.
*   **Reason for Rejection:** Melanggar batas anggaran Rp 0 dan menambah beban pemeliharaan backend sebelum validasi produk. Diganti dengan `localStorage` berversi plus kode transfer `ST1:` (`fflate`) dan Google/Tally Form *pre-filled*.

### Alternative E: Virtual Joystick di HP & Kejar-Kejaran Fisika 3D Penuh Saat Razia Satpol-X

*   **Pros:** Memberikan kendali arah manual langsung saat menghindari razia di jalanan.
*   **Cons:** Di layar Portrait HP sempit, virtual joystick bentrok dengan ketukan UI dan menutupi arah pandang; kejar-kejaran fisika 3D membutuhkan AI kejar dan deteksi tumbukan yang rawan bug layar sentuh.
*   **Reason for Rejection:** Mengganggu ergonomi satu tangan di HP dan memperbesar ruang bug input. Diganti dengan **Tap-to-Move** sebagai kontrol tunggal HP dan razia berbasis banner alert zona 15 detik + tombol 1 ketuk pindah ke gang aman.

### Alternative F: Mesin Fisika 3D (Rapier/Cannon/Ammo) & Pipeline `.glb` + Meshopt di V1

*   **Pros:** Deteksi tabrakan fisik siap pakai dan pemuat aset `.glb` terkompresi sudah terpasang sejak V1.
*   **Cons:** Menambah 1–2 MB WASM serta biaya penyetelan tabrakan berlebih untuk peta 1 jalanan; membangun loader `.glb`, `validate-assets.mjs`, dan *prefetch* 70% untuk aset yang belum ada di V1 menambah beban pemeliharaan tanpa manfaat bagi tester V1.
*   **Reason for Rejection:** Diganti dengan grid navigasi 2D (`Uint8Array`) dan pabrik mesh prosedural tipis (`createEntityMesh`) yang siap diganti ke `.glb` pada V1.2 saat aset seni tersedia.

### Alternative G: Alternatif Lapisan UI (`OQ1`), Ritme Waktu (`OQ2`), Kompresi Save (`OQ3`), dan Telemetri (`OQ4`)

*   **Pros:**
    *   *UI (Preact / Vanilla HTML):* Menghemat ~40–50 KB JS awal dibanding React.
    *   *Ritme Waktu (Cepat 3 mnt/2 jam atau Santai 8 mnt/8 jam):* Ritme cepat memadatkan siklus hari dalam 20 menit; ritme santai menutup 1 hari kerja penuh.
    *   *Save (`lz-string` / JSON mentah):* Library lebih kecil (`lz-string`) atau nol dependensi (JSON Base64URL).
    *   *Telemetri (Cloudflare Pages Function):* Merekam *drop-off* 60 detik pertama tanpa menunggu pemain mengisi form.
*   **Cons:**
    *   *UI:* Vanilla DOM lambat dirawat untuk banyak tab Smartphone responsif; Preact sesekali butuh penyesuaian kompatibilitas paket React.
    *   *Ritme Waktu:* 3 menit/hari terasa terburu-buru di kantor, sedangkan 8 menit/hari hanya memuat 2–5 hari in-game dalam tes 20–45 menit.
    *   *Save:* `lz-string` non-standar untuk migrasi server masa depan; JSON mentah menghasilkan kode teks 2–3× lebih panjang di chat HP.
    *   *Telemetri:* Menambah kode fungsi serverless dan konfigurasi binding dashboard Cloudflare.
*   **Reason for Rejection:** Dipilih kombinasi **React + Zustand + Tailwind v4** (kecepatan bangun UI responsif bersama AI), **5 menit/hari & batas offline 4 jam** (seimbang antara sesi 20–45 menit dan jeda setengah hari kerja), **`fflate`** (ringkas dan standar Deflate), serta **nol kode server** (menjaga kesederhanaan operasi Rp 0 di V1).

### Alternative H: Lantai 2, Kustomisasi Furnitur/Wallpaper Slot, Penempatan Furnitur Bebas & Masak Mendalam di V1

*   **Pros:** Menambah variasi dekorasi interior dan aktivitas dapur sejak rilis awal.
*   **Cons:** Menggandakan jumlah aset ruang, logika keterjangkauan furnitur, dan cabang interaksi di luar inti bisnis kopi sehingga memperlambat rilis uji coba 20–50 pemain.
*   **Reason for Rejection:** Penempatan furnitur bebas, animasi tangga 3D, dan masak mendalam di luar fokus produk; **Lantai 2 (pindah lantai instan)** dan **kustomisasi berbasis slot** dijadwalkan ke V1.1 agar V1 fokus memvalidasi tulang punggung 3 fase.

--------------------------------------------------------------------------------

## Non-Functional Requirements

### Security & Privacy
*   **Zero PII:** V1 tidak mengumpulkan email, akun, kata sandi, atau cookie pelacakan (Cloudflare Web Analytics berjalan tanpa cookie dan hanya diinjeksi pada build produksi).
*   **Keamanan Input Save & Tautan Eksternal:** Tautan Saweria/Trakteer dan Form Playtest dibuka dengan `rel="noopener noreferrer"` setelah `saveManager.flushNow()`. Impor kode `ST1:` dibatasi panjang string `<= 16.384 karakter` sebelum dekompresi `fflate.inflateSync` untuk mencegah *decompression bomb*, lalu melewati verifikasi CRC32 dan sanitizer bilangan bulat terbatas.
*   **Batas Anti-Cheat Client-Side:** Checksum CRC32 mendeteksi kerusakan salin-tempel, bukan mencegah manipulasi lokal pemain tunggal (diterima karena V1 tanpa papan peringkat online).

### Performance & Latency
*   **Anggaran Ukuran Unduhan:** Target boot awal `<= 4 MB` (batas keras `<= 5 MB`); total seluruh aset V1 `< 15 MB`. Dengan visual prosedural V1 dan 1 bundel Vite standar + audio sprite, ukuran terkompresi aktual diperkirakan ~0,5–1,5 MB.
*   **Anggaran Render WebGL Mobile:** Target `>= 30 FPS` pada **HP Android kelas menengah (Mali-G52 / Adreno 610)** dan **Safari iOS 16+**; DPR dibatasi statis `Math.min(window.devicePixelRatio, 1.5)`; `<= 60` *draw call*; `<= 40.000` segitiga tampak; 1 `HemisphereLight` + 1 `DirectionalLight`; `MeshLambertMaterial` dan *blob shadow* transparan tanpa *dynamic shadow map* maupun *post-processing*; estimasi puncak memori terdekode JS+WebGL `<= 120 MB`.
*   **Batas Frekuensi UI:** Pembaruan snapshot ke store React/Zustand dibatasi `4–10 Hz` (`100–250 ms`) untuk mengurangi beban rekonsiliasi React dan alokasi objek per detik di sela loop render.

### Rollout & Rollback
*   **Deploy via Cloudflare Pages Preview:** Setiap tahap diuji pada URL preview Cloudflare Pages (PC, Safari iOS 16+, Chrome Android) sebelum promosi ke produksi.
*   **Header Cache (`public/_headers`):** Menetapkan `Cache-Control: no-cache` pada `/` **dan** `/index.html`, `Cache-Control: public, max-age=31536000, immutable` pada `/assets/*` (bundel ber-hash Vite), serta `Cache-Control: public, max-age=86400` pada `/audio/*`.
*   **Keamanan Rollback Save:** Jika `loaded.schemaVersion > CURRENT_SCHEMA_VERSION`, auto-save otomatis dikunci agar versi lama tidak menimpa data versi baru dan pengguna diberi pemberitahuan serta opsi salin kode mentah.

--------------------------------------------------------------------------------

## Risks & Mitigations

| Risiko / Batas Platform | Dampak | Mitigasi V1 |
| :--- | :--- | :--- |
| **iOS Safari ITP menghapus `localStorage` setelah 7 hari tidak aktif** | Pemain kehilangan progres jika libur bermain lebih dari seminggu. | Tampilkan keterangan penyimpanan lokal dan sediakan tombol 1 ketuk salin kode backup `ST1:` di menu Save. |
| **In-App WebView (WhatsApp, Instagram, LINE)** | Sering mengisolasi `localStorage`, memblokir `navigator.clipboard.writeText()`, dan membatasi `target="_blank"`. | Deteksi pola umum in-app WebView untuk menampilkan banner ringan *"Buka di Chrome/Safari agar save tersimpan"*, dan sediakan fallback `<textarea>` manual bila API clipboard gagal. |
| **Batas RAM WebGL Mobile (~250–350 MB) & `webglcontextlost`** | Layar hitam atau tab dimuat ulang paksa oleh iOS Safari saat pindah aplikasi. | V1 memakai mesh prosedural hemat memori tanpa tekstur besar; listener tunggal `webglcontextlost` pada `<canvas>` memanggil `e.preventDefault()`, menyimpan save, menjeda simulasi, dan menawarkan pemulihan/muat ulang bila `webglcontextrestored` tidak tiba dalam 5 detik. |
| **Bias *Survivorship* Validasi Tanpa Server (OQ4)** | Pemain yang bingung di 60 detik pertama dan langsung menutup tab tidak tercatat di form sukarela. | Tempatkan tombol `? / Feedback` permanen di `TopHud` sejak detik 0 dan dampingi kohor 20–50 tester dengan tindak lanjut manual pada Hari ke-2. |
| **Pembengkakan Ruang Lingkup Solo Non-Developer** | Proyek berhenti di tengah jalan bila terlalu banyak modul dan fitur spekulatif. | Batasi V1 ke 34 item file terstruktur lintas 5 tahap yang masing-masing lulus `npm run build` dan `npm test`, serta tunda Lantai 2 (V1.1), aset `.glb` (V1.2), dan akun/iklan (V2). |

--------------------------------------------------------------------------------

## Additional Resources

*   Dokumen ini bersifat mandiri; seluruh keputusan dari fase ideasi dan tinjauan desain telah digabungkan langsung ke dalam bagian `Locked Decisions`, `Technical Plan`, dan `Detailed Implementation Plan`.
*   Acuan gaya visual: tampilan diorama 3D low-poly isometrik bersudut tetap dari atas dengan pencahayaan hangat, trotoar hitam-putih perkotaan Indonesia, serta ikon Smartphone mengambang di pojok layar.

## Future Improvements

*   **V1.1 — Ekspansi Interior Ruko:** Menambahkan tombol pindah Lantai 2 instan di depan tangga (pergantian grup lantai & grid navigasi secara atomik) serta kustomisasi interior berbasis slot (gaya kursi, meja, warna dinding, dan wallpaper).
*   **V1.2 — Pergantian Gaya Visual 3D Khusus (`.glb`):** Menambahkan `GLTFLoader` + `MeshoptDecoder` dan skrip validasi `.glb` di balik batas fungsi `createEntityMesh` untuk mengganti mesh prosedural V1 dengan aset visual kustom tanpa mengubah `src/sim/`.
*   **V2 — Akun Google, Cloud Save, Papan Peringkat & Iklan Berhadiah:** Setelah target validasi 20–50 pemain tercapai (`>= 70%` penjualan pertama tanpa panduan, `>= 25%` kembali Hari ke-2), menambahkan autentikasi Google, *cloud save*, papan peringkat, integrasi `IRewardedAdProvider`, serta kawasan kota dan cabang coffeeshop tambahan.

--------------------------------------------------------------------------------

## Detailed Implementation Plan

Proyek baru (*greenfield*) ini disusun dalam **5 tahap berurutan (`Tahap 0` hingga `Tahap 4`)** berisi **34 item file** (1 file per item). Setiap tahap memiliki gerbang keluar (*exit gate*) yang menjaga repositori selalu dapat di-build, di-lint, dan diuji sebelum berpindah ke tahap berikutnya.

### Spesifikasi Kontrak & Parameter Numerik (Zero-Decision Reference)

#### A. Kontrak TypeScript Inti (`src/contracts/types.ts`)

```ts
export type BusinessPhase = 'PHASE_1_STARLING' | 'PHASE_2_FLEET' | 'PHASE_3_CAFE';
export type UnitKind = 'STARLING_BIKE' | 'EBIKE_PLAYER' | 'EBIKE_RIDER' | 'SHOP_COUNTER';
export type EquipmentTier = 'MANUAL_BREW' | 'ESPRESSO';
export type ZoneId =
  | 'OFFICE_LOBBY'
  | 'PARK_CANTEEN'
  | 'BUS_STOP'
  | 'WHOLESALE_SUPPLIER'
  | 'COMPETITOR_CAFE'
  | 'SHOPHOUSE_INTERIOR'
  | 'SAFE_ALLEY';
export type WeatherKind = 'SUNNY' | 'RAIN' | 'HOT';
export type ModalKind =
  | 'BREW_MINIGAME'
  | 'EVENT_MODAL'
  | 'PHONE_UI'
  | 'OFFLINE_SUMMARY'
  | 'SAVE_TRANSFER'
  | 'AFK_RESUME';
export type IncidentId =
  | 'SATPOL_ZONE_ALERT'
  | 'PUNGLI_EXTORTION'
  | 'VIRAL_CUSTOMER'
  | 'COMPETITOR_PRICE_WAR';
export type LoanKind = 'KASBON_PINJOL' | 'KREDIT_UMKM';

export interface SalesUnit {
  id: string;
  kind: UnitKind;
  zoneId: ZoneId;
  pos: { x: number; z: number };
  path: Array<{ col: number; row: number }>;
  stockCups: number;
  maxStockCups: number;
  equipmentTier: EquipmentTier;
  hasSnackDisplay: boolean;
  active: boolean;
}

export interface LoanRecord {
  id: string;
  kind: LoanKind;
  remainingIdr: number;
  dailyInstallmentIdr: number;
  overdueDays: number;
}

export interface SatpolAlert {
  zoneId: ZoneId;
  remainingSec: number; // Mulai dari 15 detik; membeku saat activeModal !== null || hazardsPaused
}

export interface TimedEffect {
  source: 'VIRAL_BOOST' | 'VIRAL_PENALTY' | 'PRICE_WAR_DISCOUNT' | 'PRICE_WAR_HOLD' | 'PRICE_WAR_PROMO';
  demandMul: number;
  priceMul: number;
  expiresAtGameSec: number;
}

export interface GameState {
  phase: BusinessPhase;
  cashIdr: number;                // Selalu integer >= 0 (Math.floor)
  gameTimeSec: number;            // Monotonik; day = floor(gameTimeSec / 300) + 1
  economyAccumSec: number;        // Akumulator langkah ekonomi 0.1s (di dalam state, bukan global)
  rngState: number;               // Seeded PRNG Mulberry32 untuk simulasi deterministik
  weather: WeatherKind;
  weatherChangesAtSec: number;
  playerUnitId: string;
  units: SalesUnit[];
  loans: LoanRecord[];
  isSealed: boolean;
  sealedTier: 'NONE' | 'FLEET' | 'SHOP';
  reclaimFeeIdr: number;
  debtCollectorActive: boolean;
  activeModal: ModalKind | null;
  activeAlert: SatpolAlert | null;
  activeIncidentId: IncidentId | null;
  pendingIncidentId: IncidentId | null; // Maksimal 1 antrean notifikasi Smartphone
  lastDramaAtSec: number;               // Cooldown >= 90 detik aktif
  brewCooldownUntilSec: number;         // Cooldown 5 detik setelah mini-game racik
  activeEffects: TimedEffect[];
  stats: {
    totalCupsSold: number;
    restockCount: number;
    dramasHandled: number;
    loanDefaults: number;
    firstBootMs: number;
    lastPlayDayKey: string;
    day2Return: boolean;
  };
}

export type SimCommand =
  | { type: 'MOVE_TO_CELL'; col: number; row: number }
  | { type: 'MOVE_VECTOR'; dx: number; dz: number }
  | { type: 'RESTOCK_PLAYER'; emergencyConsignment?: boolean }
  | { type: 'RESTOCK_ALL_UNITS' }
  | { type: 'UPGRADE_EBIKE' }
  | { type: 'HIRE_RIDER'; zoneId: ZoneId }
  | { type: 'ASSIGN_RIDER_ZONE'; unitId: string; zoneId: ZoneId }
  | { type: 'RENT_SHOPHOUSE' }
  | { type: 'UPGRADE_ESPRESSO' }
  | { type: 'BUY_SNACK_DISPLAY' }
  | { type: 'TAKE_LOAN'; kind: LoanKind }
  | { type: 'PAY_RECLAIM_FEE' }
  | { type: 'OPEN_MODAL'; modal: ModalKind }
  | { type: 'CLOSE_MODAL' }
  | { type: 'START_BREW_MINIGAME'; viralContext?: boolean }
  | { type: 'COMPLETE_BREW_MINIGAME'; hit: boolean; viralContext?: boolean }
  | { type: 'RESOLVE_SATPOL'; action: 'RELOCATE_SAFE_ALLEY' | 'NEGOTIATE' }
  | { type: 'RESOLVE_INCIDENT'; incidentId: IncidentId; choiceIndex: number }
  | { type: 'RESUME_FROM_AFK' };

export type SimEvent =
  | { type: 'SALE_COMPLETED'; unitId: string; amountIdr: number; isManualBrew: boolean }
  | { type: 'PHASE_CHANGED'; phase: BusinessPhase }
  | { type: 'INCIDENT_TRIGGERED'; incidentId: IncidentId }
  | { type: 'SEAL_STATE_CHANGED'; isSealed: boolean; reclaimFeeIdr: number }
  | { type: 'AUDIO_CUE'; cue: 'COIN' | 'BELL' | 'BREW_OK' | 'ALERT' | 'NOTIFY' };

export interface SaveEnvelope {
  schemaVersion: number; // 1
  appVersion: string;
  savedAtMs: number;
  checksum: string;      // IEEE 802.3 CRC32 (8-char lowercase hex) atas UTF-8 JSON canonical payload
  payload: GameState;    // Transient path array dikosongkan sebelum serialisasi
}
```

#### B. Tabel Ekonomi, Cuaca, Pinjaman & Insiden (`src/data/config.ts`)

*   **Waktu & Offline:** `DAY_DURATION_SEC = 300` (Pagi `0–100s` puncak `OFFICE_LOBBY`, Siang `100–200s` puncak `PARK_CANTEEN`, Sore `200–300s` puncak `BUS_STOP`; pengali puncak `1.5x`, non-puncak `1.0x`), `MAX_OFFLINE_SEC = 14400` (4 jam), `OFFLINE_EFFICIENCY = 0.5`, `OFFLINE_AVG_WEATHER_MUL = 0.9`, ambang tampil `OfflineSummaryModal`: `elapsedSec >= 120 && totalCupsSold > 0`.
*   **Modal Awal & Unit Jualan (Integer IDR):**
    *   Kas awal: `Rp 15.000`, stok awal `STARLING_BIKE`: `30 gelas`.
    *   `STARLING_BIKE`: modal grosir `Rp 2.000/gelas`, jual `Rp 5.000/gelas`, `maxStockCups = 30`, `baseCupsPerMin = 4.0`, kecepatan gerak `4.0 m/s`, `dailyUpkeepIdr = 0`.
    *   `EBIKE_PLAYER` (upgrade `Rp 180.000`, membuka Fase 2): modal `Rp 3.000/gelas`, jual `Rp 8.000/gelas`, `maxStockCups = 50`, `baseCupsPerMin = 6.0`, kecepatan gerak `6.0 m/s`, `dailyUpkeepIdr = 0`.
    *   `EBIKE_RIDER` (maks 3 rider; biaya rekrut `Rp 120.000` / `Rp 180.000` / `Rp 250.000`): modal `Rp 3.000/gelas`, jual `Rp 8.000/gelas`, `maxStockCups = 40`, `baseCupsPerMin = 4.5`, kecepatan gerak `5.0 m/s`, `dailyUpkeepIdr = Rp 15.000`.
    *   `SHOP_COUNTER` (sewa ruko `Rp 650.000`, membuka Fase 3): modal `Rp 4.000/gelas`, `MANUAL_BREW` jual `Rp 14.000/gelas` (`8.0 cups/min`), `ESPRESSO` (upgrade `Rp 400.000`) jual `Rp 22.000/gelas` (`11.0 cups/min`), `hasSnackDisplay` (upgrade `Rp 220.000`) menambah `+Rp 4.000` per gelas terjual di ruko, `maxStockCups = 120`, `dailyUpkeepIdr = Rp 45.000`.
    *   `minRestockCostIdr`: harga 5 gelas pada unit pemain (`Rp 10.000` Starling / `Rp 15.000` E-Bike). Konsinyasi darurat: 10 gelas gratis hanya bila `cashIdr < minRestockCostIdr && playerUnit.stockCups === 0` (hasil jual per gelas konsinyasi dipotong 40% setoran agen).
*   **Cuaca (berganti tiap 120 detik in-game):** `SUNNY` (`60%`, `1.0x`), `RAIN` (`25%`, `0.6x` permintaan unit luar ruang; ruko `1.0x`), `HOT` (`15%`, `1.2x` permintaan unit luar ruang dan `-Rp 500` margin/gelas sebagai biaya es tambahan).
*   **Mini-Game Racik Manual:** durasi kursor bolak-balik `2.0 detik` (`0..1`, `1.0 unit/detik`), zona tepat `[0.38, 0.62]`, *cooldown* `5 detik`; tepat = jual instan 1 gelas + bonus `+40%` tips; meleset = jual 1 gelas harga normal.
*   **Pinjaman & Segel:**
    *   `KASBON_PINJOL` (Fase 1+): pokok `Rp 80.000`, total kembali `Rp 100.000`, cicilan `Rp 50.000/hari` (2 hari).
    *   `KREDIT_UMKM` (Fase 2+): pokok `Rp 350.000`, total kembali `Rp 402.500`, cicilan `Rp 80.500/hari` (5 hari).
    *   Maksimal 1 pinjaman aktif per jenis; masa tenggang gagal bayar = `2 hari` in-game berturut-turut; `debtCollectorActive` menurunkan permintaan `-25%` (jeda otomatis bila `cashIdr < minRestockCostIdr`); saat segel aktif (`isSealed = true`), `reclaimFeeIdr = min(totalOverdueIdr, 15 * playerBikeNetProfitPerCup)`.
*   **4 Insiden Drama (`cooldown >= 90 detik` aktif, mulai aktif setelah `restockCount >= 1`):**
    1.  `SATPOL_ZONE_ALERT` (Fase 1+, saat unit pemain/rider di zona jalanan): banner hitung mundur `15 detik`; opsi `RELOCATE_SAFE_ALLEY` (`Rp 0`, memindahkan unit jalanan ke `SAFE_ALLEY`), `NEGOTIATE` (`-Rp 15.000`), atau timeout (`-Rp 35.000` + pindah paksa ke `SAFE_ALLEY`).
    2.  `PUNGLI_EXTORTION` (Fase 1+, zona jalanan): pilihan 0 Bayar (`-Rp 10.000`), pilihan 1 Nego (peluang 50% via PRNG: `Rp 0` atau `-Rp 20.000`), pilihan 2 Pindah ke `SAFE_ALLEY` (`Rp 0`).
    3.  `VIRAL_CUSTOMER` (Fase 1+): pilihan 0 Terima Tantangan Racik (membuka `BREW_MINIGAME` dengan `viralContext: true`; tepat = `VIRAL_BOOST` `+50%` permintaan 60 detik + `+Rp 25.000` tips, meleset = `VIRAL_PENALTY` `-15%` permintaan 45 detik), pilihan 1 Tolak Sopan (`VIRAL_PENALTY` `-15%` permintaan 45 detik).
    4.  `COMPETITOR_PRICE_WAR` (Fase 2+): pilihan 0 Ikut Diskon (`PRICE_WAR_DISCOUNT` `-20%` harga 60 detik), pilihan 1 Jaga Kualitas (`PRICE_WAR_HOLD` `-20%` permintaan 60 detik), pilihan 2 Promo Balik (`-Rp 20.000` kas + `PRICE_WAR_PROMO` `+25%` permintaan 60 detik).

#### C. Geometri Peta 2D & Kamera (`src/data/districtMap.json`, `src/render/sceneManager.ts`)

*   Grid `24 kolom × 16 baris`, `cellSizeMeters = 1.5` (`36m × 24m`), spawn pemain `(col: 5, row: 8)`.
*   Batas zona `(col, row, w, h)`: `OFFICE_LOBBY (2, 2, 5, 4)`, `PARK_CANTEEN (9, 2, 5, 4)`, `SHOPHOUSE_INTERIOR (16, 1, 6, 5)` dengan pintu masuk `(18, 6)`, `WHOLESALE_SUPPLIER (2, 11, 4, 3)`, `BUS_STOP (9, 11, 5, 3)`, `COMPETITOR_CAFE (16, 11, 5, 3)`, `SAFE_ALLEY (21, 12, 2, 3)`.
*   Ketukan pada sel terhalang memetakan tujuan ke sel dapat-dilalui terdekat dalam jarak Manhattan `<= 2` (jika tidak ada, abaikan).
*   Kamera ortografik sudut tetap (`yaw = 45°`, `pitch = 35.264°`): frustum dalam meter dunia `halfSpan = (aspect < 1 ? 10 : 12)` (`baseVisibleWorldSpanM = 20m` Portrait / `24m` Landscape) dengan `left = -halfSpan * aspect`, `right = halfSpan * aspect`, `top = halfSpan`, `bottom = -halfSpan` saat `aspect >= 1`, dan dibalik proporsional (`left = -halfSpan`, `right = halfSpan`, `top = halfSpan / aspect`, `bottom = -halfSpan / aspect`) saat `aspect < 1` agar lebar pandang horizontal di HP Portrait tetap terjaga `>= 20 meter`.

---

### Target Files to Create/Modify (34 Items)

#### Tahap 0 — Konfigurasi Proyek, Guardrail Lint & Bootstrap Buildable

1.  **`package.json`** (Create)
    *   **Type / Scope:** Build & Dependency Manifest (`"type": "module"`).
    *   **Proposed Changes:** Dependensi runtime: `three`, `react`, `react-dom`, `zustand`, `fflate`, `howler`. DevDependencies: `typescript`, `vite`, `@vitejs/plugin-react`, `tailwindcss`, `@tailwindcss/vite`, `vitest`, `jsdom`, `eslint`, `@eslint/js`, `typescript-eslint`, `globals`, `@types/three`, `@types/react`, `@types/react-dom`, `@types/howler`. Skrip konkret: `dev` (`vite`), `build` (`tsc --noEmit && vite build`), `lint` (`eslint .`), `test` (`vitest run`).
2.  **`tsconfig.json`** (Create)
    *   **Type / Scope:** TypeScript Compiler Config.
    *   **Proposed Changes:** Mengaktifkan `strict: true`, `noUncheckedIndexedAccess: true`, `jsx: "react-jsx"`, `moduleResolution: "bundler"`, `resolveJsonModule: true`, `noEmit: true`, `types: ["vite/client"]`, serta `paths` untuk `@contracts/*`, `@data/*`, `@sim/*`, `@runtime/*`, `@render/*`, `@ui/*`.
3.  **`vite.config.ts`** (Create)
    *   **Type / Scope:** Vite & Vitest Config.
    *   **Proposed Changes:** Memasang `@vitejs/plugin-react` dan `@tailwindcss/vite`, mencerminkan seluruh `resolve.alias` (`@contracts`, `@data`, `@sim`, `@runtime`, `@render`, `@ui`), membangun 1 bundel standar tanpa pemecahan chunk manual yang rawan 404, serta blok `test` Vitest (Node default untuk `tests/sim/`, `jsdom` via komentar `// @vitest-environment jsdom` untuk `tests/runtime/`).
4.  **`eslint.config.js`** (Create)
    *   **Type / Scope:** ESLint v9 Flat Config.
    *   **Proposed Changes:** Mengonfigurasi `@eslint/js` dan `typescript-eslint`, serta blok khusus `src/sim/**` yang menetapkan `no-restricted-imports` (melarang `three`, `react`, `howler`, `zustand`, `fflate`, `@render/*`, `@ui/*`, `@runtime/*`) dan `no-restricted-globals` (melarang `window`, `document`, `localStorage`, `globalThis`).
5.  **`index.html`** (Create)
    *   **Type / Scope:** Web Entry HTML.
    *   **Proposed Changes:** Meta viewport (`width=device-width, initial-scale=1.0, viewport-fit=cover`), wadah statis `<canvas id="game-canvas">`, kontainer overlay React `<div id="ui-root">`, dan layar pemulihan crash HTML murni `<div id="fatal-overlay" hidden>`. Skrip Cloudflare Web Analytics diinjeksi hanya saat `VITE_CF_ANALYTICS_TOKEN` terisi pada build produksi.
6.  **`public/_headers`** (Create)
    *   **Type / Scope:** Cloudflare Pages HTTP Headers.
    *   **Proposed Changes:** Menetapkan `Cache-Control: no-cache` pada `/` **dan** `/index.html`, `Cache-Control: public, max-age=31536000, immutable` pada `/assets/*`, serta `Cache-Control: public, max-age=86400` pada `/audio/*`.
7.  **`.env.example`** (Create)
    *   **Type / Scope:** External Link & Analytics Environment Template.
    *   **Proposed Changes:** Mendefinisikan variabel `VITE_SAWERIA_URL`, `VITE_TRAKTEER_URL`, `VITE_PLAYTEST_FORM_URL`, dan `VITE_CF_ANALYTICS_TOKEN` dengan nilai placeholder aman untuk pengembangan lokal.
8.  **`src/contracts/types.ts`** (Create)
    *   **Type / Scope:** Shared TypeScript Contracts.
    *   **Proposed Changes:** Mendefinisikan seluruh tipe, discriminated union `SimCommand` & `SimEvent`, `SalesUnit`, `LoanRecord`, `SatpolAlert`, `TimedEffect`, `GameState`, `SaveEnvelope`, `OfflineSummary`, dan `DistrictMapData` sesuai Bagian A di atas.
9.  **`src/main.tsx`** (Create — stub minimal di Tahap 0, dirangkai penuh di Tahap 4)
    *   **Type / Scope:** Application Entry Point.
    *   **Proposed Changes:** Di Tahap 0 cukup memverifikasi `#game-canvas` dan `#ui-root` agar `npm run build` lulus sejak Tahap 0; pada Tahap 4 menginisialisasi `saveManager` → `gameController` → `sceneManager` → `inputController` → `audioManager` → mount React `<App />`.
*   *Exit Gate Tahap 0:* `npm run build && npm run lint` lulus dengan 0 error.

#### Tahap 1 — Data Konfigurasi, Simulasi Headless & Unit Test Simulasi

10. **`src/data/config.ts`** (Create)
    *   **Type / Scope:** Concrete Economy, Loan & Incident Data.
    *   **Proposed Changes:** Mengimplementasikan seluruh konstanta Bagian B (`BALANCE_CONFIG`, `UNIT_SPECS`, `LOAN_CATALOG`, `WEATHER_WEIGHTS`, `INCIDENTS_CONFIG`).
11. **`src/data/districtMap.json`** (Create)
    *   **Type / Scope:** 2D Spatial Map & Single Source of Truth for Footprints.
    *   **Proposed Changes:** Menyimpan grid `24×16` (`cellSizeMeters = 1.5`), sel halangan, batas 6 zona + `SAFE_ALLEY`, pintu masuk ruko `(18, 6)`, dan daftar `structures` berisi `{ assetId, col, row, footprintMeters: [w, h, d], colorHex }` yang dipakai langsung oleh pabrik mesh 3D.
12. **`src/sim/navGrid.ts`** (Create)
    *   **Type / Scope:** Pure TypeScript 2D Navigation.
    *   **Proposed Changes:** Membangun grid okupansi `Uint8Array` dari `districtMap.json`, pathfinder BFS/A* 2D untuk Tap-to-Move pemain dan rute rider Fase 2 (dengan snap sel terhalang dalam radius Manhattan `<= 2`), serta pemeriksaan tabrakan geser ringan untuk vektor WASD PC.
13. **`src/sim/simulation.ts`** (Create)
    *   **Type / Scope:** Pure TypeScript Headless Simulation Core.
    *   **Proposed Changes:** Menyediakan `createInitialState(seed, nowMs)`, `computeEffectiveRate(unit, state)`, `stepSimulation(state, fixedDtSec, commands, hazardsPaused)` dengan Mulberry32 PRNG, `economyAccumSec` di dalam `GameState`, penjualan otomatis `SalesUnit`, mini-game racik instan (`+40%` tips), restok & konsinyasi darurat, `DramaDirector` (maks 1 aktif + 1 antre, cooldown 90 detik, freeze saat `hazardsPaused`), serta mesin pinjaman + segel sementara (`isSealed`, `reclaimFeeIdr`, `cashIdr >= 0`).
14. **`src/sim/offlineResolver.ts`** (Create)
    *   **Type / Scope:** Pure TypeScript Offline Catch-Up Engine.
    *   **Proposed Changes:** Menyediakan `simulateOffline(state, rawElapsedSec)` dengan aturan tunggal berbasis sisa `stockCups`: membatasi waktu `clamp(rawElapsedSec, 0, 14400)` (selisih negatif menjadi `0`), menghitung penjualan efisiensi `50%` × `0.9` faktor cuaca rata-rata tanpa restok otomatis, nol drama baru, nol denda utang, dan mengembalikan `OfflineSummary`.
15. **`tests/sim/simulation.test.ts`** (Create)
    *   **Type / Scope:** Headless Bot & Invariant Test Suite.
    *   **Proposed Changes:** Menguji kebijakan bot deterministik (mengambil spot puncak jam ramai, restok saat `< 5`, membeli E-Bike/2 Rider/Ruko/Espresso/Snack saat kas cukup) yang membuktikan Fase 2 tercapai pada Hari 1,5–3,5 dan Fase 3 selesai pada Hari 4–9 (20–45 menit in-game); menguji integer IDR tanpa `NaN`, anti-*soft-lock* saat `isSealed = true` + kas `0` + stok `0` (baik Fase 2 maupun Fase 3), invarian `DramaDirector`, dan keterjangkauan jalur `navGrid` antar semua 7 zona (`OFFICE_LOBBY` hingga `SAFE_ALLEY`).
16. **`tests/sim/offline.test.ts`** (Create)
    *   **Type / Scope:** Headless Offline & AFK Invariant Test Suite.
    *   **Proposed Changes:** Menguji `simulateOffline` pada jeda 0 menit, 15 menit, 4 jam, 24 jam (dibatasi maksimum 4 jam), dan selisih waktu sistem negatif (`-3600s` → `0`); membuktikan penjualan tidak pernah melampaui sisa `stockCups` (tidak ada lompat fase dari 1 rapat), nol drama/denda baru, dan timer `SatpolAlert` membeku utuh saat `hazardsPaused = true`.
*   *Exit Gate Tahap 1:* `npm run build && npm run lint && npm test` lulus (seluruh invarian simulasi & bot 45 menit hijau).

#### Tahap 2 — Runtime, Persistensi `fflate`, Audio & Uji Persistensi

17. **`src/runtime/saveManager.ts`** (Create)
    *   **Type / Scope:** Persistence, IEEE CRC32 & `fflate` Codec Controller.
    *   **Proposed Changes:** Mengelola penyimpanan lokal `starling_save_v1` + salinan cadangan 2 baris (`starling_save_v1_backup`) sebelum setiap penulisan, validator TypeScript murni (~25 baris, menolak `NaN`/`Infinity`, mengunci auto-save bila `schemaVersion > 1`), `try/catch` fallback memori untuk mode privat Safari/WebView, listener event `storage` (3 baris) untuk banner multi-tab, fungsi `flushNow()` sinkron, serta `encodeSaveCode`/`decodeSaveCode` (`ST1:<crc32hex>:<base64url>`) memakai `fflate.deflateSync`/`inflateSync` + helper IEEE 802.3 CRC32 (`0xEDB88320`) atas UTF-8 JSON `SaveEnvelope` dengan sanitasi spasi/zero-width dan batas panjang `<= 16.384` karakter sebelum dekompresi.
18. **`src/runtime/audioManager.ts`** (Create)
    *   **Type / Scope:** Audio Controller (`Howler.js`).
    *   **Proposed Changes:** Memuat sprite audio `src: ['/audio/sfx.webm', '/audio/sfx.mp3']` (urutan kompatibel Safari iOS) dengan peta offset `COIN`, `BELL`, `BREW_OK`, `ALERT`, `NOTIFY`, *unlock* pada interaksi sentuh pertama, bisu otomatis saat tab tersembunyi, metode `setMuted(boolean)` yang dipanggil oleh `gameController`, serta fallback hening (*no-op*) jika file audio gagal dimuat.
19. **`public/audio/sfx.webm`** (Create)
    *   **Type / Scope:** Compressed Audio Sprite (Opus-in-WebM).
    *   **Proposed Changes:** Sprite efek suara ringkas (< 100 KB) untuk browser modern Chrome/Firefox/Edge.
20. **`public/audio/sfx.mp3`** (Create)
    *   **Type / Scope:** Compressed Audio Sprite Fallback (MP3).
    *   **Proposed Changes:** Sprite efek suara fallback (< 150 KB) untuk kompatibilitas Safari iOS 16+.
21. **`src/runtime/gameController.ts`** (Create)
    *   **Type / Scope:** Runtime Orchestrator, AFK Lifecycle & Playtest Helper.
    *   **Proposed Changes:** Menjalankan loop `requestAnimationFrame` dengan pembatasan `rawDt <= 0.25s` *sebelum* dikalikan `?debug=1` `timeScale` (`1x / 5x / 20x`, `MAX_SUBSTEPS_PER_FRAME = 20`) dan akumulator `FIXED_DT = 0.05s`; menghitung `hazardsPaused = !document.hasFocus() || idleSec >= 60`; menangani `visibilitychange` (`hidden`) & `pagehide` untuk `flushNow()` dan `simulateOffline` saat kembali; mendorong snapshot terbatasi frekuensi (`100–250 ms` atau event diskret) ke `hudStore`; memasang listener global `window.addEventListener('error', ...)` & `unhandledrejection`; merakit tautan Form Playtest *pre-filled* 4 field (`phase`, `daysPlayed`, `day2Return`, `appVersion`) dan payload JSON `buildDebugSnapshot()`; serta mengeksekusi perintah `setMuted` dan hook `?debug=1`.
22. **`tests/fixtures/save_v1.json`** (Create)
    *   **Type / Scope:** Save Schema v1 Regression Fixture.
    *   **Proposed Changes:** Contoh `SaveEnvelope` valid `schemaVersion: 1` (Fase 2 dengan rider dan pinjaman aktif) untuk menjaga kompatibilitas mundur saat patch selama uji coba 20–50 pemain.
23. **`tests/runtime/saveManager.test.ts`** (Create)
    *   **Type / Scope:** Persistence & Codec Unit Test Suite (`// @vitest-environment jsdom`).
    *   **Proposed Changes:** Menguji round-trip `fflate` + IEEE CRC32 `ST1:`, sanitasi spasi/newline/zero-width, penolakan kode korup/checksum salah/panjang `> 16.384` tanpa merusak state aktif, pemuatan `tests/fixtures/save_v1.json`, kunci anti-timpa pada `schemaVersion: 2`, pemulihan dari `starling_save_v1_backup`, fallback memori saat `QuotaExceededError`/`SecurityError`, dan deteksi event `storage` multi-tab.
*   *Exit Gate Tahap 2:* `npm run build && npm run lint && npm test` lulus (seluruh tes simulasi + persistensi hijau).

#### Tahap 3 — Renderer 3D Isometrik & Input Lintas Perangkat (`src/render/`)

24. **`src/render/entityMeshFactory.ts`** (Create)
    *   **Type / Scope:** Swappable Procedural 3D Visual Factory.
    *   **Proposed Changes:** Mengekspor `createEntityMesh(assetId, footprintMeters, colorHex)` untuk membangun mesh low-poly bersih (`MeshLambertMaterial` + *blob shadow* transparan + grup `hide_on_interior` pada ruko) membaca dimensi langsung dari `districtMap.json`. Menjadi satu-satunya titik batas yang nanti diganti pemuat `.glb` pada V1.2.
25. **`src/render/sceneManager.ts`** (Create)
    *   **Type / Scope:** Three.js Scene, Camera & WebGL Lifecycle.
    *   **Proposed Changes:** Memasang `WebGLRenderer` pada `#game-canvas` (statis `DPR = Math.min(window.devicePixelRatio, 1.5)`, tanpa *post-processing*), 1 `HemisphereLight` + 1 `DirectionalLight`, kamera ortografik sudut tetap berbasis meter dunia dinormalisasi `aspect = width / height`, proyeksi per frame untuk pemain, rider, pembeli, efek hujan, indikator zona ramai, banner alert merah Satpol-X, dan cutaway diskret saat `playerZone === 'SHOPHOUSE_INTERIOR'`. Menjadi pemilik tunggal listener `webglcontextlost` (`e.preventDefault()`, flush save, jeda loop, eskalasi ke `#fatal-overlay` bila tidak pulih dalam 5 detik) dan `webglcontextrestored` (bangun ulang scene + `.dispose()` sumber daya lama).
26. **`src/render/inputController.ts`** (Create)
    *   **Type / Scope:** Unified Pointer & Keyboard Input Controller.
    *   **Proposed Changes:** Menggunakan Pointer Events API dengan penjagaan `event.target === canvas` untuk raycast tanah Tap-to-Move (mobile & PC klik) dan pembacaan WASD/panah PC (otomatis membatalkan jalur Tap-to-Move aktif), mengirim `SimCommand` langsung ke `gameController`.
*   *Exit Gate Tahap 3:* `npm run build && npm run lint && npm test` lulus; kanvas 3D isometrik tampil pada Portrait (`360×640`) dan Landscape (`1920×1080`) di `npm run dev`.

#### Tahap 4 — Lapisan UI React + Zustand + Tailwind & Integrasi Penuh (`src/ui/`, `src/main.tsx`)

27. **`src/ui/store/hudStore.ts`** (Create)
    *   **Type / Scope:** Zustand Readonly Snapshot Bridge.
    *   **Proposed Changes:** Menyimpan proyeksi `GameState` terakhir (diperbarui maksimal setiap `100–250 ms` oleh `gameController`), status toast singkat, status banner multi-tab / mode privat / WebView, dan preferensi tampilan bisu (perubahan selalu dikirim lewat `gameController`, tidak pernah dibaca balik oleh `sim`/`render`).
28. **`src/ui/styles/index.css`** (Create)
    *   **Type / Scope:** Tailwind v4 Stylesheet & Mobile Viewport Rules.
    *   **Proposed Changes:** `@import "tailwindcss"`, aturan `height: 100dvh`, `env(safe-area-inset-*)`, `touch-action: none; overscroll-behavior: none; user-select: none` pada `#game-canvas`, serta `pointer-events: none` pada `#ui-root` (`pointer-events: auto` pada tombol/panel dengan target sentuh `>= 44×44px`).
29. **`src/ui/App.tsx`** (Create)
    *   **Type / Scope:** Root React Shell & ErrorBoundary.
    *   **Proposed Changes:** Membungkus seluruh overlay dengan React `ErrorBoundary` (opsi *Muat Ulang*, *Pulihkan Backup*, *Salin Laporan Debug*), merender banner non-destruktif (multi-tab aktif, mode privat, deteksi in-app WebView *"Buka di Chrome/Safari"*), petunjuk onboarding 60 detik pertama yang diturunkan dari counter state, serta mengoordinasikan seluruh komponen UI.
30. **`src/ui/components/TopHud.tsx`** (Create)
    *   **Type / Scope:** React HUD Component.
    *   **Proposed Changes:** Menampilkan kas `integer IDR`, hari & penanda jam ramai, counter `stockCups`, ikon cuaca + efeknya, tombol bisu 1 ketuk (memanggil `gameController.setMuted`), tombol Save/Transfer, dan tombol **`? / Feedback`** permanen sejak detik 0.
31. **`src/ui/components/BrewMiniGameOverlay.tsx`** (Create)
    *   **Type / Scope:** React Active Mini-Game Component.
    *   **Proposed Changes:** Menjalankan animasi kursor bolak-balik 2 detik secara lokal memakai `requestAnimationFrame` (independen dari throttle HUD `4–10 Hz`) dengan target zona `[0.38, 0.62]` dan label `+40% Tips & Instan`.
32. **`src/ui/components/SmartphoneDrawer.tsx`** (Create)
    *   **Type / Scope:** Unified Management Shell Component.
    *   **Proposed Changes:** Strip tab horizontal yang aman pada layar Portrait `360px` (target sentuh `>= 44×44px`): **Stok** (tombol *Restok Semua* Fase 2–3 + notifikasi drama antre), **Armada** (upgrade E-Bike, rekrut & tugaskan 2–3 rider), **Pinjaman** (`Kasbon/Pinjol`, `Kredit UMKM`, pelacak & tombol bayar `reclaimFeeIdr`), **Ruko** (sewa ruko, upgrade Espresso, etalase camilan), dan **Dukungan** (tautan Saweria/Trakteer yang memanggil `flushNow()` sinkron sebelum buka tab baru + tombol *Kirim Laporan Playtest*).
33. **`src/ui/components/Modals.tsx`** (Create)
    *   **Type / Scope:** Alerts, Drama, Offline & Save Modals Component.
    *   **Proposed Changes:** Merender banner non-pemblokir `SatpolAlert` (15 detik + 1 ketuk pindah gang / negosiasi), modal pilihan drama (`PUNGLI_EXTORTION`, `VIRAL_CUSTOMER`, `COMPETITOR_PRICE_WAR` lengkap dengan tag efek mekanik), overlay `AFK_RESUME` (*"Ketuk untuk Lanjut"*), modal `OfflineSummaryModal` (*"Laporan Cuan"*), dan modal `SaveTransferModal` (1 ketuk salin/tempel kode `ST1:` + fallback `<textarea>` manual bila clipboard gagal + tombol Reset Game berkonfirmasi).
34. **`src/ui/components/DebugPanel.tsx`** (Create)
    *   **Type / Scope:** QA Panel (`?debug=1`).
    *   **Proposed Changes:** Aktif hanya saat query `?debug=1` ada; menyediakan `timeScale` (`1x / 5x / 20x`), lompat Fase 1/2/3, atur kas/stok, pemicu cuaca/Satpol-X/gagal bayar, overlay grid 2D, serta pembacaan langsung FPS dan `renderer.info.render.calls`.
*   *Exit Gate Tahap 4:* `src/main.tsx` dirangkai penuh; `npm run build && npm run lint && npm test` lulus; ukuran `dist/` diverifikasi manual/skrip `<= 5 MB` boot dan `< 15 MB` total.

### Verification Plan

*   **Compilation & Production Build:** `npm run build` (`tsc --noEmit && vite build` lulus dengan 0 error dan menghasilkan bundel statis siap deploy ke Cloudflare Pages).
*   **Static Analysis & Boundary Linting:** `npm run lint` (`eslint .` lulus dengan 0 error, termasuk aturan `no-restricted-imports` dan `no-restricted-globals` pada `src/sim/**`).
*   **Automated Invariant Tests:** `npm test` (`vitest run` lulus 100% pada `tests/sim/simulation.test.ts`, `tests/sim/offline.test.ts`, dan `tests/runtime/saveManager.test.ts`), memverifikasi:
    *   Simulasi bot 20–45 menit waktu in-game (Fase 2 pada Hari 1,5–3,5; Fase 3 pada Hari 4–9) dengan PRNG berbenih deterministik.
    *   Invarian bilangan bulat IDR (`Number.isSafeInteger`, `cashIdr >= 0`, nol `NaN`/`Infinity`).
    *   Invarian *offline* (0 mnt, 15 mnt, 4 jam, 24 jam dibatasi 4 jam, selisih waktu sistem negatif → 0, terbatas pada sisa `stockCups`, nol drama/denda baru).
    *   Invarian anti-*soft-lock* saat `isSealed = true` + kas `0` + stok `0` di Fase 2 maupun Fase 3, serta pemulihan utuh seluruh upgrade saat `reclaimFeeIdr` lunas.
    *   Invarian `DramaDirector` (maks 1 aktif + 1 antre, cooldown 90 detik, freeze saat `hazardsPaused`).
    *   Keterjangkauan jalur `navGrid` antar seluruh 7 zona peta.
    *   Round-trip `fflate` + IEEE CRC32 `ST1:`, penolakan input korup/`> 16.384` karakter, fixture `save_v1.json`, kunci versi masa depan, backup slot, dan event `storage` multi-tab.
*   **Size Budget Check:** Ukuran total berkas terkompresi gzip pada `dist/` `<= 5 MB` (target `<= 4 MB`) untuk boot awal dan total seluruh aset V1 `< 15 MB`.
*   **Manual Cross-Device & Preview Verification (Cloudflare Pages Preview URL):**
    *   **Pengujian alur produksi biasa (tanpa `?debug=1`):** Uji `CUJ 1–CUJ 6` pada Chrome/Edge desktop serta perangkat nyata **Safari iOS 16+** dan **Chrome Android kelas menengah** dalam mode Portrait dan Landscape — mencakup pindah tab/kunci layar AFK, monitor kedua `hazardsPaused`, transfer kode `ST1:` via salin-tempel chat PC ↔ HP, klik Saweria/Trakteer menyimpan progres sebelum membuka tab baru, serta akses tombol `? / Feedback` sejak detik 0.
    *   **Pengujian telemetri & batas performa (memakai `?debug=1`):** Verifikasi rata-rata FPS `>= 30`, `drawCalls <= 60`, simulasi `webglcontextlost` memulihkan kanvas tanpa kehilangan progres atau error konsol, serta kecepatan `20x` menuntaskan siklus 3 fase dalam ~3 menit.
    *   **Validasi Beta 20–50 Pemain:** Konfirmasi target `G6` menggunakan Cloudflare Web Analytics + laporan Form Playtest (*pre-filled*) dan tindak lanjut Hari ke-2 (`>= 70%` responden menyelesaikan penjualan pertama tanpa panduan; `>= 25%` kembali bermain pada Hari ke-2).

--------------------------------------------------------------------------------

*Revised after 5-stage design review*
