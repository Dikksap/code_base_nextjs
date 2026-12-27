import { readFileSync } from "node:fs";
import { NextRequest } from "next/server";
import { describe, expect, it } from "vitest";
import { DIVISIONS } from "@/features/divisi/divisions";
import { config, proxy } from "@/proxy";

describe("halaman divisi", () => {
  it("tiap divisi punya halaman dengan proses yang benar", () => {
    expect(DIVISIONS.map((d) => d.slug)).toEqual(["buffing", "basecoat", "decal", "topcoat", "assembly", "qc"]);
    for (const d of DIVISIONS) {
      const source = readFileSync(`src/app/divisi/${d.slug}/page.tsx`, "utf8");
      expect(source).toContain(d.proc ? `<StagePage proc="${d.proc}" />` : "<QcPageView />");
    }
  });

  it.each(["/divisi", "/divisi/basecoat"])("%s tanpa login diarahkan ke /login", (path) => {
    const res = proxy(new NextRequest(`http://localhost${path}`));
    expect(res.headers.get("location")).toBe("http://localhost/login");
  });

  it("matcher proxy mencakup /divisi", () => {
    expect(config.matcher).toContain("/divisi/:path*");
  });
});
