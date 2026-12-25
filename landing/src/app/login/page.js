"use client";

import { useState } from "react";
import Link from "next/link";
import {
  Mail,
  Lock,
  User,
  Eye,
  EyeOff,
  AlertCircle,
  Sun,
  Moon,
  Workflow,
  Server,
  Database,
  ShieldCheck,
  Zap,
  Terminal,
  GitBranch,
  ArrowLeft,
} from "lucide-react";
import { NoctLogo } from "@/components/NoctLogo";
import { useTheme } from "@/components/ThemeProvider";

const API_URL = process.env.NEXT_PUBLIC_API_URL || "http://localhost:3000";
const APP_URL = process.env.NEXT_PUBLIC_APP_URL || "http://localhost:5173";

export default function LoginPage() {
  const { theme, toggleTheme } = useTheme();
  const isDark = theme === "dark";

  const [tab, setTab] = useState("login");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [resetToken, setResetToken] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [showPass, setShowPass] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [info, setInfo] = useState("");

  async function handleSubmit(e) {
    e.preventDefault();
    setError("");
    setInfo("");
    setLoading(true);
    try {
      if (tab === "forgot") {
        const res = await fetch(`${API_URL}/api/auth/forgot`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ email }),
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || "Gagal memproses permintaan");
        setInfo(data.reset_token ? `Token reset: ${data.reset_token}` : data.message);
        if (data.reset_token) {
          setResetToken(data.reset_token);
          setTab("reset");
        }
        return;
      }

      if (tab === "reset") {
        const res = await fetch(`${API_URL}/api/auth/reset`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ token: resetToken, new_password: newPassword }),
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || "Gagal reset password");
        setInfo("Password berhasil diubah. Silakan masuk.");
        setTab("login");
        setPassword("");
        return;
      }

      const endpoint = tab === "register" ? "/api/auth/register" : "/api/auth/login";
      const body =
        tab === "register" ? { name, email, password } : { email, password };

      const res = await fetch(`${API_URL}${endpoint}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Autentikasi gagal");

      const sep = APP_URL.includes("?") ? "&" : "?";
      window.location.href = `${APP_URL}${sep}gh_token=${encodeURIComponent(data.token)}`;
    } catch (err) {
      setError(err.message || "Terjadi kesalahan");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div
      className="noct-grid-bg min-h-screen flex flex-col"
      style={{ color: "var(--text)" }}
    >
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
            <span>Beranda</span>
          </Link>
        </div>

        <button
          type="button"
          onClick={toggleTheme}
          aria-label="Ganti tema"
          className="noct-btn w-9 h-9 rounded-lg border flex items-center justify-center cursor-pointer"
          style={{
            background: "var(--surface)",
            borderColor: "var(--border)",
            color: "var(--text)",
          }}
        >
          {isDark ? <Sun size={15} /> : <Moon size={15} />}
        </button>
      </header>

      <main className="flex-1 flex items-center justify-center p-4 sm:p-8">
        <div
          className="noct-enter w-full max-w-[980px] rounded-2xl border overflow-hidden grid grid-cols-1 lg:grid-cols-12"
          style={{
            background: "var(--surface)",
            borderColor: "var(--border-strong)",
          }}
        >
          <section
            className="lg:col-span-7 p-6 sm:p-10 flex flex-col justify-between gap-7 lg:border-r"
            style={{ borderColor: "var(--border)" }}
          >
            <div className="flex flex-col gap-3.5">
              <div
                className="self-start inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full border text-[10px] font-mono uppercase tracking-wider"
                style={{
                  background: "var(--surface-alt)",
                  borderColor: "var(--border)",
                  color: "var(--text-muted)",
                }}
              >
                <Workflow size={12} />
                Otomasi Tanpa Ribet
              </div>
              <h1 className="text-2xl sm:text-[32px] font-semibold leading-[1.16]">
                Rangkai alur sekali, biarkan sistem yang bekerja.
              </h1>
              <p
                className="text-xs sm:text-sm leading-relaxed max-w-lg"
                style={{ color: "var(--text-muted)" }}
              >
                Dari webhook masuk, panggilan API, AI Agent BYOK, hingga logika cabang — semua berjalan rapi di mesin sendiri tanpa bergantung cloud.
              </p>
            </div>

            <div
              className="rounded-xl border p-4 sm:p-5 flex flex-col gap-3.5"
              style={{
                background: "var(--surface-alt)",
                borderColor: "var(--border)",
              }}
            >
              <div
                className="flex items-center justify-between text-[10px] font-mono uppercase tracking-wider"
                style={{ color: "var(--text-dim)" }}
              >
                <span>Contoh Alur</span>
                <span>3 Langkah</span>
              </div>

              <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
                <div
                  className="flex-1 min-w-0 rounded-xl border p-3 flex flex-col gap-1"
                  style={{
                    background: "var(--surface)",
                    borderColor: "var(--border)",
                  }}
                >
                  <span className="inline-flex items-center gap-1.5 text-xs font-medium">
                    <Zap size={13} style={{ color: "#f59e0b" }} />
                    Trigger
                  </span>
                  <span
                    className="text-[10px] font-mono truncate"
                    style={{ color: "var(--text-dim)" }}
                  >
                    Terima event webhook
                  </span>
                </div>

                <div
                  className="hidden sm:block w-4 h-px shrink-0"
                  style={{ background: "var(--border-strong)" }}
                />

                <div
                  className="flex-1 min-w-0 rounded-xl border p-3 flex flex-col gap-1"
                  style={{
                    background: "var(--surface)",
                    borderColor: "var(--border)",
                  }}
                >
                  <span className="inline-flex items-center gap-1.5 text-xs font-medium">
                    <Terminal size={13} style={{ color: "#22c55e" }} />
                    Eksekusi
                  </span>
                  <span
                    className="text-[10px] font-mono truncate"
                    style={{ color: "var(--text-dim)" }}
                  >
                    HTTP, AI, atau shell
                  </span>
                </div>

                <div
                  className="hidden sm:block w-4 h-px shrink-0"
                  style={{ background: "var(--border-strong)" }}
                />

                <div
                  className="flex-1 min-w-0 rounded-xl border p-3 flex flex-col gap-1"
                  style={{
                    background: "var(--surface)",
                    borderColor: "var(--border)",
                  }}
                >
                  <span className="inline-flex items-center gap-1.5 text-xs font-medium">
                    <GitBranch size={13} style={{ color: "var(--accent)" }} />
                    Percabangan
                  </span>
                  <span
                    className="text-[10px] font-mono truncate"
                    style={{ color: "var(--text-dim)" }}
                  >
                    True / false / error
                  </span>
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
              <div
                className="rounded-xl border p-3 flex flex-col gap-1"
                style={{
                  background: "var(--surface-alt)",
                  borderColor: "var(--border)",
                }}
              >
                <Server size={14} style={{ color: "var(--text-muted)" }} />
                <div className="font-medium mt-0.5">Cepat &amp; Lokal</div>
                <div className="text-[10px]" style={{ color: "var(--text-dim)" }}>
                  Ditenagai Rust Axum
                </div>
              </div>
              <div
                className="rounded-xl border p-3 flex flex-col gap-1"
                style={{
                  background: "var(--surface-alt)",
                  borderColor: "var(--border)",
                }}
              >
                <Database size={14} style={{ color: "var(--text-muted)" }} />
                <div className="font-medium mt-0.5">Data Utuh</div>
                <div className="text-[10px]" style={{ color: "var(--text-dim)" }}>
                  Tersimpan di SQLite
                </div>
              </div>
              <div
                className="rounded-xl border p-3 flex flex-col gap-1"
                style={{
                  background: "var(--surface-alt)",
                  borderColor: "var(--border)",
                }}
              >
                <ShieldCheck size={14} style={{ color: "var(--text-muted)" }} />
                <div className="font-medium mt-0.5">Akun Terpisah</div>
                <div className="text-[10px]" style={{ color: "var(--text-dim)" }}>
                  AES-256-GCM per user
                </div>
              </div>
            </div>
          </section>

          <section
            className="lg:col-span-5 p-6 sm:p-10 flex flex-col justify-center gap-5"
            style={{ background: "var(--surface-alt)" }}
          >
            <div>
              <h2 className="text-lg font-semibold">
                {tab === "login"
                  ? "Selamat datang kembali"
                  : tab === "register"
                    ? "Mulai ruang kerjamu"
                    : tab === "forgot"
                      ? "Lupa password"
                      : "Atur ulang password"}
              </h2>
              <p
                className="text-xs mt-1 leading-relaxed"
                style={{ color: "var(--text-muted)" }}
              >
                {tab === "login"
                  ? "Lanjutkan workflow dan pantau riwayat eksekusi terakhir."
                  : tab === "register"
                    ? "Buat akun lokal dalam hitungan detik untuk mulai merangkai node."
                    : tab === "forgot"
                      ? "Masukkan email terdaftar untuk mendapatkan token reset."
                      : "Isi token reset dan tentukan password baru kamu."}
              </p>
            </div>

            <div
              className="grid grid-cols-2 gap-1 p-1 rounded-xl border text-xs"
              style={{
                background: "var(--bg)",
                borderColor: "var(--border)",
              }}
            >
              <button
                type="button"
                onClick={() => {
                  setTab("login");
                  setError("");
                  setInfo("");
                }}
                className="noct-btn py-1.5 rounded-lg cursor-pointer font-medium"
                style={{
                  background: tab === "login" ? "var(--surface)" : "transparent",
                  color: tab === "login" ? "var(--text)" : "var(--text-muted)",
                }}
              >
                Masuk
              </button>
              <button
                type="button"
                onClick={() => {
                  setTab("register");
                  setError("");
                  setInfo("");
                }}
                className="noct-btn py-1.5 rounded-lg cursor-pointer font-medium"
                style={{
                  background: tab === "register" ? "var(--surface)" : "transparent",
                  color: tab === "register" ? "var(--text)" : "var(--text-muted)",
                }}
              >
                Daftar
              </button>
            </div>

            <form onSubmit={handleSubmit} className="flex flex-col gap-3.5 text-xs">
              {tab === "register" && (
                <div className="flex flex-col gap-1.5 noct-pop">
                  <span className="text-[11px] font-medium" style={{ color: "var(--text-muted)" }}>
                    Nama lengkap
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
                      placeholder="Nama kamu"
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
              )}

              {(tab === "login" || tab === "register" || tab === "forgot") && (
                <div className="flex flex-col gap-1.5">
                  <span className="text-[11px] font-medium" style={{ color: "var(--text-muted)" }}>
                    Email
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
                      placeholder="nama@email.com"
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
              )}

              {(tab === "login" || tab === "register") && (
                <div className="flex flex-col gap-1.5">
                  <span className="text-[11px] font-medium" style={{ color: "var(--text-muted)" }}>
                    Password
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
                      placeholder="Minimal 6 karakter"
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
              )}

              {tab === "reset" && (
                <div className="flex flex-col gap-3 noct-pop">
                  <input
                    value={resetToken}
                    onChange={(e) => setResetToken(e.target.value)}
                    placeholder="Token reset password"
                    required
                    className="w-full rounded-xl px-3 py-2.5 border font-mono outline-none"
                    style={{
                      background: "var(--bg)",
                      borderColor: "var(--border)",
                      color: "var(--text)",
                    }}
                  />
                  <input
                    type="password"
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    placeholder="Password baru (min. 6 karakter)"
                    required
                    className="w-full rounded-xl px-3 py-2.5 border outline-none"
                    style={{
                      background: "var(--bg)",
                      borderColor: "var(--border)",
                      color: "var(--text)",
                    }}
                  />
                </div>
              )}

              {error && (
                <div
                  className="flex items-center gap-2 px-3 py-2 rounded-lg border text-rose-400 text-[11px]"
                  style={{
                    background: "rgba(244,63,94,0.08)",
                    borderColor: "rgba(244,63,94,0.25)",
                  }}
                >
                  <AlertCircle size={13} className="shrink-0" />
                  <span>{error}</span>
                </div>
              )}

              {info && (
                <div
                  className="p-2.5 rounded-lg border text-[11px] font-mono break-all"
                  style={{
                    background: "var(--bg)",
                    borderColor: "var(--border)",
                  }}
                >
                  {info}
                </div>
              )}

              <button
                type="submit"
                disabled={loading}
                className="noct-btn mt-1 py-2.5 rounded-xl font-semibold cursor-pointer disabled:opacity-50"
                style={{
                  background: "var(--accent)",
                  color: "var(--accent-text)",
                }}
              >
                {loading
                  ? "Memproses..."
                  : tab === "login"
                    ? "Masuk ke NoctFlow"
                    : tab === "register"
                      ? "Buat Akun"
                      : tab === "forgot"
                        ? "Kirim Token Reset"
                        : "Simpan Password Baru"}
              </button>

              {(tab === "login" || tab === "register") && (
                <a
                  href={`${API_URL}/api/auth/github`}
                  className="noct-btn py-2.5 rounded-xl border text-center text-xs font-semibold flex items-center justify-center gap-2"
                  style={{
                    background: "var(--surface)",
                    color: "var(--text)",
                    borderColor: "var(--border)",
                  }}
                >
                  <svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
                    <path d="M12 2C6.477 2 2 6.484 2 12.017c0 4.425 2.865 8.18 6.839 9.504.5.092.682-.217.682-.483 0-.237-.008-.868-.013-1.703-2.782.605-3.369-1.343-3.369-1.343-.454-1.158-1.11-1.466-1.11-1.466-.908-.62.069-.608.069-.608 1.003.07 1.53 1.032 1.53 1.032.892 1.53 2.341 1.088 2.91.832.092-.647.35-1.088.636-1.338-2.22-.253-4.555-1.113-4.555-4.951 0-1.093.39-1.988 1.029-2.688-.103-.253-.446-1.272.098-2.65 0 0 .84-.27 2.75 1.026A9.564 9.564 0 0 1 12 6.844a9.59 9.59 0 0 1 2.504.337c1.909-1.296 2.747-1.027 2.747-1.027.546 1.379.202 2.398.1 2.651.64.7 1.028 1.595 1.028 2.688 0 3.848-2.339 4.695-4.566 4.943.359.309.678.92.678 1.855 0 1.338-.012 2.419-.012 2.747 0 .268.18.58.688.482A10.019 10.019 0 0 0 22 12.017C22 6.484 17.522 2 12 2z" />
                  </svg>
                  Masuk dengan GitHub
                </a>
              )}
            </form>

            <div
              className="flex items-center justify-between text-[11px] pt-2 border-t"
              style={{
                color: "var(--text-muted)",
                borderColor: "var(--border)",
              }}
            >
              {tab === "login" ? (
                <>
                  <button
                    type="button"
                    onClick={() => {
                      setTab("forgot");
                      setError("");
                    }}
                    className="hover:underline cursor-pointer"
                  >
                    Lupa password?
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setTab("reset");
                      setError("");
                    }}
                    className="hover:underline cursor-pointer"
                  >
                    Punya token reset?
                  </button>
                </>
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    setTab("login");
                    setError("");
                  }}
                  className="hover:underline cursor-pointer"
                >
                  Kembali ke masuk
                </button>
              )}
            </div>
          </section>
        </div>
      </main>
    </div>
  );
}
