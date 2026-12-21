# Penanganan rework (branch MES)

Status: disetujui 2026-12-21, termasuk butir bertanda **(usulan)**.

## Maksud

Scrap tidak dikerjakan ulang; rework pasti dibuat ulang. Helm rework harus bisa diikuti sampai
benar-benar lolos, boleh selesai sebagai warna, finishing, atau decal lain, dan pekerjaannya
terlihat sebagai pemakaian kapasitas.

## Tujuan

- Helm berstatus rework sampai lolos di titik yang menolaknya.
- Posisi, asal tolakan, dan umur helm rework terlihat.
- Cat dasar, decal, dan warna akhir bisa berganti.
- Penyebab cacat dan divisi tujuan dicatat terpisah.
- Tiap divisi punya input rework, terpisah dari input helm baru.
- Pekerjaan rework masuk target harian.

## Bukan tujuan

- Melacak helm satu per satu. Sistem tetap mencatat jumlah.
- Alur khusus untuk helm yang sudah dirakit (jarang terjadi).
- Mengubah penanganan scrap atau alur helm baru.

## Pendekatan

- **A. Rework sebagai jalur sendiri (dipilih).** Tiap tolakan menjadi kartu rework. Alur helm baru
  nyaris tidak berubah. Harganya: tabel dan layar baru, dan laporan menjumlahkan dua jalur.
- B. Label rework pada transaksi yang ada. Layar baru lebih sedikit, tetapi mundur ke Buffing lalu
  pindah PO berarti membongkar hitungan saldo per PO yang juga dipakai helm baru.
- Mengembalikan helm ke stok bersama ditolak: asal dan umurnya hilang.

## Kartu rework

Kartu menyimpan: PO dan batch asal, PO pemilik sekarang, titik tolakan, divisi penyebab, divisi
tujuan, posisi, jumlah, cat dasar, decal, warna akhir, waktu pertama ditolak, dan putaran.

- Kartu dibuat otomatis saat ada rework di QC 1, QC 2, Topcoat, atau Assembly. Tidak ada lagi
  perpindahan manual ke area Rework (P10) dan kembalinya.
- Buffing, Basecoat, dan Decal untuk helm baru tetap hanya punya scrap.
- Divisi penyebab wajib diisi. Tujuan berisi divisi penyebab, bisa diganti. Divisi penerima boleh
  mengirim lebih mundur.
- Dari tujuan, helm melewati semua tahap berikutnya berurutan sampai titik tolakan.
- Kartu bisa dipecah (misalnya 3 jadi putih, 2 tetap hitam).
- Ditolak lagi: putaran bertambah, titik tolakan dan waktu pertama ditolak tetap **(usulan)**.
  Contoh: tolakan QC 2 yang gagal lagi di QC 1 masih harus lolos QC 2.
- Umur dihitung sejak pertama ditolak.

## Input

Antrean rework di tiap divisi, terpisah dari input helm baru, urut dari yang terlama.

```
Antrean rework · Basecoat
Kartu    Asal            Ditolak di   Pcs   Umur
RW-012   PO Black Doff   QC 1          5    2 hari
   Selesai [3]  Scrap [0]  Cat dasar [White ▾]   → Decal   [Simpan]
```

- Satu kali simpan mencatat hasil dan memajukan kartu; tidak perlu input Perpindahan **(usulan)**.
- QC 1 dan QC 2 memeriksa kartu di bagian terpisah: lolos, rework lagi, scrap.
- Lolos di titik tolakan: kartu selesai, helm kembali ke alur biasa PO pemiliknya.
- Scrap saat rework memakai alasan dan penanganan scrap yang sekarang; PO pemilik membuat pengganti.

## Warna dan PO

- Basecoat memilih cat dasar, Decal memilih decal, Topcoat memilih warna akhir.
- Pilihan mengikuti Master Warna (kombinasi cat dasar dan decal yang terdaftar). Warna yang belum
  terdaftar harus ditambahkan dulu.
- Tahap yang tidak dilewati memakai nilai lama.
- Warna akhir sama: helm tetap di PO asal.
- Warna akhir berbeda: saat disimpan di Topcoat, helm pindah ke PO warna itu yang masih kurang,
  urut peringkat jadwal. Kebutuhan PO asal terbuka lagi saat itu juga.
- Kalau tidak ada PO yang kurang (atau kurangnya lebih kecil dari jumlah), sisanya menjadi **stok
  lebih**: diproses sampai Finished Goods tanpa PO, dan bisa dikirim.
- Helm yang pindah mengikuti batch PO barunya; batch asal tetap tercatat di kartu **(usulan)**.
- Ukuran dipilih di Assembly, termasuk saat helm dirakit ulang.

## Target harian dan laporan

- Realisasi harian per divisi = helm baru + rework, ditampilkan juga terpisah. Target tidak naik.
- Kumulatif (status Sesuai/Mepet/Tertinggal) menghitung tiap helm **sekali per divisi**, pada
  lolos pertamanya, baik lewat jalur biasa maupun rework. Contoh: helm ditolak QC 1 baru terhitung
  di QC 1 saat lolos lewat rework; helm tolakan QC 2 yang lolos QC 1 lagi tidak dihitung dua kali.
- Tingkat lolos pertama dan kualitas hanya dari helm baru **(usulan)**.
- Laporan cacat memakai divisi penyebab.
- WIP rework di Beranda dan laporan: kartu, asal PO, ditolak di, posisi, warna, pcs, umur, putaran.
  WIP per divisi dipecah menjadi baru dan rework.

## Aturan yang tetap

- Transaksi tidak dihapus; pembatalan menandai VOID. Langkah rework hanya bisa dibatalkan bila
  belum ada langkah sesudahnya.
- Jumlah tiap PO tetap seimbang: helm masuk + pindahan masuk - pindahan keluar = jadi + WIP + scrap.

## Peralihan

Rework yang masih terbuka diselesaikan lewat alur lama sebelum tahap 1 dipasang. Riwayat lama tidak
diubah menjadi kartu **(usulan)**.

## Tahapan

| Tahap | Isi | Selesai bila |
|---|---|---|
| 1 | Kartu rework, penyebab dan tujuan, antrean input | Helm bisa diproses sampai lolos di titik tolakan, warna tetap |
| 2 | WIP rework, target dan laporan terpisah | Posisi, asal, umur, dan kapasitas terpakai terlihat |
| 3 | Ganti cat dasar, decal, warna; pindah PO; stok lebih | Black Doff bisa selesai sebagai warna lain |

Tiap tahap dibuatkan rencana implementasi sendiri.

## Diserahkan ke pembuat

Bentuk tabel dan migrasi, letak antrean di halaman yang ada, penomoran kartu, dan cara pengujian.
