import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import { Providers } from "@/components/providers";
import "./globals.css";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: {
    default: "MES Helm — Sistem Produksi",
    template: "%s · MES Helm",
  },
  description: "Sistem manajemen produksi helm dan windbreaker.",
};

// Skrip anti-flash: diterapkan sebelum render agar tema tersimpan tidak berkedip.
// Default gelap; kunci penyimpanan sama dengan THEME_STORAGE_KEY di theme-provider.
const themeScript = `(function(){try{var t=localStorage.getItem("mes-theme");var d=t==="light"?false:t==="dark"?true:t==="system"?matchMedia("(prefers-color-scheme: dark)").matches:true;var r=document.documentElement;r.classList.toggle("dark",d);r.style.colorScheme=d?"dark":"light";}catch(e){}})();`;

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="id"
      suppressHydrationWarning
      className={`dark ${geistSans.variable} ${geistMono.variable} h-full antialiased`}
    >
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeScript }} />
      </head>
      <body className="flex min-h-full flex-col bg-background text-foreground">
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
