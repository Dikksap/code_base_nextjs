import { Loader2 } from "lucide-react";

export default function MesLoading() {
  return (
    <main className="flex flex-1 items-center justify-center gap-2 p-16 text-sm text-muted-foreground">
      <Loader2 className="size-4 animate-spin" />
      Memuat…
    </main>
  );
}
