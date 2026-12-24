import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const compose = readFileSync("deploy/docker-compose.prod.yml", "utf8");
const docs = readFileSync("docs/deploy.md", "utf8");

describe("konfigurasi deploy", () => {
  // /register terbuka: port LAN akan melewati Cloudflare Access.
  it("aplikasi hanya didengarkan di localhost", () => {
    expect(compose).toContain('"127.0.0.1:${APP_PORT:-3000}:3000"');
  });

  it("panduan memasang Access sebelum hostname tunnel", () => {
    expect(docs).toMatch(/Access\*\* lebih dulu/);
  });
});
