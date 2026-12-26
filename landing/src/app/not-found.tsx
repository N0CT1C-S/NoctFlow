import Link from "next/link";
import { ArrowLeft, Home } from "lucide-react";
import { NoctLogo } from "@/components/NoctLogo";

export default function NotFound() {
  return (
    <main
      className="flex min-h-screen flex-col items-center justify-center px-6 py-20 text-center"
      style={{
        backgroundColor: "var(--bg, #0B0D10)",
        color: "var(--fg, #F4F6F8)",
      }}
    >
      <div
        className="w-full max-w-md rounded-2xl border p-8 sm:p-10"
        style={{
          backgroundColor: "var(--surface, rgba(255,255,255,0.03))",
          borderColor: "var(--border, rgba(100,116,139,0.25))",
        }}
      >
        <div className="mb-8 flex justify-center">
          <Link
            href="/"
            className="inline-flex items-center rounded-sm focus:outline-none focus-visible:ring-2 focus-visible:ring-[#D95F2B]"
          >
            <NoctLogo size="md" />
          </Link>
        </div>

        <p className="font-mono text-xs font-medium uppercase tracking-widest text-[#D95F2B]">
          Error 404
        </p>
        <h1 className="mt-3 text-2xl font-semibold tracking-tight sm:text-3xl">
          Halaman tidak ditemukan
        </h1>
        <p
          className="mt-3 text-sm leading-relaxed"
          style={{ color: "var(--muted, #94A3B8)" }}
        >
          Alamat yang kamu buka tidak tersedia atau sudah dipindahkan. Kembali ke
          beranda untuk melanjutkan.
        </p>

        <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
          <Link
            href="/"
            className="inline-flex h-10 items-center gap-2 rounded-lg bg-[#D95F2B] px-5 text-sm font-medium text-white transition-colors hover:bg-[#c55323] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#D95F2B]"
          >
            <Home className="h-4 w-4" />
            Ke Beranda
          </Link>
          <Link
            href="/setup"
            className="inline-flex h-10 items-center gap-2 rounded-lg border px-5 text-sm font-medium transition-opacity hover:opacity-80 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#D95F2B]"
            style={{
              borderColor: "var(--border, rgba(100,116,139,0.3))",
              color: "var(--fg, #F4F6F8)",
            }}
          >
            <ArrowLeft className="h-4 w-4" />
            Setup
          </Link>
        </div>
      </div>
    </main>
  );
}
