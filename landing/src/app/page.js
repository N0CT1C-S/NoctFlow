import Link from "next/link";
import {
  ArrowRight,
  Workflow,
  Clock,
  Activity,
  KeyRound,
  Cpu,
  Webhook,
  Download,
  GitBranch,
  ShieldCheck,
  Lock,
  Terminal,
  Gauge,
  Server,
} from "lucide-react";
import { Navbar } from "@/components/Navbar";
import { Footer } from "@/components/Footer";
import { WorkflowPreview } from "@/components/WorkflowPreview";
import { ArchitectureStrip } from "@/components/ArchitectureStrip";
import { ScenarioShowcase } from "@/components/ScenarioShowcase";
import { BenchmarkDashboard } from "@/components/BenchmarkDashboard";
import { FaqAccordion } from "@/components/FaqAccordion";
import { ScrollReveal } from "@/components/ScrollReveal";

const FEATURES = [
  {
    title: "Visual Node Editor XYFlow",
    desc: "Rangkai trigger, request HTTP, kondisi, wait, set JSON, hingga agent AI di kanvas interaktif dengan badge error otomatis per node.",
    icon: Workflow,
    span: "md:col-span-2",
    tag: "Svelte 5 + XYFlow",
  },
  {
    title: "Cron & Interval Scheduler",
    desc: "Jalankan workflow otomatis dengan ekspresi cron UTC atau interval detik langsung dari runtime Tokio di backend.",
    icon: Clock,
    span: "md:col-span-1",
    tag: "Tokio async",
  },
  {
    title: "Live Logs & Execution Replay",
    desc: "Auto-poll log tiap 2 detik terisolasi per user, riwayat SQLite lengkap, dan replay eksekusi dalam satu klik.",
    icon: Activity,
    span: "md:col-span-1",
    tag: "Real-time",
  },
  {
    title: "Credentials AES-256-GCM",
    desc: "Referensikan secret via {{ $env.NAMA }} tanpa pernah menyimpan API key mentah di file workflow atau log eksekusi.",
    icon: KeyRound,
    span: "md:col-span-2",
    tag: "Random 12-byte nonce",
  },
  {
    title: "AI Agent & Workflow Builder BYOK",
    desc: "Format OpenAI-compatible untuk OpenAI, Groq, OpenRouter, DeepSeek, atau Ollama lokal. Bangun node & edge langsung dari instruksi teks.",
    icon: Cpu,
    span: "md:col-span-2",
    tag: "BYOK",
  },
  {
    title: "Webhook & Notifikasi Telegram / Discord",
    desc: "Endpoint dinamis /api/hooks/:path dengan pengiriman notifikasi langsung ke Discord Webhook atau Telegram Bot API.",
    icon: Webhook,
    span: "md:col-span-1",
    tag: "Integrasi",
  },
  {
    title: "Export / Import JSON & GitHub Sync",
    desc: "Cadangkan alur ke file JSON lokal, impor kembali ke kanvas, atau sinkronkan langsung ke repository GitHub milikmu.",
    icon: Download,
    span: "md:col-span-1",
    tag: "Portabel",
  },
  {
    title: "Fallback On-Error Branch",
    desc: "Ketika retry habis, arahkan eksekusi ke handle output error khusus menuju node alert atau penanganan cadangan.",
    icon: GitBranch,
    span: "md:col-span-2",
    tag: "Resilient",
  },
];

