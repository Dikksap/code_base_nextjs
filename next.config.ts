import { networkInterfaces } from "node:os";
import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  /* config options here */
  cacheComponents: true,
  partialPrefetching: true,
  // Izinkan HP di jaringan lokal membuka server dev: tanpa ini halaman tampil tetapi tombolnya mati.
  // Alamat IP laptop dideteksi sendiri; DEV_ORIGINS untuk tambahan, misalnya nama host.
  allowedDevOrigins: [
    ...Object.values(networkInterfaces()).flatMap((list) => list?.map((a) => a.address) ?? []),
    ...(process.env.DEV_ORIGINS?.split(",") ?? []),
  ],
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
