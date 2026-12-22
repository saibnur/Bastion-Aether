# Aether Bastion — Art Bible (Tahap A)

Dokumen ini menjadi panduan visual tunggal bagi seluruh aset 2D/isometrik **Aether Bastion** saat bermigrasi bertahap dari renderer prosedural (`src/game/buildingArt.ts`) menuju sprite `.webp` beresolusi tinggi. Seluruh desain wajib 100% orisinal (*clean-room IP*).

## 1. Proyeksi & Kamera (Locked True Dimetric 2:1)

- **Rasio Ubin**: `tileW = 128 px`, `tileH = 64 px` (sudut elevasi ≈ `26.565°`).
- **Rumus Kanonis**:
  - `screenX = (gridX - gridY) * 64`
  - `screenY = (gridX + gridY) * 32`
- Seluruh bangunan harus digambar dengan kamera terkunci menghadap tenggara (sisi depan kanan-bawah = SE, sisi kiri-bawah = SW). Jangan campur perspektif 3/4 atau *top-down*.

## 2. Arah Cahaya, Garis Tepi & Bayangan

- **Sumber Cahaya Global**: Cahaya hangat matahari dari **kiri-atas 45°** (`#FFF4D2`).
  - **Bidang Atas (Top)**: Paling terang.
  - **Sisi Kiri-Bawah (SW)**: Menerima pantulan cahaya hangat.
  - **Sisi Kanan-Bawah (SE)**: Lebih sejuk/teduh untuk pemisahan volume tegas.
- **Larangan Hitam Murni**: Dilarang memakai `#000000` untuk outline maupun bayangan.
- **Outline Tinta**: `#2B1B17` (cokelat espresso gelap hangat), ketebalan `2.0 px – 2.8 px` dengan *round join & cap*.
- **Bayangan Tanah (Cast Shadow)**: `rgba(20, 48, 36, 0.38)` jatuh ke kanan-bawah (`dx ≈ +10..+18 px`, `dy ≈ +6..+11 px`). Untuk sprite `.webp` produksi, pisahkan bayangan ke file `shadowPath` jika memungkinkan agar blending di atas rumput tetap mulus.

## 3. Palet Warna Resmi (HEX)

| Kelompok | Peran | Kode HEX |
| --- | --- | --- |
| Padang & Vegetasi | Rumput terang / utama / teduh | `#82BD3F`, `#6FA832`, `#5D9229` |
| Pohon Pinus | Daun highlight / sedang / gelap | `#81C784`, `#43A047`, `#2E7D32` |
| Batu & Fondasi | Pelat marmer / abu terang / teduh | `#DED3B6`, `#CBD5E1`, `#94A3B8` |
| Tembok & Kayu | Batu netral / kayu hangat / batang | `#D6D3D1`, `#C27834`, `#784824` |
| Gold & Kuningan | Kilau / emas utama / teduh | `#FDE047`, `#F5C542`, `#B87C18` |
| Aether (Biru Magis) | Kilau es / kristal / dalam | `#E0F2FE`, `#38BDF8`, `#0369A1` |
| Astral Shards | Inti cahaya / neon / ungu | `#FDF4FF`, `#E879F9`, `#9333EA` |
| Aksen Faksi | Bendera biru / merah / oranye / hijau | `#2563EB`, `#EF4444`, `#EA580C`, `#16A34A` |
| Garis & Bayangan | Outline / bayangan tanah | `#2B1B17`, `rgba(20, 48, 36, 0.38)` |

## 4. Ukuran Kanvas, Footprint & Anchor

Semua sprite bangunan disiapkan dengan **ruang vertikal atas (headroom)** untuk menara, bendera, kristal melayang, dan efek pendaran agar tidak terpotong (*clipping*).

| Tipe Footprint | Bangunan | Ukuran Kanvas (`canvasPx`) | Anchor (`x, y`) | `paddingMode` |
| --- | --- | --- | --- | --- |
| `3×3` | `citadel` | `460 × 420` | `0.50, 0.514` (`cx=230, cy=216`) | `bottom-anchor` |
| `2×2` | `gold_mine`, `aether_well`, `gold_vault`, `aether_vault`, `watchtower`, `cannon_bastion`, `hero_pedestal`, `barrack`, `astral_altar` | `320 × 280` | `0.50, 0.543` (`cx=160, cy=152`) | `bottom-anchor` |
| `1×1` | `wall`, `lantern_statue`, `pine_tree` | `180 × 200` | `0.50, 0.560` (`cx=90, cy=112`) | `bottom-anchor` |
| Potret Hero | `valkor`, `lyraia`, `kaelen`, `tharnok` | `256 × 256` | `0.50, 0.500` | `center` |

> Nilai anchor bangunan diturunkan langsung dari posisi `cx, cy` di `src/game/buildingArt.ts` sehingga sprite `.webp` dan fallback prosedural sejajar presisi di atas grid isometrik.

## 5. Standar Ekspor & Pipeline Chroma Key

- **Format Final**: `.webp` berkanal alpha transparan, kualitas `88–92`, sisi terpanjang `≤ 2048 px`.
- **Latar Mentah (Staging)**: Gunakan `#FF00FF` (magenta) untuk objek bernuansa hijau/biru/emas, atau `#00FF00` (hijau) untuk objek bernuansa ungu/magenta (seperti `astral_altar`).
- **Pemrosesan**: Jalankan `scripts/assets/remove_bg.mjs` untuk auto-deteksi key, *alpha de-fringe* tepi outline `#2B1B17`, auto-trim, dan padding mode yang sesuai.
- **Konvensi Folder & Ekspansi**:
  - `public/assets/sprites/buildings/<type>.webp` & `<type>_shadow.webp`
  - `public/assets/sprites/heroes/<id>_portrait.webp` (`lazy: true` agar siap 100+ hero)
  - Kategori masa depan yang didukung skema manifest: `pet`, `gear`, `icon`.
- **Aktivasi Bertahap**: Biarkan `ready: false` pada `src/data/asset-manifest.json` sampai file `.webp` benar-benar tersedia di `public/assets/` untuk menjaga konsol browser bebas error `404`.