const SECURITY_POINTS = [
  {
    title: "AES-256-GCM Random Nonce",
    desc: "Setiap credential dan GitHub token dienkripsi dengan nonce 12 byte acak per baris dari OsRng dan key wajib dari ENCRYPTION_KEY di produksi.",
    icon: Lock,
  },
  {
    title: "Proteksi SSRF & Batas Body",
    desc: "Node HTTP, Discord, dan AI Agent memblokir IP privat, loopback, serta metadata cloud kecuali diizinkan lewat ALLOW_LOCAL_REQUESTS=true. Respons dibatasi 1 MB.",
    icon: ShieldCheck,
  },
  {
    title: "Isolasi Live Logs per User",
    desc: "Buffer live logs dipisah berdasarkan user_id dengan autentikasi wajib dan redaction otomatis untuk token Bearer, sk-, ghp_, dan secret terdekripsi.",
    icon: Server,
  },
  {
    title: "Rate Limiting & Sandboxing Shell",
    desc: "Endpoint autentikasi, webhook, dan bug report dilindungi rate limiter. Node Shell nonaktif secara default dan menjalankan env_clear() saat diaktifkan.",
    icon: Terminal,
  },
];

export default function HomePage() {
  return (
    <div className="min-h-screen flex flex-col">
      <Navbar />

      <main className="flex-1">
        <section className="noct-grid-bg border-b" style={{ borderColor: "var(--border)" }}>
          <div className="max-w-6xl mx-auto px-5 sm:px-8 pt-16 pb-16 sm:pt-24 sm:pb-20 flex flex-col gap-10">
            <div className="max-w-3xl flex flex-col gap-5 noct-enter">
              <span
                className="self-start inline-flex items-center gap-2 px-3 py-1 rounded-full border text-[11px] font-mono uppercase tracking-wider"
                style={{
                  background: "var(--surface)",
                  borderColor: "var(--border-strong)",
                  color: "var(--text-muted)",
                }}
              >
                <Gauge size={12} style={{ color: "var(--accent)" }} />
                Rust Axum · SQLite · Self-Hosted
              </span>

              <h1 className="text-3xl sm:text-5xl font-bold leading-[1.08] tracking-tight">
                Automasi workflow lebih cepat dan tenang dengan Rust.
              </h1>

              <p
                className="text-sm sm:text-base leading-relaxed max-w-2xl"
                style={{ color: "var(--text-muted)" }}
              >
                Rangkai alur node-based dari webhook, HTTP, AI Agent BYOK, hingga notifikasi Telegram dan Discord dalam satu binary ringan tanpa ketergantungan cloud pihak ketiga.
              </p>

              <div className="flex flex-wrap items-center gap-3 pt-1">
                <Link
                  href="/login"
                  className="noct-btn inline-flex items-center gap-2 px-5 py-2.5 rounded-lg text-sm font-semibold"
                  style={{
                    background: "var(--accent)",
                    color: "var(--accent-text)",
                  }}
                >
                  <span>Mulai Sekarang</span>
                  <ArrowRight size={15} />
                </Link>
                <a
                  href="#fitur"
                  className="noct-btn inline-flex items-center gap-2 px-5 py-2.5 rounded-lg border text-sm font-medium"
                  style={{
                    background: "var(--surface)",
                    borderColor: "var(--border-strong)",
                    color: "var(--text)",
                  }}
                >
                  Lihat Fitur
                </a>
              </div>
            </div>

            <div className="noct-enter-delay-1">
              <WorkflowPreview />
            </div>
          </div>
        </section>

        <section className="max-w-6xl mx-auto px-5 sm:px-8 pt-16">
          <ScrollReveal>
            <ArchitectureStrip />
          </ScrollReveal>
        </section>

        <section id="fitur" className="max-w-6xl mx-auto px-5 sm:px-8 pt-20">
          <ScrollReveal>
            <div className="max-w-2xl mb-10 flex flex-col gap-2">
              <span
                className="text-[11px] font-mono uppercase tracking-widest"
                style={{ color: "var(--accent)" }}
              >
                Fitur Inti
              </span>
              <h2 className="text-2xl sm:text-3xl font-semibold">
                Dirancang untuk reliabilitas, bukan gimik.
              </h2>
              <p className="text-sm leading-relaxed" style={{ color: "var(--text-muted)" }}>
                Setiap fitur langsung berjalan di backend Rust Axum dengan penyimpanan SQLite lokal dan editor Svelte 5 yang responsif.
              </p>
            </div>
          </ScrollReveal>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {FEATURES.map((item, idx) => {
              const Icon = item.icon;
              return (
                <ScrollReveal
                  key={item.title}
                  className={item.span}
                  delay={Math.min(idx * 45, 220)}
                >
                  <article
                    className="noct-card h-full rounded-2xl border p-5 sm:p-6 flex flex-col justify-between gap-4"
                    style={{
                      background: "var(--surface)",
                      borderColor: "var(--border)",
                    }}
                  >
                    <div className="flex items-start justify-between gap-3">
                      <span
                        className="w-9 h-9 rounded-lg border flex items-center justify-center shrink-0"
                        style={{
                          background: "var(--surface-alt)",
                          borderColor: "var(--border)",
                          color: "var(--text)",
                        }}
                      >
                        <Icon size={17} />
                      </span>
                      <span
                        className="text-[10px] font-mono px-2 py-0.5 rounded border"
                        style={{
                          background: "var(--surface-alt)",
                          borderColor: "var(--border)",
                          color: "var(--text-dim)",
                        }}
                      >
                        {item.tag}
                      </span>
                    </div>

                    <div className="flex flex-col gap-1.5">
                      <h3 className="text-base font-semibold">{item.title}</h3>
                      <p
                        className="text-xs sm:text-sm leading-relaxed"
                        style={{ color: "var(--text-muted)" }}
                      >
                        {item.desc}
                      </p>
                    </div>
                  </article>
                </ScrollReveal>
              );
            })}
          </div>
        </section>

        <section className="max-w-6xl mx-auto px-5 sm:px-8 pt-20">
          <ScrollReveal>
            <ScenarioShowcase />
          </ScrollReveal>
        </section>

        <section id="benchmark" className="max-w-6xl mx-auto px-5 sm:px-8 pt-20 flex flex-col gap-6">
          <ScrollReveal>
            <BenchmarkDashboard />
          </ScrollReveal>

          <ScrollReveal delay={80}>
            <div
              id="keamanan"
              className="rounded-2xl border p-6 sm:p-7 flex flex-col gap-5"
              style={{
                background: "var(--surface)",
                borderColor: "var(--border)",
              }}
            >
              <div className="flex flex-col gap-2">
                <span
                  className="text-[11px] font-mono uppercase tracking-widest"
                  style={{ color: "var(--accent)" }}
                >
                  Keamanan Berlapis
                </span>
                <h2 className="text-xl sm:text-2xl font-semibold">
                  Hardened dari crypto sampai eksekusi node.
                </h2>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                {SECURITY_POINTS.map((pt) => {
                  const Icon = pt.icon;
                  return (
                    <div
                      key={pt.title}
                      className="noct-card rounded-xl border p-4 flex items-start gap-3"
                      style={{
                        background: "var(--surface-alt)",
                        borderColor: "var(--border)",
                      }}
                    >
                      <span
                        className="w-8 h-8 rounded-lg border flex items-center justify-center shrink-0 mt-0.5"
                        style={{
                          background: "var(--surface)",
                          borderColor: "var(--border)",
                          color: "var(--accent)",
                        }}
                      >
                        <Icon size={15} />
                      </span>
                      <div className="flex flex-col gap-1 min-w-0">
                        <h3 className="text-sm font-semibold">{pt.title}</h3>
                        <p
                          className="text-xs leading-relaxed"
                          style={{ color: "var(--text-muted)" }}
                        >
                          {pt.desc}
                        </p>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </ScrollReveal>
        </section>

        <section id="faq" className="max-w-6xl mx-auto px-5 sm:px-8 pt-20 pb-8">
          <ScrollReveal>
            <FaqAccordion />
          </ScrollReveal>
        </section>
      </main>

      <Footer />
    </div>
  );
}
