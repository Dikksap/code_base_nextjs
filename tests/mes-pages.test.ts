import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const pages = (readdirSync("src/app/mes", { recursive: true }) as string[]).filter((f) => f.endsWith("page.tsx"));

describe("halaman MES", () => {
  // Cache Components: data yang dimuat di komponen halaman (di luar <Suspense>) memicu galat "Instant".
  it("tidak memuat data di komponen halaman", () => {
    expect(pages.length).toBeGreaterThan(20);
    expect(pages.filter((f) => /export default async function/.test(readFileSync(join("src/app/mes", f), "utf8")))).toEqual([]);
  });
});
