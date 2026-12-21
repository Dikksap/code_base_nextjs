import { Loader2 } from "lucide-react";

/** Fallback Suspense untuk halaman yang membaca data per request (Cache Components). */
export function PageLoading() {
  return (
    <div className="flex flex-1 items-center justify-center gap-2 p-16 text-sm text-muted-foreground">
      <Loader2 className="size-4 animate-spin" />
      Memuat…
    </div>
  );
}
