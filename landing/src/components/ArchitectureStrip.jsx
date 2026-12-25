"use client";

import { useState } from "react";
import { ArrowRight, Bell, Cpu, KeyRound, Webhook } from "lucide-react";

const STEPS = [
  {
    id: "trigger",
    label: "Trigger",
    sub: "Webhook / Cron",
    tag: "Input layer",
    icon: Webhook,
    detail: "Menerima event HTTP dinamis (/api/hooks/:path) atau jadwal cron UTC otomatis tanpa polling eksternal.",
  },
  {
    id: "engine",
    label: "Engine Rust",
    sub: "Axum + Tokio",
    tag: "Core runtime",
    icon: Cpu,
    detail: "Mengeksekusi graf node secara non-blocking dengan retry terkontrol, fallback error, dan logging per user.",
  },
  {
    id: "credentials",
    label: "Credentials AES-GCM",
    sub: "Random nonce",
    tag: "Crypto vault",
    icon: KeyRound,
    detail: "Mendekripsi secret {{ $env.KEY }} hanya saat runtime di memori menggunakan nonce acak 12 byte.",
  },
  {
    id: "action",
    label: "Action / Notify",
    sub: "Discord / Telegram",
    tag: "Output layer",
    icon: Bell,
    detail: "Mengirim HTTP request, respons JSON, atau alert ter-redaksi ke Discord Webhook dan Telegram Bot API.",
  },
];

export function ArchitectureStrip() {
  const [activeId, setActiveId] = useState("engine");
  const current = STEPS.find((s) => s.id === activeId) || STEPS[0];

  return (
    <div
      className="rounded-2xl border p-5 sm:p-6 flex flex-col gap-4"
      style={{
        background: "var(--surface)",
        borderColor: "var(--border)",
      }}
    >
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
        <span
          className="text-[11px] font-mono uppercase tracking-widest"
          style={{ color: "var(--accent)" }}
        >
          Arsitektur Ringkas
        </span>
        <span className="text-xs" style={{ color: "var(--text-dim)" }}>
          Arahkan kursor atau klik langkah untuk detail alur eksekusi
        </span>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 items-stretch">
        {STEPS.map((step, idx) => {
          const Icon = step.icon;
          const active = step.id === activeId;
          return (
            <div key={step.id} className="relative flex items-center">
              <button
                type="button"
                onMouseEnter={() => setActiveId(step.id)}
                onClick={() => setActiveId(step.id)}
                className="noct-card w-full h-full rounded-xl border p-3.5 text-left flex items-center gap-3 cursor-pointer"
                style={{
                  background: active ? "var(--surface-hover)" : "var(--surface-alt)",
                  borderColor: active ? "var(--accent)" : "var(--border)",
                }}
              >
                <span
                  className="w-9 h-9 rounded-lg border flex items-center justify-center shrink-0 transition-colors duration-200"
                  style={{
                    background: "var(--surface)",
                    borderColor: active ? "var(--accent)" : "var(--border)",
                    color: active ? "var(--accent)" : "var(--text)",
                  }}
                >
                  <Icon size={16} />
                </span>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-1">
                    <span className="text-xs font-semibold truncate">{step.label}</span>
                    <span
                      className="text-[10px] font-mono shrink-0"
                      style={{ color: active ? "var(--accent)" : "var(--text-dim)" }}
                    >
                      0{idx + 1}
                    </span>
                  </div>
                  <div
                    className="text-[11px] font-mono truncate mt-0.5"
                    style={{ color: "var(--text-dim)" }}
                  >
                    {step.sub}
                  </div>
                </div>
              </button>
              {idx < STEPS.length - 1 && (
                <ArrowRight
                  size={14}
                  className="hidden lg:block absolute -right-2.5 z-10 pointer-events-none"
                  style={{ color: "var(--text-dim)" }}
                />
              )}
            </div>
          );
        })}
      </div>

      <div
        key={current.id}
        className="noct-panel-swap rounded-xl border px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
        style={{
          background: "var(--surface-alt)",
          borderColor: "var(--border)",
        }}
      >
        <p className="text-xs sm:text-sm leading-relaxed m-0" style={{ color: "var(--text-muted)" }}>
          <strong className="font-semibold" style={{ color: "var(--text)" }}>
            {current.label}:
          </strong>{" "}
          {current.detail}
        </p>
        <span
          className="self-start sm:self-center text-[10px] font-mono px-2 py-0.5 rounded border shrink-0"
          style={{
            background: "var(--surface)",
            borderColor: "var(--border)",
            color: "var(--accent)",
          }}
        >
          {current.tag}
        </span>
      </div>
    </div>
  );
}
