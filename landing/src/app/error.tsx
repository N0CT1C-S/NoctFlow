"use client";

import Link from "next/link";
import { useEffect } from "react";
import { Home, RotateCcw } from "lucide-react";
import { NoctLogo } from "@/components/NoctLogo";

type ErrorProps = {
  error: Error & { digest?: string };
  reset: () => void;
};

export default function ErrorPage({ error, reset }: ErrorProps) {
  useEffect(() => {
    console.error("Unhandled route error:", error);
  }, [error]);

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
          Runtime Error
        </p>
        <h1 className="mt-3 text-2xl font-semibold tracking-tight sm:text-3xl">
          Terjadi kesalahan
        </h1>
        <p
          className="mt-3 text-sm leading-relaxed"
          style={{ color: "var(--muted, #94A3B8)" }}
        >
          Permintaan tidak dapat diproses saat ini. Coba muat ulang halaman atau
          kembali ke beranda.
        </p>

        {error.digest && (
          <p
            className="mt-4 inline-block rounded-md border px-2.5 py-1 font-mono text-xs tabular-nums"
            style={{
              borderColor: "var(--border, rgba(100,116,139,0.25))",
              color: "var(--muted, #94A3B8)",
            }}
          >
            ref: {error.digest}
          </p>
        )}

        <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
          <button
            type="button"
            onClick={reset}
            className="inline-flex h-10 items-center gap-2 rounded-lg bg-[#D95F2B] px-5 text-sm font-medium text-white transition-colors hover:bg-[#c55323] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#D95F2B]"
          >
            <RotateCcw className="h-4 w-4" />
            Coba Lagi
          </button>
          <Link
            href="/"
            className="inline-flex h-10 items-center gap-2 rounded-lg border px-5 text-sm font-medium transition-opacity hover:opacity-80 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#D95F2B]"
            style={{
              borderColor: "var(--border, rgba(100,116,139,0.3))",
              color: "var(--fg, #F4F6F8)",
            }}
          >
            <Home className="h-4 w-4" />
            Ke Beranda
          </Link>
        </div>
      </div>
    </main>
  );
}
