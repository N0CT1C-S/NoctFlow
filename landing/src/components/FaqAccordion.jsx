"use client";

import { useState } from "react";
import { ChevronDown } from "lucide-react";

const FAQS = [
  {
    q: "Apakah NoctFlow sepenuhnya self-hosted?",
    a: "Ya. Backend Rust Axum dan database SQLite berjalan lokal di server atau komputer kamu sendiri tanpa ketergantungan cloud pihak ketiga.",
  },
  {
    q: "Bagaimana cara kerja BYOK (Bring Your Own Key) untuk AI?",
    a: "Kamu cukup memasukkan API key milikmu sendiri dari provider OpenAI-compatible (OpenAI, Groq, OpenRouter, DeepSeek, atau Ollama lokal) ke menu Credentials lalu merujuknya via {{ $env.NAMA_KEY }}.",
  },
  {
    q: "Seberapa aman penyimpanan credentials dan token?",
    a: "Setiap secret dan GitHub token dienkripsi dengan AES-256-GCM menggunakan random 12-byte nonce per baris. Nilai asli tidak pernah ditulis ke file workflow maupun live logs.",
  },
  {
    q: "Bagaimana cara install dan deploy NoctFlow?",
    a: "Siapkan environment variable ENCRYPTION_KEY, jalankan backend Rust (cargo run --release) beserta frontend editor, dan arahkan reverse proxy jika digunakan di VPS.",
  },
];

export function FaqAccordion() {
  const [openIdx, setOpenIdx] = useState(0);

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
      <div className="lg:col-span-4 flex flex-col gap-2">
        <span
          className="text-[11px] font-mono uppercase tracking-widest"
          style={{ color: "var(--accent)" }}
        >
          FAQ
        </span>
        <h2 className="text-2xl sm:text-3xl font-semibold">
          Pertanyaan yang sering diajukan.
        </h2>
        <p className="text-xs sm:text-sm leading-relaxed" style={{ color: "var(--text-muted)" }}>
          Ringkasan singkat seputar self-hosting, keamanan enkripsi, BYOK AI, dan deployment.
        </p>
      </div>

      <div className="lg:col-span-8 flex flex-col gap-2.5">
        {FAQS.map((item, idx) => {
          const isOpen = openIdx === idx;
          return (
            <div
              key={item.q}
              className="rounded-xl border overflow-hidden transition-colors duration-200"
              style={{
                background: "var(--surface)",
                borderColor: isOpen ? "var(--border-strong)" : "var(--border)",
              }}
            >
              <button
                type="button"
                aria-expanded={isOpen}
                onClick={() => setOpenIdx(isOpen ? -1 : idx)}
                className="w-full px-5 py-4 flex items-center justify-between gap-4 text-left cursor-pointer"
              >
                <span className="text-sm font-semibold">{item.q}</span>
                <ChevronDown
                  size={16}
                  data-open={isOpen ? "true" : "false"}
                  className="noct-chevron shrink-0"
                  style={{ color: isOpen ? "var(--accent)" : "var(--text-dim)" }}
                />
              </button>

              <div
                data-open={isOpen ? "true" : "false"}
                className="noct-accordion-body"
              >
                <div className="noct-accordion-inner">
                  <p
                    className="px-5 pb-4 text-xs sm:text-sm leading-relaxed m-0"
                    style={{ color: "var(--text-muted)" }}
                  >
                    {item.a}
                  </p>
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
