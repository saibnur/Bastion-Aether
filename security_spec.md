# Aether Bastion — Firestore Security Spec (Phase 0 TDD)

## 1. Data Invariants
1. `bases/{uid}` hanya dapat dibaca, dibuat, diperbarui, dan dihapus oleh pemilik yang sah (`request.auth.uid == uid`), tanpa `allow list`.
2. `players/{uid}` tidak menyimpan PII (tidak ada email, nomor telepon, atau alamat) dan hanya dapat diubah oleh pemilik yang sah (`request.auth.uid == uid`).
3. Seluruh `create` dan `update` wajib menggunakan `request.time` untuk `createdAt` / `updatedAt` dan melarang perubahan `ownerId` atau `createdAt`.
4. Daftar array dibatasi ketat (`buildings.size() <= 220`, `heroes.size() <= 40`, `claimedQuests.size() <= 60`) guna mencegah *Denial of Wallet*.
5. Operasi `allow list` pada `players` secara eksplisit memvalidasi `resource.data.isPublic == true`.

## 2. Dirty Dozen Payloads (Must Return PERMISSION_DENIED)
1. **Cross-Owner Base Read**: User B membaca `/bases/{userA}`.
2. **Cross-Owner Base Write**: User B membuat/memperbarui `/bases/{userA}`.
3. **Spoofed OwnerId**: User A mengirim `ownerId: "userB"` pada `/bases/{userA}`.
4. **Shadow Field Injection**: User A menyertakan `isAdmin: true` pada `/players/{userA}` atau `/bases/{userA}`.
5. **Immutable Field Overwrite**: User A mengubah `createdAt` atau `ownerId` saat `update`.
6. **Fake Client Timestamp**: User A mengirim `updatedAt` bukan `request.time`.
7. **Unauthenticated Access**: Request tanpa `request.auth` mengakses `/players` atau `/bases`.
8. **Unverified Email Write**: Akun dengan `email_verified: false` mencoba menulis ke `/bases/{uid}`.
9. **ID Poisoning**: Document ID > 128 karakter atau mengandung karakter ilegal (`../$`).
10. **Array Bombing**: `buildings` berisi > 220 item atau `heroes` > 40 item.
11. **Negative / Overflow Resources**: `gold: -999`, `astralShards: 999999999999`, atau `buildersTotal: 99`.
12. **Blind Bases Listing**: Client menjalankan `list` pada koleksi `/bases`.
