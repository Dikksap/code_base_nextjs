"use client";

import { Download } from "lucide-react";
import { Button } from "@/components/ui/button";

type Value = string | number;

export function CsvButton({ name, head, rows }: { name: string; head: string[]; rows: Value[][] }) {
  function download() {
    const cell = (v: Value) => {
      // Awalan =+-@ pada teks dinetralkan agar tidak dijalankan sebagai rumus oleh Excel.
      const s = typeof v === "string" && /^[=+\-@]/.test(v) && v !== "-" ? `'${v}` : String(v);
      return `"${s.replaceAll('"', '""')}"`;
    };
    const csv = [head, ...rows].map((r) => r.map(cell).join(";")).join("\r\n");
    const url = URL.createObjectURL(new Blob(["\ufeff", csv], { type: "text/csv;charset=utf-8" }));
    const a = document.createElement("a");
    a.href = url;
    a.download = `${name}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  }
  return (
    <Button type="button" variant="outline" size="sm" onClick={download}>
      <Download />
      CSV
    </Button>
  );
}
