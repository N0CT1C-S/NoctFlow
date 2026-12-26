import Image from "next/image";
import Link from "next/link";
import { ArrowRight, Cpu, Layers, Terminal, Zap } from "lucide-react";
import { Navbar } from "@/components/Navbar";

const workflowNodes = [
  { id: "01", title: "Webhook Trigger", meta: "POST /hooks/order", time: "0.08 ms" },
  { id: "02", title: "JSON Transform", meta: "serde · zero-copy", time: "0.14 ms" },
  { id: "03", title: "Postgres Insert", meta: "pool: 16 conns", time: "1.12 ms" },
  { id: "04", title: "Notify Slack", meta: "async dispatch", time: "0.21 ms" },
];

const benchmarks = [
  { label: "Cold Start", noctflow: "18 ms", node: "1,420 ms", ratio: "78× lebih cepat", width: "w-[8%]" },
  { label: "Idle Memory", noctflow: "14 MB", node: "218 MB", ratio: "15× lebih hemat", width: "w-[12%]" },
  { label: "Workflow Throughput", noctflow: "14,200 req/s", node: "1,850 req/s", ratio: "7.6× lebih tinggi", width: "w-[92%]" },
];

const features = [
  {
    icon: Cpu,
    title: "Single Binary",
    description:
      "Satu executable tanpa runtime Node.js, tanpa node_modules, dan siap jalan di VPS 512 MB.",
    tag: "cargo build --release",
    span: "md:col-span-2",
  },
  {
    icon: Zap,
    title: "Sub-ms Routing",
    description:
      "Eksekusi node paralel di atas async runtime Rust dengan alokasi memori minimal.",
    tag: "tokio",
    span: "md:col-span-1",
  },
  {
    icon: Terminal,
    title: "Observability Jelas",
    description:
      "Setiap langkah eksekusi tercatat lengkap dengan durasi per node dan payload trace yang rapi.",
    tag: "trace_id",
    span: "md:col-span-1",
  },
  {
    icon: Layers,
    title: "Kompatibel dengan Pola n8n",
    description:
      "Struktur trigger, filter, transform, dan HTTP node yang langsung familier bagi tim engineering.",
    tag: "workflow.json",
    span: "md:col-span-2",
  },
];

