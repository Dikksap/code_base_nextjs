# Serah terima berperiksa dan Papan Posisi Batok

Status: menunggu persetujuan. Butir bertanda **(keputusan penulis)** belum dibahas, mohon diperiksa.

## Maksud

Posisi batok, terutama yang reject, harus terlihat saat itu juga di semua divisi. Reject bisa
ditemukan di serah terima mana pun, bukan hanya di QC. Contoh: satu rak 72 pcs dari Basecoat
diperiksa Decal, lolos 50, 22 kembali ke Buffing untuk diampelas ulang.

## Tujuan

- Divisi penerima memeriksa hasil divisi sebelumnya: lolos, rework, scrap.
- Penerima memilih ke divisi mana batok rework dikirim.
- Satu papan menunjukkan posisi dan umur batok per divisi, menyegar sendiri.
- Input biasa lewat HP tiap divisi.
- Pengembang bisa memerankan semua divisi dari HP sebelum dipakai PIC.

## Bukan tujuan

- Melacak batok satu per satu. QR atau barcode di batok maupun rak.
- Hak akses per divisi.
- Mengubah cara input Topcoat, QC 1, Assembly, dan QC 2.
- Deploy ke server pabrik (desain terpisah: `2026-12-24-deploy-cicd-design.md`).

## Yang tidak boleh terjadi

- Batok yang belum lolos periksa dipakai divisi berikutnya.
- Batok hilang atau terhitung dua kali antara menunggu, stok, rework, dan scrap.
- Data lama berubah atau menjadi "menunggu diperiksa" saat fitur dipasang.

## Pendekatan

| Cara | Untung | Rugi |
|---|---|---|
| **A. Penerima memeriksa (dipilih)** | Sesuai kenyataan di lantai; reject tercatat oleh yang menemukan | Satu langkah input tambahan; aturan stok bersama berubah |
| B. Divisi pembuat mencatat reject sendiri | Perubahan kecil | Cacat yang ditemukan penerima tidak tercatat |
| C. Lacak per batok dengan QR | Riwayat tiap batok | Label harus tahan amplas dan cat; kerja operator bertambah |

Dipilih A, dengan jumlah saja (bukan per batok). QR di rak juga ditolak: input biasa cukup.

Pembaruan layar: papan memuat ulang tiap 10 detik. Dorongan dari server ditolak karena lebih
rumit dan selisih 10 detik tidak berarti untuk perpindahan rak.

## Serah terima yang diperiksa

| Hasil dari | Diperiksa oleh | Cara |
|---|---|---|
| Buffing | Basecoat | **baru** |
| Basecoat | Decal | **baru** |
| Decal | Topcoat | **baru** |
| Topcoat | QC 1 | sudah ada |
| QC 1 | Assembly | sudah ada (input rework di Assembly) |
| Assembly | QC 2 | sudah ada |

Tiga serah terima pertama adalah stok bersama, belum atas nama PO.

## Alur periksa (tiga serah terima baru)

1. Divisi pembuat menyimpan hasil seperti sekarang. Jumlah OK masuk **menunggu diperiksa**, belum
   menjadi stok yang bisa dipakai.
2. Penerima mengisi di halaman divisinya: operator, lolos, rework, scrap. Jika ada rework: kirim ke
   divisi, alasan, penanganan.
3. Boleh sebagian. Sisanya tetap menunggu. Jumlah tidak boleh melebihi yang menunggu.
4. Lolos menjadi stok bersama dan baru bisa dikerjakan.

```
Menunggu diperiksa · dari Basecoat
Cat dasar White   72 pcs   paling lama 20 menit
  Operator [ ▾ ]
  Lolos [50]   Rework [22]   Scrap [0]
  Kirim ke [Buffing ▾]  Alasan [ ▾ ]  Penanganan [Amplas ulang ▾]
  [ Simpan ]
```

- Pengelompokan: hasil Buffing satu kelompok, hasil Basecoat per cat dasar, hasil Decal per
  kelompok decal (sama dengan stok bersama sekarang).
- Divisi penyebab terisi divisi pembuat, bisa diganti ke divisi sebelumnya **(keputusan penulis)**.
  Tujuan bisa divisi mana pun sampai divisi pembuat.

## Rework dari stok bersama

Memakai kartu rework yang sudah ada, tetapi tanpa PO: kartu membawa cat dasar dan kelompok decal bila sudah ada.

