import type { MetadataRoute } from "next";

// Dipakai browser (pasang ke layar utama) dan PWABuilder untuk membungkus aplikasi jadi APK (TWA).
export default function manifest(): MetadataRoute.Manifest {
  return {
    id: "/",
    name: "MES Helm — Sistem Produksi",
    short_name: "MES Helm",
    description: "Sistem manajemen produksi helm dan windbreaker.",
    lang: "id",
    start_url: "/beranda",
    display: "standalone",
    background_color: "#ffffff",
    theme_color: "#1a2231",
    icons: [
      { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png" },
      { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png" },
      { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
