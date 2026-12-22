# Pipeline Aset — Aether Bastion

Folder ini berisi skrip pemrosesan aset berbasis `sharp` untuk mengonversi gambar mentah (latar chroma key `#FF00FF` / `#00FF00` atau sheet ikon grid) menjadi sprite `.webp` transparan yang siap dipasang ke `src/data/asset-manifest.json`.

## 1. Hapus Latar & Ekspor `.webp` (`remove_bg.mjs`)

- **Bangunan isometrik (`--mode=bottom-anchor`)** — menempelkan dasar bangunan ke posisi anchor footprint:
  ```bash
  node scripts/assets/remove_bg.mjs \
    --in raw/gold_mine.png \
    --out public/assets/sprites/buildings/gold_mine.webp \
    --mode bottom-anchor \
    --width 320 --height 280 \
    --anchor-y 0.88 \
    --tolerance 70 --feather 32
  ```

- **Potret hero / ikon (`--mode=center`)** — memusatkan objek secara simetris:
  ```bash
  node scripts/assets/remove_bg.mjs \
    --in raw/valkor.png \
    --out public/assets/sprites/heroes/valkor_portrait.webp \
    --mode center \
    --width 256 --height 256 \
    --key auto
  ```

Skrip ini otomatis mendeteksi warna key dari piksel sudut (`#FF00FF` / `#00FF00`), membersihkan halo tepi outline `#2B1B17`, memangkas margin kosong, membatasi sisi maksimum `<= 2048 px`, dan memberi peringatan jika ada *edge clipping*.

## 2. Potong Sheet Ikon Grid (`split_grid.mjs`)

Untuk sheet seragam `3×3` atau `4×4`:
```bash
node scripts/assets/split_grid.mjs \
  --in raw/hud_icons_sheet.png \
  --out public/assets/icons \
  --rows 3 --cols 3 \
  --inset 2 --trim --max-size 256 \
  --names gold,aether,shard,valor,shield,builder,quest,shop,guild
```

## 3. Aktivasi Bertahap di Game

1. Simpan hasil `.webp` ke path yang sesuai di `public/assets/sprites/...`.
2. Ubah `"ready": false` menjadi `"ready": true` hanya untuk entri tersebut di `src/data/asset-manifest.json`.
3. `src/game/assetLoader.ts` akan otomatis memuat `.webp` tersebut; entri lain tetap memakai renderer prosedural `src/game/buildingArt.ts` tanpa error `404`.