- Kartu muncul di antrean rework divisi tujuan, lalu maju berurutan sampai divisi pembuat.
  Contoh: Buffing (amplas) → Basecoat (cat ulang) → menunggu Decal → Decal memeriksa.
- Cat dasar dan decal tidak berubah selama rework **(keputusan penulis)**.
- Di antrean, divisi boleh mengisi selesai, scrap, atau kirim mundur.
- Saat diperiksa lagi: lolos masuk stok bersama; ditolak lagi menambah putaran; scrap ditutup.
- Umur dihitung sejak pertama ditolak.

Kartu dari Topcoat, QC 1, Assembly, dan QC 2 tetap seperti sekarang, termasuk jika tujuannya
Buffing, Basecoat, atau Decal: tidak ada pemeriksaan tambahan di tengah jalurnya
**(keputusan penulis)**.

## Target harian

- Hasil divisi pembuat terhitung saat **lolos diperiksa**, pada tanggal pemeriksaan. Basecoat yang
  membuat 72 dan lolos 50 tercatat 50; 22 sisanya menyusul saat lolos.
- Tiap batok dihitung sekali per divisi.
- Scrap saat diperiksa dibebankan ke divisi penyebab **(keputusan penulis)**.

## Papan Posisi Batok

Halaman baru di menu MES.

```
Papan Posisi Batok                              diperbarui 10:42:15

Divisi    Menunggu diperiksa  Siap dikerjakan  Rework antre  Terlama  Scrap hari ini
Buffing          -                  -               22       10 mnt         0
Basecoat         0                  0                0         -            0
Decal            0                 50                0       10 mnt         0
...
▸ Buffing · rework 22 pcs
  RW-012  cat dasar White  ditolak Decal  penyebab Basecoat  Amplas ulang  10 mnt
```

- Kolom dibaca per divisi yang harus bertindak. **Menunggu diperiksa**: menunggu dicek divisi itu.
  **Siap dikerjakan**: sudah lolos, belum dikerjakan divisi itu.
- Untuk Topcoat sampai QC 2, angka diambil dari saldo per PO yang sudah ada; QC 1 dan QC 2 tampil
  di "Menunggu diperiksa", Assembly di "Siap dikerjakan" **(keputusan penulis)**.
- Rework mencakup kartu stok bersama dan kartu PO.
- **Terlama**: umur terlama di baris itu. Untuk rak yang menunggu, yang masuk dulu dianggap
  diperiksa dulu.
- Baris yang menumpuk diberi warna. Baris bisa dibuka untuk rinciannya.
- Menyegar tiap 10 detik dan menampilkan waktu pembaruan. Di HP, tiap divisi satu kotak bertumpuk.

## Aturan tetap

- Tidak ada penghapusan; pembatalan menandai VOID. Pemeriksaan hanya bisa dibatalkan bila stok
  hasil lolosnya belum dipakai dan kartu rework-nya belum dikerjakan.
- Simpan ganda yang sama persis dalam 10 menit ditolak, seperti transaksi lain.
- Saat dipasang, stok bersama yang sudah ada dianggap sudah lolos.

## Uji coba di HP

- Laptop dan HP satu Wi-Fi; HP membuka alamat IP laptop. Alamat itu didaftarkan di
  `allowedDevOrigins` (`next.config.ts`).
- Skenario wajib: contoh 72 → 50 lolos, 22 ke Buffing → Basecoat → Decal lolos 22; papan diperiksa
  di tiap langkah.
- Setelah itu satu serah terima dulu di lapangan (Basecoat ke Decal) sebelum semua divisi.

## Tahapan

| Tahap | Isi | Selesai bila |
|---|---|---|
| 1 | Periksa terima di tiga serah terima, kartu rework stok bersama | Skenario 72 pcs berjalan dari HP |
| 2 | Papan Posisi Batok | Angka berubah tanpa memuat ulang manual |

## Diserahkan ke pembuat

Bentuk tabel dan migrasi, penomoran, letak bagian periksa di halaman divisi, cara papan memuat
ulang, dan cara pengujian.

## Tambahan 2026-12-28: reject hasil sendiri

Form input Buffing, Basecoat, dan Decal juga punya isian Rework dan Scrap. Penyebab dan tujuan rework adalah divisi
itu atau sebelumnya. Hasil rework tetap diperiksa divisi berikutnya sebelum bisa dipakai. Ini sengaja berbeda dari
Code.gs, yang mengabaikan reject Buffing dan hanya menerima scrap di Basecoat/Decal.
