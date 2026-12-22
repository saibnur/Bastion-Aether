# Aether Bastion — Global Engineering & Art Rules

## 1. Tujuan & Clean-Room IP Policy
- Bangun game web strategi isometrik base-building & hero defense bergaya high-saturation fantasy dengan kedalaman mekanika setara game strategi mobile kelas atas, namun 100% orisinal.
- DILARANG menggunakan nama, karakter, logo, teks, audio, atau aset milik pihak ketiga.
- Istilah resmi game ini:
  - Gold (mata uang konstruksi utama)
  - Aether (energi magis/upgrade hero)
  - Astral Shards (mata uang premium/summon)
  - Valor (skor kekuatan akun total)
  - Citadel (bangunan inti markas)
  - Astral Altar (menu summon/manajemen hero)

## 2. Arsitektur Wajib (Pisahkan Engine dari UI)
- World Layer (peta 40x40, bangunan, tembok, hero, pasukan, proyektil, partikel, floating bubble): WAJIB render WebGL via PixiJS di dalam `<canvas>`. DILARANG merender puluhan bangunan memakai `<div>` DOM.
- UI/HUD Layer (bar sumber daya, tombol menu bawah, popup upgrade, Altar, Shop, Guild): React + Tailwind CSS di atas canvas dengan `pointer-events-none` pada wrapper luar dan `pointer-events-auto` hanya pada elemen interaktif.
- State Bridge: Game engine berjalan di modul TypeScript murni (`src/game/`), berkomunikasi ke React melalui Zustand/event bus tipis (bukan `useState` 60 FPS).
- Data-Driven: Semua definisi bangunan, tembok, hero, wave/stage, dan biaya WAJIB berasal dari file JSON tervalidasi di `src/data/`, bukan hardcode di komponen UI.
- Timer Offline: Semua build/upgrade/shield/cooldown WAJIB memakai epoch timestamp `endsAtMs` (bukan decrement counter per frame).

## 3. Standar Proyeksi & Visual (Locked Camera)
- Proyeksi: True Dimetric 2:1 (elevasi ~26.565°), `tileW = 128`, `tileH = 64`.
- Rumus kanonis:
  - `screenX = (gridX - gridY) * (tileW / 2)`
  - `screenY = (gridX + gridY) * (tileH / 2)`
  - `gridX = (screenX / (tileW / 2) + screenY / (tileH / 2)) / 2`
  - `gridY = (screenY / (tileH / 2) - screenX / (tileW / 2)) / 2`
- Arah cahaya global: kiri-atas 45° (hangat). Bayangan jatuh ke kanan-bawah.
- Outline & bayangan: DILARANG menggunakan hitam pekat `#000000`. Gunakan cokelat tua `#2B1B17` untuk outline dan `rgba(20, 48, 36, 0.38)` untuk bayangan tanah.

## 4. Standar Kode & Keamanan
- Selalu periksa versi library di `package.json` sebelum menulis kode API spesifik library.
- React: DILARANG memanggil hooks setelah early `return`. Selalu bersihkan event listener, animation loop, dan instance PixiJS saat unmount (aman untuk React Strict Mode).
- Rahasia/Keys: WAJIB di `.env.local`, tercantum di `.gitignore`, dan sediakan `.env.example` tanpa nilai asli.
- Sebelum menyatakan selesai di tiap fase, laporkan ringkasan file yang diubah, hasil build/typecheck (`npm run build` / `tsc --noEmit`), dan kendala yang tersisa.
