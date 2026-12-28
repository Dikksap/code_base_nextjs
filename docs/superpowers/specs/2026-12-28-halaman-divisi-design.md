# Halaman per divisi di luar /mes

Status: disetujui 28 Desember 2026.

## Maksud

Tiap divisi punya halaman sendiri, di luar menu `/mes`, sehingga orang divisi itu hanya melihat
pekerjaannya. Dipakai lewat HP di lantai produksi.

## Tujuan

- `/divisi` menampilkan pilihan: Buffing, Basecoat, Decal, Topcoat, Assembly, QC.
- Tiap divisi punya alamat sendiri yang bisa disimpan di layar utama HP:
  `/divisi/buffing`, `/divisi/basecoat`, `/divisi/decal`, `/divisi/topcoat`,
  `/divisi/assembly`, `/divisi/qc`.
- Isi halaman divisi sama dengan halaman `/mes` yang sekarang (Input per Tahap dan Quality
  Control): periksa terima, input, antrean rework.
- Tanpa sidebar MES, satu kolom, nyaman di HP. Ada tautan kembali ke pilihan divisi.

## Bukan tujuan

- Hak akses per divisi. Setiap akun yang login boleh membuka divisi mana pun.
- Gudang, pengiriman, dan label.
- Mengubah aturan, data, atau tampilan halaman `/mes`.

## Batasan

- Wajib login, sama dengan `/mes`.
- Satu sumber untuk isi halaman: komponen dipakai bersama, tidak disalin.

## Pendekatan

| Cara | Untung | Rugi |
|---|---|---|
| **A. Rute `/divisi` memakai komponen yang sama (dipilih)** | Aturan dan form tetap satu; `/mes` tidak berubah | Isi halaman mengikuti `/mes`, belum dirancang khusus layar kecil |
| B. Halaman baru dengan form khusus HP | Bisa dibuat seringkas mungkin | Form dan aturan tampilan jadi dua salinan yang harus dijaga |
| C. Menyembunyikan sidebar `/mes` untuk HP | Paling sedikit kode | Alamat tetap di bawah `/mes`, bertentangan dengan permintaan |

Dipilih A, disetujui bersama rancangan halaman.

## Diserahkan ke pembuat

Tata letak kepala halaman dan kartu pilihan divisi, serta cara komponen QC dipakai bersama.
