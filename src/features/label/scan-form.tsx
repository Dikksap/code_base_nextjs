"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import jsQR from "jsqr";
import {
  Camera,
  CameraOff,
  CheckCircle2,
  Loader2,
  PackageCheck,
  Printer,
  ScanBarcode,
  SearchX,
  XCircle,
} from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { ErrorList, Field, formCardClass } from "@/features/mes/form-ui";
import { num } from "@/features/laporan/format";
import { QrSvg } from "./qr";
import { scanFgAction, type ScanFgResult } from "./actions";
import type { FgDetail } from "./label-data";

export interface RecentScan {
  id: number;
  code: string;
  fgCode: string;
  barcode: string;
  found: boolean;
  scannedBy: string;
  atText: string;
}

export function ScanFgForm({
  initialCode,
  recent,
}: {
  initialCode?: string;
  recent: RecentScan[];
}) {
  const router = useRouter();
  /** Jumlah scan yang sedang/menunggu diproses. */
  const [queued, setQueued] = useState(0);
  const pending = queued > 0;
  const [code, setCode] = useState(initialCode ?? "");
  const [result, setResult] = useState<ScanFgResult | null>(null);
  const [cameraOn, setCameraOn] = useState(false);
  const [cameraError, setCameraError] = useState("");

  const inputRef = useRef<HTMLInputElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  /** Antrean proses scan: scan baru tidak boleh hilang saat yang lama belum selesai. */
  const chainRef = useRef<Promise<void>>(Promise.resolve());
  /** Naik setiap kamera dimatikan, untuk membatalkan pembukaan yang masih menunggu. */
  const cameraRunRef = useRef(0);

  const stopCamera = useCallback(() => {
    cameraRunRef.current += 1;
    if (timerRef.current) clearInterval(timerRef.current);
    timerRef.current = null;
    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null;
    setCameraOn(false);
  }, []);

  const doScan = useCallback(
    (raw: string) => {
      const value = raw.trim();
      if (!value) return;
      // Kosongkan kolom agar ketikan pemindai berikutnya tidak menempel pada kode ini.
      setCode("");
      inputRef.current?.focus();
      setQueued((n) => n + 1);
      chainRef.current = chainRef.current.then(async () => {
        try {
          const res = await scanFgAction(value);
          setResult(res);
          if (res.found && res.detail?.active) toast.success(res.message ?? "Lot ditemukan.");
          else if (res.found) toast.error(res.message ?? "Lot VOID.");
          else if (res.ok) toast.warning(res.message ?? "Tidak ditemukan.");
          router.refresh();
        } catch {
          toast.error(`Scan ${value} gagal diproses. Scan ulang.`);
        } finally {
          setQueued((n) => n - 1);
        }
      });
    },
    [router],
  );

  /* Scan dari tautan ?code= (mis. dari label yang memuat URL). */
  const initialHandled = useRef(false);
  useEffect(() => {
    if (initialCode && !initialHandled.current) {
      initialHandled.current = true;
      doScan(initialCode);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialCode]);

  useEffect(() => () => stopCamera(), [stopCamera]);

  async function startCamera() {
    setCameraError("");
    if (!navigator.mediaDevices?.getUserMedia) {
      setCameraError("Kamera tidak tersedia (butuh HTTPS atau localhost). Pakai pemindai USB atau ketik kode manual.");
      return;
    }
    stopCamera();
    const run = cameraRunRef.current;
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: "environment" },
        audio: false,
      });
      const video = videoRef.current;
      if (run !== cameraRunRef.current || !video) {
        stream.getTracks().forEach((t) => t.stop());
        return;
      }
      streamRef.current = stream;
      setCameraOn(true);
      video.srcObject = stream;
      await video.play();
      if (run !== cameraRunRef.current) return;
      const canvas = document.createElement("canvas");
      const ctx = canvas.getContext("2d", { willReadFrequently: true });
      if (!ctx) throw new Error("canvas tidak tersedia");
      let tick = 0;
      timerRef.current = setInterval(() => {
        if (video.readyState < 2) return;
        // Bergantian dua ukuran: jsQR kadang gagal menemukan QR di antara logo/teks pada satu skala.
        const scale = Math.min(1, (tick++ % 2 ? 400 : 800) / video.videoWidth);
        canvas.width = Math.round(video.videoWidth * scale);
        canvas.height = Math.round(video.videoHeight * scale);
        ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
        const frame = ctx.getImageData(0, 0, canvas.width, canvas.height);
        const raw = jsQR(frame.data, frame.width, frame.height)?.data;
        if (raw) {
          stopCamera();
          doScan(raw);
        }
      }, 250);
    } catch {
      if (run !== cameraRunRef.current) return;
      stopCamera();
      setCameraError("Kamera ditolak/tidak bisa dibuka. Izinkan akses kamera, atau pakai pemindai USB / ketik kode manual.");
    }
  }

  function submit(e: React.FormEvent) {
    e.preventDefault();
    doScan(code);
  }

  const d: FgDetail | undefined = result?.detail;

  return (
    <div className="space-y-5">
      <form onSubmit={submit} className={formCardClass}>
        <div className="flex items-start gap-2.5 border-b pb-3">
          <div className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
            <ScanBarcode className="size-4" />
          </div>
          <div className="space-y-0.5">
            <h2 className="text-base font-semibold tracking-tight">Scan QR Finished Goods</h2>
            <p className="text-sm text-muted-foreground">
              Arahkan kamera ke label, tembak dengan pemindai USB 2D (otomatis terisi + Enter), atau ketik kode lot FG.
            </p>
          </div>
        </div>

        <ErrorList errors={result && !result.ok ? result.errors : []} />

        <div className="grid gap-4 md:grid-cols-[1fr_auto] md:items-end">
          <Field label="Barcode label (batch-tanggal-kodeProduk-angka) atau kode lot FG lama">
            <Input
              ref={inputRef}
              value={code}
              onChange={(e) => setCode(e.target.value)}
              placeholder="B2612-20261224-G00022-001"
              autoFocus
              autoComplete="off"
              className="font-mono text-base"
            />
          </Field>
          <div className="flex gap-2">
            <Button type="submit">
              {pending ? <Loader2 className="animate-spin" /> : <SearchX className="rotate-90" />}
              {pending ? `Mencari (${queued})…` : "Cari lot"}
            </Button>
            {cameraOn ? (
              <Button type="button" variant="outline" onClick={stopCamera}>
                <CameraOff /> Matikan kamera
              </Button>
            ) : (
              <Button type="button" variant="outline" onClick={startCamera}>
                <Camera /> Scan kamera
              </Button>
            )}
          </div>
        </div>

        {cameraError ? <p className="text-sm text-destructive">{cameraError}</p> : null}
        <div className={cameraOn ? "space-y-1" : "hidden"}>
          <video
            ref={videoRef}
            muted
            playsInline
            className="aspect-[4/3] w-full max-w-md rounded-lg border bg-black object-cover"
          />
          <p className="text-xs text-muted-foreground">Arahkan kamera ke QR pada label FG. Scan berhasil → kamera berhenti.</p>
        </div>
      </form>

      {result?.ok && !result.found ? (
        <div className="flex items-start gap-2.5 rounded-xl border border-destructive/30 bg-destructive/5 p-4">
          <XCircle className="mt-0.5 size-5 shrink-0 text-destructive" />
          <div>
            <p className="font-medium">{result.message}</p>
            <p className="text-sm text-muted-foreground">
              Teks terbaca: <span className="font-mono">{result.code || "(kosong)"}</span>. Periksa labelnya atau
              coba scan ulang. Scan ini tercatat di riwayat bawah.
            </p>
          </div>
        </div>
      ) : null}

      {result?.found && d ? (
        <section className={`${formCardClass} space-y-4`}>
          <div className="flex flex-wrap items-center gap-2 border-b pb-3">
            {d.active ? (
              <CheckCircle2 className="size-5 text-green-600" />
            ) : (
              <XCircle className="size-5 text-destructive" />
            )}
            <h2 className="text-base font-semibold tracking-tight">{d.fgId}</h2>
            <Badge variant={d.active ? "default" : "destructive"}>{d.state}</Badge>
            <span className="ml-auto flex gap-2">
              <Button asChild variant="outline" size="sm">
                <Link href={`/mes/label-fg?product=${encodeURIComponent(d.productId)}`}>
                  <Printer /> Cetak label
                </Link>
              </Button>
              <Button asChild variant="outline" size="sm">
                <Link href="/mes/finished-goods">
                  <PackageCheck /> Daftar FG
                </Link>
              </Button>
            </span>
          </div>
          {d.active ? null : (
            <p role="alert" className="font-medium text-destructive">{result.message}</p>
          )}
          <div className="grid gap-4 md:grid-cols-[1fr_auto]">
            <dl className="grid grid-cols-2 gap-x-4 gap-y-2 text-sm sm:grid-cols-3">
              {[
                ["Produk", d.productName],
                ["Varian", d.variant],
                ["Warna", d.color],
                ["Ukuran", d.size],
                ["PO", d.poId],
                ["Batch", d.batchId],
                ["Qty FG", `${num(d.qtyFg)} pcs`],
                ["Terkirim", `${num(d.shipped)} pcs`],
                ["Sumber QC", d.refQcId],
                ["Tanggal FG", d.dateText],
                ["Keterangan", d.note || "—"],
              ].map(([k, v]) => (
                <div key={k}>
                  <dt className="text-xs uppercase tracking-wide text-muted-foreground">{k}</dt>
                  <dd className="font-medium">{v || "—"}</dd>
                </div>
              ))}
              <div>
                <dt className="text-xs uppercase tracking-wide text-muted-foreground">Sisa tersedia</dt>
                <dd className="text-lg font-bold">{num(d.remaining)} pcs</dd>
              </div>
            </dl>
            <QrSvg value={result.barcode || d.barcode || d.fgId} sizeMm={35} />
          </div>
        </section>
      ) : null}

      <section className={formCardClass}>
        <h2 className="text-base font-semibold tracking-tight">Riwayat scan terakhir</h2>
        {recent.length === 0 ? (
          <p className="text-sm text-muted-foreground">Belum ada scan. Hasil scan (juga yang tidak ditemukan) tercatat di sini.</p>
        ) : (
          <ul className="divide-y text-sm">
            {recent.map((s) => (
              <li key={s.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 py-2">
                {s.found ? (
                  <CheckCircle2 className="size-4 shrink-0 text-green-600" />
                ) : (
                  <XCircle className="size-4 shrink-0 text-destructive" />
                )}
                <span className="font-mono font-medium">{s.barcode || s.fgCode || s.code}</span>
                <span className="text-muted-foreground">{s.found ? "ditemukan" : "tidak ditemukan"}</span>
                <span className="ml-auto text-xs text-muted-foreground">
                  {s.atText} · {s.scannedBy}
                </span>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
