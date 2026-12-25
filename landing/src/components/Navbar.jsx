"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowRight, Menu, Moon, Sun, X } from "lucide-react";
import { NoctLogo } from "./NoctLogo";
import { useTheme } from "./ThemeProvider";

const NAV_ITEMS = [
  { id: "fitur", label: "Fitur", href: "/#fitur" },
  { id: "benchmark", label: "Benchmark", href: "/#benchmark" },
  { id: "keamanan", label: "Keamanan", href: "/#keamanan" },
  { id: "faq", label: "FAQ", href: "/#faq" },
];

export function Navbar() {
  const { theme, toggleTheme } = useTheme();
  const isDark = theme === "dark";
  const [scrolled, setScrolled] = useState(false);
  const [activeId, setActiveId] = useState("fitur");
  const [mobileOpen, setMobileOpen] = useState(false);

  useEffect(() => {
    function handleScroll() {
      const y = window.scrollY;
      setScrolled(y > 12);

      const offset = y + 140;
      let current = "fitur";
      for (const item of NAV_ITEMS) {
        const el = document.getElementById(item.id);
        if (el && el.offsetTop <= offset) {
          current = item.id;
        }
      }
      setActiveId(current);
    }

    handleScroll();
    window.addEventListener("scroll", handleScroll, { passive: true });
    return () => window.removeEventListener("scroll", handleScroll);
  }, []);

  return (
    <header
      className="noct-header sticky top-0 z-40 border-b"
      style={{
        background: scrolled ? "var(--surface)" : "var(--bg)",
        borderColor: scrolled ? "var(--border-strong)" : "var(--border)",
      }}
    >
      <div className="max-w-6xl mx-auto h-16 px-5 sm:px-8 flex items-center justify-between md:grid md:grid-cols-3 gap-4">
        <Link
          href="/"
          className="noct-btn inline-flex items-center shrink-0 justify-self-start"
          onClick={() => setMobileOpen(false)}
        >
          <NoctLogo size="md" />
        </Link>

        <nav
          aria-label="Navigasi utama"
          className="hidden md:flex items-center justify-center gap-6 justify-self-center"
        >
          {NAV_ITEMS.map((item) => {
            const isActive = activeId === item.id;
            return (
              <a
                key={item.id}
                href={item.href}
                data-active={isActive ? "true" : "false"}
                onClick={() => setActiveId(item.id)}
                className="noct-nav-link py-1 text-sm font-medium whitespace-nowrap"
                style={{
                  color: isActive ? "var(--text)" : "var(--text-muted)",
                }}
              >
                {item.label}
              </a>
            );
          })}
        </nav>

        <div className="flex items-center gap-2 justify-self-end">
          <button
            type="button"
            onClick={toggleTheme}
            aria-label="Ganti tema"
            className="noct-btn w-9 h-9 rounded-lg border flex items-center justify-center cursor-pointer shrink-0"
            style={{
              background: "var(--surface-alt)",
              borderColor: "var(--border)",
              color: "var(--text)",
            }}
          >
            {isDark ? <Sun size={15} /> : <Moon size={15} />}
          </button>

          <Link
            href="/login"
            className="noct-btn hidden sm:inline-flex items-center gap-1.5 px-4 h-9 rounded-lg text-xs font-semibold shrink-0"
            style={{
              background: "var(--accent)",
              color: "var(--accent-text)",
            }}
          >
            <span>Masuk</span>
            <ArrowRight size={13} />
          </Link>

          <button
            type="button"
            onClick={() => setMobileOpen((v) => !v)}
            aria-label={mobileOpen ? "Tutup menu navigasi" : "Buka menu navigasi"}
            aria-expanded={mobileOpen}
            className="noct-btn md:hidden w-9 h-9 rounded-lg border flex items-center justify-center cursor-pointer shrink-0"
            style={{
              background: "var(--surface-alt)",
              borderColor: "var(--border)",
              color: "var(--text)",
            }}
          >
            {mobileOpen ? <X size={16} /> : <Menu size={16} />}
          </button>
        </div>
      </div>

      {mobileOpen && (
        <div
          className="noct-mobile-menu md:hidden border-t px-5 py-3 flex flex-col gap-1.5"
          style={{
            background: "var(--surface)",
            borderColor: "var(--border)",
          }}
        >
          {NAV_ITEMS.map((item) => {
            const isActive = activeId === item.id;
            return (
              <a
                key={item.id}
                href={item.href}
                onClick={() => {
                  setActiveId(item.id);
                  setMobileOpen(false);
                }}
                className="noct-tab px-3 py-2 rounded-lg text-sm font-medium flex items-center justify-between"
                style={{
                  background: isActive ? "var(--surface-alt)" : "transparent",
                  color: isActive ? "var(--text)" : "var(--text-muted)",
                }}
              >
                <span>{item.label}</span>
                {isActive && (
                  <span
                    className="w-1.5 h-1.5 rounded-full"
                    style={{ background: "var(--accent)" }}
                  />
                )}
              </a>
            );
          })}
          <Link
            href="/login"
            onClick={() => setMobileOpen(false)}
            className="noct-btn sm:hidden mt-1.5 inline-flex items-center justify-center gap-1.5 px-4 h-9 rounded-lg text-xs font-semibold"
            style={{
              background: "var(--accent)",
              color: "var(--accent-text)",
            }}
          >
            <span>Masuk</span>
            <ArrowRight size={13} />
          </Link>
        </div>
      )}
    </header>
  );
}
