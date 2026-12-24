import Image from "next/image";
import { fmtDay } from "@/domain/jadwal/tanggal";
import { num } from "@/features/laporan/format";

export interface SpkSheetData {
  number: string; title: string; opening: string; instructions: string; note: string;
  date: string; stage: string; target: number; operators: string[]; signers: string[];
}

const cell = "border border-black px-2 py-2";

/** Lembar A4: selalu hitam di atas putih, apa pun tema aplikasinya. */
export function SpkSheet({ spk }: { spk: SpkSheetData }) {
  return (
    <article className="mx-auto w-full max-w-[210mm] space-y-4 bg-white p-8 text-sm text-black shadow print:max-w-none print:p-0 print:shadow-none [&_*]:border-black">
      <header className="flex items-center gap-3 border-b-2 pb-3">
        <Image src="/logo.png" alt="" width={220} height={114} className="h-auto w-20" loading="eager" />
        <p className="text-lg font-bold tracking-wide">RSV MANUFACTURE</p>
      </header>
      <div className="text-center">
        <h1 className="text-base font-bold uppercase underline">{spk.title}</h1>
        <p>Nomor: {spk.number}</p>
      </div>
      <dl className="grid grid-cols-[8rem_1fr] gap-y-1">
        <dt>Tanggal</dt><dd>: {fmtDay(spk.date)}</dd>
        <dt>Divisi</dt><dd>: {spk.stage}</dd>
        <dt>Target produksi</dt><dd className="font-bold">: {num(spk.target)} pcs</dd>
      </dl>
      {spk.opening ? <p className="whitespace-pre-line">{spk.opening}</p> : null}
      <table className="w-full border-collapse">
        <thead>
          <tr>
            <th className={`${cell} w-10`}>No</th>
            <th className={`${cell} text-left`}>Nama operator</th>
            <th className={`${cell} w-24`}>Hasil OK</th>
            <th className={`${cell} w-24`}>Reject</th>
            <th className={`${cell} w-24`}>Paraf</th>
          </tr>
        </thead>
        <tbody>
          {spk.operators.map((name, i) => (
            <tr key={`${i}-${name}`} className="break-inside-avoid">
              <td className={`${cell} text-center`}>{i + 1}</td>
              <td className={cell}>{name}</td>
              <td className={cell} /><td className={cell} /><td className={cell} />
            </tr>
          ))}
          <tr className="font-bold">
            <td className={cell} colSpan={2}>Total</td>
            <td className={cell} /><td className={cell} /><td className={cell} />
          </tr>
        </tbody>
      </table>
      {spk.instructions ? (
        <section>
          <h2 className="font-bold">Instruksi</h2>
          <p className="whitespace-pre-line">{spk.instructions}</p>
        </section>
      ) : null}
      {spk.note ? (
        <section>
          <h2 className="font-bold">Catatan</h2>
          <p className="whitespace-pre-line">{spk.note}</p>
        </section>
      ) : null}
      <footer className="flex break-inside-avoid justify-between gap-4 pt-4 text-center">
        {spk.signers.map((s, i) => (
          <div key={`${i}-${s}`} className="flex-1">
            <p>{s}</p>
            <p className="mt-16">(........................)</p>
          </div>
        ))}
      </footer>
    </article>
  );
}
