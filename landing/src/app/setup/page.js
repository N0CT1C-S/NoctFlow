"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import {
  User,
  Mail,
  Lock,
  Eye,
  EyeOff,
  AlertCircle,
  Sun,
  Moon,
  KeyRound,
  ArrowLeft,
} from "lucide-react";
import { NoctLogo } from "@/components/NoctLogo";
import { useTheme } from "@/components/ThemeProvider";
import { useLang } from "@/components/LanguageProvider";
import { LanguageSwitcher } from "@/components/LanguageSwitcher";

const API_URL = process.env.NEXT_PUBLIC_API_URL || "http://localhost:3000";
const APP_URL = process.env.NEXT_PUBLIC_APP_URL || "http://localhost:5173";

export default function SetupPage() {
  const router = useRouter();
  const { theme, toggleTheme } = useTheme();
  const { lang, t } = useLang();
  const s = t.setup;
  const l = t.login;
  const isDark = theme === "dark";

  const [checking, setChecking] = useState(true);
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPass, setShowPass] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    fetch(`${API_URL}/api/auth/setup-status`)
      .then((res) => res.json())
      .then((data) => {
        if (!active) return;
        if (data?.needs_setup === false) {
          router.replace("/login");
          return;
        }
        setChecking(false);
      })
      .catch(() => {
        if (active) setChecking(false);
      });
    return () => {
      active = false;
    };
  }, [router]);

  async function handleSubmit(e) {
    e.preventDefault();
    setError("");
    setLoading(true);
    try {
      const res = await fetch(`${API_URL}/api/auth/setup`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name, email, password }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || s.errSetup);

      if (data.token) {
        const sep = APP_URL.includes("?") ? "&" : "?";
        window.location.href = `${APP_URL}${sep}gh_token=${encodeURIComponent(data.token)}&lang=${encodeURIComponent(lang)}`;
        return;
      }
      router.replace("/login");
    } catch (err) {
      setError(err.message || l.errGeneric);
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="min-h-screen flex flex-col" style={{ color: "var(--text)" }}>
      <header
        className="h-16 px-5 sm:px-8 border-b flex items-center justify-between shrink-0"
        style={{
          borderColor: "var(--border)",
          background: "var(--bg)",
        }}
      >
        <div className="flex items-center gap-4">
          <Link href="/" className="noct-btn inline-flex items-center">
            <NoctLogo size="md" />
          </Link>
          <Link
            href="/"
            className="noct-btn hidden sm:inline-flex items-center gap-1.5 text-xs"
            style={{ color: "var(--text-muted)" }}
          >
            <ArrowLeft size={13} />
            <span>{l.beranda}</span>
          </Link>
        </div>

        <div className="flex items-center gap-2">
          <LanguageSwitcher />
          <button
            type="button"
            onClick={toggleTheme}
            aria-label={t.nav.gantiTema}
            className="noct-btn w-9 h-9 rounded-lg border flex items-center justify-center cursor-pointer"
            style={{
              background: "var(--surface)",
              borderColor: "var(--border)",
              color: "var(--text)",
            }}
          >
            {isDark ? <Sun size={15} /> : <Moon size={15} />}
          </button>
        </div>
      </header>

      <main className="flex-1 flex items-center justify-center p-4 sm:p-8">
        {checking ? (
          <span className="text-xs font-mono" style={{ color: "var(--text-muted)" }}>
            {s.checking}
          </span>
        ) : (
          <div
            className="noct-enter w-full max-w-md rounded-2xl border p-6 sm:p-8 flex flex-col gap-5"
            style={{
              background: "var(--surface)",
              borderColor: "var(--border-strong)",
            }}
          >
            <div className="flex flex-col gap-3">
              <span
                className="self-start inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full border text-[10px] font-mono uppercase tracking-wider"
                style={{
                  background: "var(--surface-alt)",
                  borderColor: "var(--border)",
                  color: "var(--text-muted)",
                }}
              >
                <KeyRound size={12} />
                {s.badge}
              </span>
              <h1 className="text-xl sm:text-2xl font-semibold">{s.heroTitle}</h1>
              <p className="text-xs leading-relaxed" style={{ color: "var(--text-muted)" }}>
                {s.heroDesc}
              </p>
            </div>

            <div
              className="flex flex-col gap-1 rounded-xl border p-3.5"
              style={{
                background: "var(--surface-alt)",
                borderColor: "var(--border)",
              }}
            >
              <span className="text-sm font-semibold">{s.titleSetup}</span>
              <span className="text-[11px]" style={{ color: "var(--text-muted)" }}>
                {s.descSetup}
              </span>
            </div>

            <form onSubmit={handleSubmit} className="flex flex-col gap-3.5 text-xs">
              <div className="flex flex-col gap-1.5">
                <span className="text-[11px] font-medium" style={{ color: "var(--text-muted)" }}>
                  {l.labelName}
                </span>
                <div className="relative">
                  <User
                    size={14}
                    className="absolute left-3.5 top-3"
                    style={{ color: "var(--text-dim)" }}
                  />
                  <input
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder={l.phName}
                    required
                    className="w-full rounded-xl pl-9 pr-3 py-2.5 border outline-none"
                    style={{
                      background: "var(--bg)",
                      borderColor: "var(--border)",
                      color: "var(--text)",
                    }}
                  />
                </div>
              </div>

              <div className="flex flex-col gap-1.5">
                <span className="text-[11px] font-medium" style={{ color: "var(--text-muted)" }}>
                  {l.labelEmail}
                </span>
                <div className="relative">
                  <Mail
                    size={14}
                    className="absolute left-3.5 top-3"
                    style={{ color: "var(--text-dim)" }}
                  />
                  <input
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder={l.phEmail}
                    required
                    className="w-full rounded-xl pl-9 pr-3 py-2.5 border outline-none"
                    style={{
                      background: "var(--bg)",
                      borderColor: "var(--border)",
                      color: "var(--text)",
                    }}
                  />
                </div>
              </div>

              <div className="flex flex-col gap-1.5">
                <span className="text-[11px] font-medium" style={{ color: "var(--text-muted)" }}>
                  {l.labelPass}
                </span>
                <div className="relative">
                  <Lock
                    size={14}
                    className="absolute left-3.5 top-3"
                    style={{ color: "var(--text-dim)" }}
                  />
                  <input
                    type={showPass ? "text" : "password"}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder={l.phPass}
                    minLength={6}
                    required
                    className="w-full rounded-xl pl-9 pr-9 py-2.5 border outline-none"
                    style={{
                      background: "var(--bg)",
                      borderColor: "var(--border)",
                      color: "var(--text)",
                    }}
                  />
                  <button
                    type="button"
                    onClick={() => setShowPass(!showPass)}
                    className="absolute right-3 top-2.5 cursor-pointer"
                    style={{ color: "var(--text-dim)" }}
                    aria-label="Toggle password"
                  >
                    {showPass ? <EyeOff size={14} /> : <Eye size={14} />}
                  </button>
                </div>
              </div>

              {error && (
                <div
                  className="flex items-center gap-2 px-3 py-2 rounded-lg border text-[11px]"
                  style={{
                    background: "var(--surface)",
                    borderColor: "var(--err)",
                    color: "var(--err)",
                  }}
                >
                  <AlertCircle size={13} className="shrink-0" />
                  <span>{error}</span>
                </div>
              )}

              <button
                type="submit"
                disabled={loading}
                className="noct-btn py-2.5 rounded-xl font-semibold cursor-pointer disabled:opacity-50"
                style={{
                  background: "var(--accent)",
                  color: "var(--accent-text)",
                }}
              >
                {loading ? l.loading : s.btnSetup}
              </button>
            </form>

            <p
              className="text-[11px] pt-1 border-t"
              style={{ color: "var(--text-dim)", borderColor: "var(--border)" }}
            >
              {s.note}
            </p>
          </div>
        )}
      </main>
    </div>
  );
}
