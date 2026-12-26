"use client";

import { Fragment, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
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
import { MeshBackground } from "@/components/MeshBackground";

import { useTheme } from "@/components/ThemeProvider";
import { useLang } from "@/components/LanguageProvider";
import { LanguageSwitcher } from "@/components/LanguageSwitcher";

const API_URL = process.env.NEXT_PUBLIC_API_URL || "http://localhost:3000";
const APP_URL = process.env.NEXT_PUBLIC_APP_URL || "http://localhost:5173";

export default function LoginPage() {
  const router = useRouter();
  const { theme, toggleTheme } = useTheme();
  const { lang, t } = useLang();
  const l = t.login;
  const isDark = theme === "dark";

  const [tab, setTab] = useState("login");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPass, setShowPass] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [activeStep, setActiveStep] = useState(0);
  const [stepLocked, setStepLocked] = useState(false);
  const [gridPos, setGridPos] = useState({ x: 50, y: 50, active: false });

  const flowSteps = [
    { id: 0, icon: Zap, title: l.step1Title, desc: l.step1Desc },
    { id: 1, icon: Terminal, title: l.step2Title, desc: l.step2Desc },
    { id: 2, icon: GitBranch, title: l.step3Title, desc: l.step3Desc },
  ];
  const currentStep = flowSteps[activeStep];
  const CurrentIcon = currentStep.icon;

  useEffect(() => {
    let active = true;
    fetch(`${API_URL}/api/auth/setup-status`)
      .then((res) => res.json())
      .then((data) => {
        if (active && data?.needs_setup) router.replace("/setup");
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [router]);

  useEffect(() => {
    if (stepLocked) return;
    const timer = setInterval(() => {
      setActiveStep((prev) => (prev + 1) % 3);
    }, 2600);
    return () => clearInterval(timer);
  }, [stepLocked]);

  async function handleSubmit(e) {
    e.preventDefault();
    setError("");
    setLoading(true);
    try {
      const endpoint =
        tab === "register" ? "/api/auth/register" : "/api/auth/login";
      const body =
        tab === "register" ? { name, email, password } : { email, password };

      const res = await fetch(`${API_URL}${endpoint}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || l.errAuth);

      const sep = APP_URL.includes("?") ? "&" : "?";
      window.location.href = `${APP_URL}${sep}gh_token=${encodeURIComponent(data.token)}&lang=${encodeURIComponent(lang)}`;
    } catch (err) {
      setError(err.message || l.errGeneric);
    } finally {
      setLoading(false);
    }
  }

  return (
    <div
      className="min-h-screen flex flex-col"
      style={{ color: "var(--text)" }}
    >
      <MeshBackground />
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

      <main
        className="relative flex-1 flex items-center justify-center p-4 sm:p-8 overflow-hidden"
        onMouseMove={(e) => {
          const rect = e.currentTarget.getBoundingClientRect();
          setGridPos({
            x: e.clientX - rect.left,
            y: e.clientY - rect.top,
            active: true,
          });
        }}
        onMouseLeave={() => setGridPos((prev) => ({ ...prev, active: false }))}
      >
        <div
          className="pointer-events-none absolute inset-0"
          style={{
            backgroundImage:
              "linear-gradient(to right, var(--border) 1px, transparent 1px), linear-gradient(to bottom, var(--border) 1px, transparent 1px)",
            backgroundSize: "36px 36px",
            opacity: 0.9,
          }}
        />

        <div
          className="relative z-10 noct-enter w-full max-w-[980px] rounded-2xl border overflow-hidden grid grid-cols-1 lg:grid-cols-12"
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
                {l.badge}
              </div>
              <h1 className="text-2xl sm:text-[32px] font-semibold leading-[1.16]">
                {l.heroTitle}
              </h1>
              <p
                className="text-xs sm:text-sm leading-relaxed max-w-lg"
                style={{ color: "var(--text-muted)" }}
              >
                {l.heroDesc}
              </p>
            </div>

            <div
              className="rounded-xl border p-4 sm:p-5 flex flex-col gap-3.5"
              style={{
                background: "var(--surface-alt)",
                borderColor: "var(--border)",
              }}
              onMouseLeave={() => setStepLocked(false)}
            >
              <div
                className="flex items-center justify-between text-[10px] font-mono uppercase tracking-wider"
                style={{ color: "var(--text-dim)" }}
              >
                <span>{l.contohAlur}</span>
                <span>{l.tigaLangkah}</span>
              </div>

              <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
                {flowSteps.map((step, idx) => {
                  const Icon = step.icon;
                  const isActive = activeStep === step.id;
                  const isPassed = activeStep > step.id;
                  return (
                    <Fragment key={step.id}>
                      <button
                        type="button"
                        onClick={() => {
                          setActiveStep(step.id);
                          setStepLocked(true);
                        }}
                        onMouseEnter={() => {
                          setActiveStep(step.id);
                          setStepLocked(true);
                        }}
                        className="flex-1 min-w-0 rounded-xl border p-3 flex flex-col gap-1 text-left cursor-pointer transition-all duration-200"
                        style={{
                          background: isActive ? "var(--surface-hover)" : "var(--surface)",
                          borderColor: isActive ? "var(--accent)" : "var(--border)",
                          transform: isActive ? "translateY(-1px)" : "translateY(0)",
                        }}
                      >
                        <span className="inline-flex items-center gap-1.5 text-xs font-medium">
                          <Icon
                            size={13}
                            style={{
                              color: isActive ? "var(--accent)" : "var(--text-muted)",
                              transition: "color 200ms ease",
                            }}
                          />
                          <span>{step.title}</span>
                        </span>
                        <span
                          className="text-[10px] font-mono truncate"
                          style={{
                            color: isActive ? "var(--text-muted)" : "var(--text-dim)",
                          }}
                        >
                          {step.desc}
                        </span>
                      </button>

                      {idx < flowSteps.length - 1 && (
                        <div
                          className="hidden sm:block w-5 h-px shrink-0 transition-colors duration-200"
                          style={{
                            background: isPassed ? "var(--accent)" : "var(--border-strong)",
                          }}
                        />
                      )}
                    </Fragment>
                  );
                })}
              </div>

              <div
                key={currentStep.id}
                className="noct-panel-swap rounded-lg border px-3 py-2.5 flex items-start gap-2.5"
                style={{
                  background: "var(--surface)",
                  borderColor: "var(--border)",
                }}
              >
                <span
                  className="w-6 h-6 rounded-md border flex items-center justify-center shrink-0 mt-0.5"
                  style={{
                    background: "var(--surface-alt)",
                    borderColor: "var(--border)",
                    color: "var(--accent)",
                  }}
                >
                  <CurrentIcon size={12} />
                </span>
                <div className="flex flex-col gap-0.5 min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="text-[11px] font-semibold">
                      {currentStep.title}
                    </span>
                    <span
                      className="text-[10px] font-mono"
                      style={{ color: "var(--accent)" }}
                    >
                      0{currentStep.id + 1}/03
                    </span>
                  </div>
                  <p
                    className="text-[11px] leading-relaxed"
                    style={{ color: "var(--text-muted)" }}
                  >
                    {currentStep.desc}
                  </p>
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
                <div className="font-medium mt-0.5">{l.feat1Title}</div>
                <div
                  className="text-[10px]"
                  style={{ color: "var(--text-dim)" }}
                >
                  {l.feat1Desc}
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
                <div className="font-medium mt-0.5">{l.feat2Title}</div>
                <div
                  className="text-[10px]"
                  style={{ color: "var(--text-dim)" }}
                >
                  {l.feat2Desc}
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
                <div className="font-medium mt-0.5">{l.feat3Title}</div>
                <div
                  className="text-[10px]"
                  style={{ color: "var(--text-dim)" }}
                >
                  {l.feat3Desc}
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
                {tab === "login" ? l.titleLogin : l.titleRegister}
              </h2>
              <p
                className="text-xs mt-1 leading-relaxed"
                style={{ color: "var(--text-muted)" }}
              >
                {tab === "login" ? l.descLogin : l.descRegister}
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
                }}
                className="noct-btn py-1.5 rounded-lg cursor-pointer font-medium"
                style={{
                  background:
                    tab === "login" ? "var(--surface)" : "transparent",
                  color: tab === "login" ? "var(--text)" : "var(--text-muted)",
                }}
              >
                {l.tabLogin}
              </button>
              <button
                type="button"
                onClick={() => {
                  setTab("register");
                  setError("");
                }}
                className="noct-btn py-1.5 rounded-lg cursor-pointer font-medium"
                style={{
                  background:
                    tab === "register" ? "var(--surface)" : "transparent",
                  color:
                    tab === "register" ? "var(--text)" : "var(--text-muted)",
                }}
              >
                {l.tabRegister}
              </button>
            </div>

            <form
              onSubmit={handleSubmit}
              className="flex flex-col gap-3.5 text-xs"
            >
              {tab === "register" && (
                <div className="flex flex-col gap-1.5 noct-pop">
                  <span
                    className="text-[11px] font-medium"
                    style={{ color: "var(--text-muted)" }}
                  >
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
              )}

              <div className="flex flex-col gap-1.5">
                <span
                  className="text-[11px] font-medium"
                  style={{ color: "var(--text-muted)" }}
                >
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
                <span
                  className="text-[11px] font-medium"
                  style={{ color: "var(--text-muted)" }}
                >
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
                className="noct-btn mt-1 py-2.5 rounded-xl font-semibold cursor-pointer disabled:opacity-50"
                style={{
                  background: "var(--accent)",
                  color: "var(--accent-text)",
                }}
              >
                {loading
                  ? l.loading
                  : tab === "login"
                    ? l.btnLogin
                    : l.btnRegister}
              </button>

              <a
                href={`${API_URL}/api/auth/github`}
                className="noct-btn py-2.5 rounded-xl border text-center text-xs font-semibold flex items-center justify-center gap-2"
                style={{
                  background: "var(--surface)",
                  color: "var(--text)",
                  borderColor: "var(--border)",
                }}
              >
                <svg
                  width="14"
                  height="14"
                  viewBox="0 0 24 24"
                  fill="currentColor"
                  aria-hidden="true"
                >
                  <path d="M12 2C6.477 2 2 6.484 2 12.017c0 4.425 2.865 8.18 6.839 9.504.5.092.682-.217.682-.483 0-.237-.008-.868-.013-1.703-2.782.605-3.369-1.343-3.369-1.343-.454-1.158-1.11-1.466-1.11-1.466-.908-.62.069-.608.069-.608 1.003.07 1.53 1.032 1.53 1.032.892 1.53 2.341 1.088 2.91.832.092-.647.35-1.088.636-1.338-2.22-.253-4.555-1.113-4.555-4.951 0-1.093.39-1.988 1.029-2.688-.103-.253-.446-1.272.098-2.65 0 0 .84-.27 2.75 1.026A9.564 9.564 0 0 1 12 6.844a9.59 9.59 0 0 1 2.504.337c1.909-1.296 2.747-1.027 2.747-1.027.546 1.379.202 2.398.1 2.651.64.7 1.028 1.595 1.028 2.688 0 3.848-2.339 4.695-4.566 4.943.359.309.678.92.678 1.855 0 1.338-.012 2.419-.012 2.747 0 .268.18.58.688.482A10.019 10.019 0 0 0 22 12.017C22 6.484 17.522 2 12 2z" />
                </svg>
                {l.github}
              </a>
                          <div className="flex items-center gap-3 my-0.5">
                <div className="flex-1 h-px" style={{ background: "var(--border)" }} />
                <span className="text-[10px] font-mono uppercase tracking-wider" style={{ color: "var(--text-dim)" }}>
                  ATAU
                </span>
                <div className="flex-1 h-px" style={{ background: "var(--border)" }} />
              </div>

              <a
                href={`${API_URL}/api/auth/google`}
                className="noct-btn py-2.5 rounded-xl border text-center text-xs font-semibold flex items-center justify-center gap-2"
                style={{
                  background: "var(--surface)",
                  color: "var(--text)",
                  borderColor: "var(--border)",
                }}
              >
                <svg width="14" height="14" viewBox="0 0 24 24" aria-hidden="true">
                  <path fill="#EA4335" d="M12 10.2v3.9h5.5c-.2 1.2-1.4 3.6-5.5 3.6-3.3 0-6-2.7-6-6s2.7-6 6-6c1.9 0 3.1.8 3.9 1.5l2.6-2.5C16.8 3.1 14.6 2.2 12 2.2 6.6 2.2 2.2 6.6 2.2 12S6.6 21.8 12 21.8c6.9 0 9.6-4.8 9.6-7.3 0-.5-.1-.9-.1-1.3H12z" />
                </svg>
                Masuk dengan Google
              </a>

              <div className="flex items-center justify-between pt-1 text-[11px]" style={{ color: "var(--text-muted)" }}>
                <Link href="/forgot-password" className="hover:underline">Lupa password?</Link>
                <Link href="/reset-password" className="hover:underline">Punya token reset?</Link>
              </div>
            </form>
          </section>
        </div>
            </main>
      <footer className="relative z-10 py-4 text-center text-[11px]" style={{ color: "var(--text-dim)" }}>
        Dibangun untuk alur kerja yang tenang, cepat, dan sepenuhnya dalam kendalimu.
      </footer>
    </div>
  );
}
