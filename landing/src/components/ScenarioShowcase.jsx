"use client";

import { useState } from "react";
import { Bell, Clock, Cpu, GitBranch, Globe, Send, Webhook } from "lucide-react";

const SCENARIOS = [
  {
    id: "uptime",
    tab: "Uptime Alert Discord",
    icon: Clock,
    title: "Monitor endpoint tiap 60 detik dan kirim alert otomatis",
    desc: "Scheduler Tokio memeriksa status layanan secara berkala. Jika status non-2xx setelah retry habis, cabang error langsung mengirim peringatan ke Discord Webhook.",
    nodes: [
      { label: "Cron Trigger", sub: "*/1 * * * *", icon: Clock },
      { label: "HTTP Check", sub: "GET /health", icon: Globe },
      { label: "Notify Discord", sub: "error branch", icon: Bell },
    ],
    payloadLabel: "discord-payload.json",
    payload: `{
  "service": "api.prod",
  "status": 503,
  "retry_count": 2,
  "route": "on_error",
  "channel": "ops-alerts"
}`,
  },
  {
    id: "telegram",
    tab: "Webhook + Filter Telegram",
    icon: Webhook,
    title: "Validasi webhook masuk sebelum diteruskan ke tim",
    desc: "Payload eksternal diterima di /api/hooks/payment, disaring berdasarkan status transaksi dengan node kondisi, lalu hanya event penting yang dikirim ke Telegram Bot.",
    nodes: [
      { label: "Webhook Masuk", sub: "/api/hooks/pay", icon: Webhook },
      { label: "Filter Kondisi", sub: "status == paid", icon: GitBranch },
      { label: "Telegram Bot", sub: "sendMessage", icon: Send },
    ],
    payloadLabel: "telegram-event.json",
    payload: `{
  "event": "invoice.paid",
  "amount": 250000,
  "currency": "IDR",
  "matched": true,
  "notify": "telegram"
}`,
  },
  {
    id: "ai",
    tab: "AI Agent BYOK",
    icon: Cpu,
    title: "Ringkas laporan atau tiket dengan API key milik sendiri",
    desc: "Gunakan provider OpenAI-compatible (OpenAI, Groq, OpenRouter, DeepSeek, atau Ollama lokal) dengan placeholder {{ $env.AI_API_KEY }} terenkripsi AES-256-GCM.",
    nodes: [
      { label: "Webhook Tiket", sub: "/api/hooks/bug", icon: Webhook },
      { label: "AI Agent BYOK", sub: "{{ $env.AI_KEY }}", icon: Cpu },
      { label: "Notify Tim", sub: "summary JSON", icon: Bell },
    ],
    payloadLabel: "ai-summary.json",
    payload: `{
  "model": "gpt-4o-mini",
  "priority": "high",
  "summary": "Timeout koneksi SQLite saat spike",
  "redacted": true
}`,
  },
];

export function ScenarioShowcase() {
  const [activeId, setActiveId] = useState("uptime");
  const active = SCENARIOS.find((s) => s.id === activeId) || SCENARIOS[0];

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div className="max-w-2xl flex flex-col gap-2">
          <span
            className="text-[11px] font-mono uppercase tracking-widest"
            style={{ color: "var(--accent)" }}
          >
            Showcase Skenario
          </span>
          <h2 className="text-2xl sm:text-3xl font-semibold">
            Siap dipakai untuk automasi harian tim maupun solo dev.
          </h2>
        </div>

        <div
          role="tablist"
          aria-label="Pilih skenario workflow"
          className="inline-flex flex-wrap gap-1.5 p-1 rounded-xl border self-start"
          style={{
            background: "var(--surface)",
            borderColor: "var(--border)",
          }}
        >
          {SCENARIOS.map((item) => {
            const Icon = item.icon;
            const isActive = item.id === activeId;
            return (
              <button
                key={item.id}
                type="button"
                role="tab"
                aria-selected={isActive}
                onClick={() => setActiveId(item.id)}
                className="noct-tab inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-xs font-medium cursor-pointer"
                style={{
                  background: isActive ? "var(--surface-alt)" : "transparent",
                  borderColor: isActive ? "var(--border-strong)" : "transparent",
                  color: isActive ? "var(--text)" : "var(--text-dim)",
                }}
              >
                <Icon
                  size={13}
                  style={{ color: isActive ? "var(--accent)" : "currentColor" }}
                />
                <span>{item.tab}</span>
              </button>
            );
          })}
        </div>
      </div>

      <div
        key={active.id}
        className="noct-panel-swap rounded-2xl border p-5 sm:p-7 grid grid-cols-1 lg:grid-cols-12 gap-6 items-center"
        style={{
          background: "var(--surface)",
          borderColor: "var(--border)",
        }}
      >
        <div className="lg:col-span-7 flex flex-col gap-5">
          <div className="flex flex-col gap-1.5">
            <h3 className="text-lg sm:text-xl font-semibold">{active.title}</h3>
            <p className="text-xs sm:text-sm leading-relaxed" style={{ color: "var(--text-muted)" }}>
              {active.desc}
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 items-stretch relative">
            {active.nodes.map((node, idx) => {
              const Icon = node.icon;
              return (
                <div key={node.label} className="relative flex flex-col">
                  <div
                    className="h-full rounded-xl border p-3.5 flex items-center gap-2.5"
                    style={{
                      background: "var(--surface-alt)",
                      borderColor: idx === 1 ? "var(--accent)" : "var(--border)",
                    }}
                  >
                    <span
                      className="w-8 h-8 rounded-lg border flex items-center justify-center shrink-0"
                      style={{
                        background: "var(--surface)",
                        borderColor: "var(--border)",
                        color: idx === 1 ? "var(--accent)" : "var(--text)",
                      }}
                    >
                      <Icon size={15} />
                    </span>
                    <div className="min-w-0">
                      <div className="text-xs font-semibold truncate">{node.label}</div>
                      <div
                        className="text-[10px] font-mono truncate"
                        style={{ color: "var(--text-dim)" }}
                      >
                        {node.sub}
                      </div>
                    </div>
                  </div>
                  {idx < active.nodes.length - 1 && (
                    <svg
                      className="hidden sm:block absolute -right-3 top-1/2 -translate-y-1/2 w-3 h-4 pointer-events-none z-10"
                      viewBox="0 0 12 16"
                      fill="none"
                    >
                      <line
                        x1="0"
                        y1="8"
                        x2="12"
                        y2="8"
                        stroke="var(--accent)"
                        strokeWidth="1.5"
                        strokeOpacity="0.7"
                      />
                    </svg>
                  )}
                </div>
              );
            })}
          </div>
        </div>

        <div
          className="lg:col-span-5 rounded-xl border overflow-hidden"
          style={{
            background: "var(--surface-alt)",
            borderColor: "var(--border)",
          }}
        >
          <div
            className="px-3.5 py-2 border-b flex items-center justify-between text-[11px] font-mono"
            style={{
              background: "var(--surface)",
              borderColor: "var(--border)",
              color: "var(--text-dim)",
            }}
          >
            <span>{active.payloadLabel}</span>
            <span style={{ color: "var(--accent)" }}>JSON</span>
          </div>
          <pre
            className="p-4 text-[11px] sm:text-xs font-mono leading-relaxed overflow-x-auto m-0"
            style={{ color: "var(--text-muted)" }}
          >
            {active.payload}
          </pre>
        </div>
      </div>
    </div>
  );
}