export default function HomePage() {
  return (
    <div className="min-h-screen bg-[var(--bg)] text-[var(--fg)]">
      <Navbar />

      <main>
        {/* Hero */}
        <section className="mx-auto max-w-6xl px-6 pb-20 pt-20 md:pb-28 md:pt-28">
          <div className="max-w-3xl">
            <div className="inline-flex items-center gap-2 rounded-full border border-[var(--border)] bg-[var(--surface)] px-3 py-1 font-mono text-xs text-[var(--muted)]">
              <span className="h-1.5 w-1.5 rounded-full bg-[#D95F2B]" />
              Built in Rust · Self-hosted workflow engine
            </div>

            <h1 className="mt-6 font-heading text-4xl font-semibold tracking-tight text-[var(--fg)] sm:text-5xl md:text-6xl md:leading-[1.08]">
              Otomasi workflow tanpa beban runtime berat.
            </h1>

            <p className="mt-5 max-w-xl text-base leading-relaxed text-[var(--muted)] md:text-lg">
              NoctFlow menghadirkan alur kerja node-based seperti n8n yang dikompilasi
              penuh ke Rust — start instan, konsumsi memori kecil, dan stabil di beban tinggi.
            </p>

            <div className="mt-8 flex flex-wrap items-center gap-3">
              <Link
                href="/setup"
                className="inline-flex h-11 items-center gap-2 rounded-md bg-[#D95F2B] px-5 text-sm font-medium text-white transition-opacity hover:opacity-90 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#D95F2B] focus-visible:ring-offset-2 focus-visible:ring-offset-[var(--bg)]"
              >
                Mulai Setup
                <ArrowRight className="h-4 w-4" />
              </Link>
              <a
                href="#benchmark"
                className="inline-flex h-11 items-center rounded-md border border-[var(--border)] bg-[var(--surface)] px-5 text-sm font-medium text-[var(--fg)] transition-colors hover:border-[#64748B]/50 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#D95F2B]"
              >
                Lihat Benchmark
              </a>
            </div>
          </div>

          {/* Workflow Pipeline Preview */}
          <div className="mt-16 rounded-xl border border-[var(--border)] bg-[var(--surface)] p-5 md:p-7">
            <div className="mb-5 flex items-center justify-between border-b border-[var(--border)] pb-4">
              <div className="flex items-center gap-3 font-mono text-xs text-[var(--muted)]">
                <span className="h-2 w-2 rounded-full bg-[#D95F2B]" />
                <span>orders-pipeline.flow</span>
              </div>
              <span className="font-mono text-xs tabular-nums text-[var(--muted)]">
                total: 1.55 ms
              </span>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
              {workflowNodes.map((node, index) => (
                <div
                  key={node.id}
                  className="group relative rounded-lg border border-[var(--border)] bg-[var(--bg)] p-4 transition-colors hover:border-[#D95F2B]/50"
                >
                  <div className="flex items-center justify-between font-mono text-[11px] text-[var(--muted)]">
                    <span>NODE {node.id}</span>
                    <span className="tabular-nums text-[#D95F2B]">{node.time}</span>
                  </div>
                  <p className="mt-3 font-heading text-sm font-semibold text-[var(--fg)]">
                    {node.title}
                  </p>
                  <p className="mt-1 font-mono text-xs text-[var(--muted)]">{node.meta}</p>
                  {index < workflowNodes.length - 1 && (
                    <span
                      aria-hidden="true"
                      className="hidden h-px w-3 bg-[var(--border)] lg:absolute lg:-right-3 lg:top-1/2 lg:block"
                    />
                  )}
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* Benchmark */}
        <section
          id="benchmark"
          className="border-t border-[var(--border)] bg-[var(--surface)]/50"
        >
          <div className="mx-auto max-w-6xl px-6 py-20 md:py-24">
            <div className="max-w-xl">
              <p className="font-mono text-xs uppercase tracking-wider text-[#D95F2B]">
                Benchmark
              </p>
              <h2 className="mt-3 font-heading text-3xl font-semibold tracking-tight md:text-4xl">
                Dirancang untuk efisiensi nyata.
              </h2>
              <p className="mt-3 text-sm leading-relaxed text-[var(--muted)] md:text-base">
                Perbandingan ringkas pada beban workflow HTTP → JSON transform → DB insert.
              </p>
            </div>

            <div className="mt-10 grid grid-cols-1 gap-4 md:grid-cols-3">
              {benchmarks.map((item) => (
                <div
                  key={item.label}
                  className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-6"
                >
                  <p className="text-xs font-medium text-[var(--muted)]">{item.label}</p>
                  <p className="mt-3 font-mono text-2xl font-semibold tabular-nums text-[var(--fg)]">
                    {item.noctflow}
                  </p>
                  <p className="mt-1 font-mono text-xs tabular-nums text-[var(--muted)]">
                    vs runtime JS: {item.node}
                  </p>

                  <div className="mt-5 h-1.5 w-full overflow-hidden rounded-full bg-[var(--bg)]">
                    <div className={`h-full rounded-full bg-[#D95F2B] ${item.width}`} />
                  </div>
                  <p className="mt-2 font-mono text-xs text-[#D95F2B]">{item.ratio}</p>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* Architecture Bento */}
        <section id="architecture" className="mx-auto max-w-6xl px-6 py-20 md:py-24">
          <div className="max-w-xl">
            <p className="font-mono text-xs uppercase tracking-wider text-[#D95F2B]">
              Arsitektur
            </p>
            <h2 className="mt-3 font-heading text-3xl font-semibold tracking-tight md:text-4xl">
              Minimalis di permukaan, serius di dalam.
            </h2>
          </div>

          <div className="mt-10 grid grid-cols-1 gap-4 md:grid-cols-3">
            {features.map((feature) => {
              const Icon = feature.icon;
              return (
                <div
                  key={feature.title}
                  className={`${feature.span} flex flex-col justify-between rounded-xl border border-[var(--border)] bg-[var(--surface)] p-6 transition-colors hover:border-[#64748B]/40`}
                >
                  <div>
                    <div className="inline-flex h-9 w-9 items-center justify-center rounded-md border border-[var(--border)] bg-[var(--bg)] text-[var(--fg)]">
                      <Icon className="h-4 w-4" />
                    </div>
                    <h3 className="mt-5 font-heading text-lg font-semibold tracking-tight">
                      {feature.title}
                    </h3>
                    <p className="mt-2 max-w-lg text-sm leading-relaxed text-[var(--muted)]">
                      {feature.description}
                    </p>
                  </div>
                  <p className="mt-6 font-mono text-xs text-[var(--muted)]">{feature.tag}</p>
                </div>
              );
            })}
          </div>
        </section>
      </main>

      {/* Footer */}
      <footer className="border-t border-[var(--border)]">
        <div className="mx-auto flex max-w-6xl flex-col items-start justify-between gap-4 px-6 py-8 sm:flex-row sm:items-center">
          <div className="flex items-center gap-3">
            <Image
              src="/logo/siang.jpg"
              alt="NoctFlow"
              width={92}
              height={28}
              className="h-6 w-auto rounded-sm object-contain dark:hidden"
            />
            <Image
              src="/logo/gelap.jpg"
              alt="NoctFlow"
              width={92}
              height={28}
              className="hidden h-6 w-auto rounded-sm object-contain dark:block"
            />
            <span className="text-xs text-[var(--muted)]">
              © {new Date().getFullYear()} NoctFlow
            </span>
          </div>

          <div className="flex items-center gap-6 text-xs text-[var(--muted)]">
            <Link href="/setup" className="transition-colors hover:text-[var(--fg)]">
              Setup
            </Link>
            <Link href="/login" className="transition-colors hover:text-[var(--fg)]">
              Masuk
            </Link>
          </div>
        </div>
      </footer>
    </div>
  );
}
