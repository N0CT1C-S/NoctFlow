"use client";

import Image from "next/image";
import Link from "next/link";
import { Moon, Sun } from "lucide-react";
import { useEffect, useState } from "react";

export function Navbar() {
  const [mounted, setMounted] = useState(false);
  const [isDark, setIsDark] = useState(false);

  useEffect(() => {
    setIsDark(document.documentElement.classList.contains("dark"));
    setMounted(true);
  }, []);

  function toggleTheme() {
    const next = !isDark;
    setIsDark(next);
    document.documentElement.classList.toggle("dark", next);
    try {
      localStorage.setItem("noctflow-theme", next ? "dark" : "light");
    } catch {}
  }

  return (
    <header className="sticky top-0 z-50 border-b border-[var(--border)] bg-[var(--bg)]/80 backdrop-blur-md">
      <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-6">
        <Link
          href="/"
          className="flex items-center rounded-sm focus:outline-none focus-visible:ring-2 focus-visible:ring-[#D95F2B]"
        >
          <Image
            src="/logo/siang.jpg"
            alt="NoctFlow"
            width={116}
            height={36}
            priority
            className="h-8 w-auto rounded-sm object-contain dark:hidden"
          />
          <Image
            src="/logo/gelap.jpg"
            alt="NoctFlow"
            width={116}
            height={36}
            priority
            className="hidden h-8 w-auto rounded-sm object-contain dark:block"
          />
        </Link>

        <nav className="hidden items-center gap-8 text-sm text-[var(--muted)] md:flex">
          <a href="#benchmark" className="transition-colors hover:text-[var(--fg)]">
            Benchmark
          </a>
          <a href="#architecture" className="transition-colors hover:text-[var(--fg)]">
            Arsitektur
          </a>
          <Link href="/setup" className="transition-colors hover:text-[var(--fg)]">
            Setup
          </Link>
        </nav>

        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={toggleTheme}
            aria-label={isDark ? "Aktifkan tema terang" : "Aktifkan tema gelap"}
            className="inline-flex h-9 w-9 items-center justify-center rounded-md border border-[var(--border)] bg-[var(--surface)] text-[var(--fg)] transition-colors hover:border-[#64748B]/50 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#D95F2B]"
          >
            {mounted ? (
              isDark ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />
            ) : (
              <span className="h-4 w-4" />
            )}
          </button>

          <Link
            href="/login"
            className="inline-flex h-9 items-center rounded-md bg-[#D95F2B] px-4 text-sm font-medium text-white transition-opacity hover:opacity-90 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#D95F2B] focus-visible:ring-offset-2 focus-visible:ring-offset-[var(--bg)]"
          >
            Masuk
          </Link>
        </div>
      </div>
    </header>
  );
}
