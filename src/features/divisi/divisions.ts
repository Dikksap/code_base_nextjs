/** Halaman per divisi di `/divisi`. `proc` null = QC, yang punya isi sendiri. */
export const DIVISIONS: { slug: string; label: string; proc: string | null }[] = [
  { slug: "buffing", label: "Buffing", proc: "P01" },
  { slug: "basecoat", label: "Basecoat", proc: "P02" },
  { slug: "decal", label: "Decal", proc: "P03" },
  { slug: "topcoat", label: "Topcoat", proc: "P04" },
  { slug: "assembly", label: "Assembly", proc: "P06" },
  { slug: "qc", label: "QC", proc: null },
];
