import { qrMatrix } from "@/domain/label";

/** Kode QR sebagai SVG, sudah termasuk quiet zone 4 modul. */
export function QrSvg({ value, sizeMm }: { value: string; sizeMm: number }) {
  const matrix = qrMatrix(value);
  const quiet = 4;
  const total = matrix.length + quiet * 2;
  const path = matrix
    .flatMap((row, y) => row.map((dark, x) => (dark ? `M${x + quiet} ${y + quiet}h1v1h-1z` : "")))
    .join("");
  return (
    <svg
      viewBox={`0 0 ${total} ${total}`}
      shapeRendering="crispEdges"
      style={{ width: `${sizeMm}mm`, height: `${sizeMm}mm`, display: "block" }}
      role="img"
      aria-label={`QR ${value}`}
    >
      <rect width={total} height={total} fill="#ffffff" />
      <path d={path} fill="#000000" />
    </svg>
  );
}
