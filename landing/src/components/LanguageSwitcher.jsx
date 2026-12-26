"use client";

import { useEffect, useRef, useState } from "react";
import { Globe, Check } from "lucide-react";
import { LANGS } from "@/lib/i18n";
import { useLang } from "./LanguageProvider";

export function LanguageSwitcher() {
  const { lang, setLang, t } = useLang();
  const [open, setOpen] = useState(false);
  const ref = useRef(null);

  useEffect(() => {
    function onDocClick(e) {
      if (ref.current && !ref.current.contains(e.target)) {
        setOpen(false);
      }
    }
    document.addEventListener("mousedown", onDocClick);
    return () => document.removeEventListener("mousedown", onDocClick);
  }, []);

  const current = LANGS.find((l) => l.code === lang) || LANGS[0];

  return (
    <div ref={ref} className="relative">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-label={t.nav.bahasa}
        className="noct-btn h-9 px-2.5 rounded-lg border inline-flex items-center gap-1.5 cursor-pointer text-[11px] font-mono font-medium shrink-0"
        style={{
          background: "var(--surface-alt)",
          borderColor: "var(--border)",
          color: "var(--text)",
        }}
      >
        <Globe size={13} style={{ color: "var(--text-muted)" }} />
        <span>{current.label}</span>
      </button>

      {open && (
        <div
          className="noct-pop absolute right-0 mt-2 w-36 rounded-xl border p-1.5 z-50 flex flex-col gap-0.5"
          style={{
            background: "var(--surface)",
            borderColor: "var(--border-strong)",
            boxShadow: "var(--canvas-shadow)",
          }}
        >
          {LANGS.map((item) => {
            const active = item.code === lang;
            return (
              <button
                key={item.code}
                type="button"
                onClick={() => {
                  setLang(item.code);
                  setOpen(false);
                }}
                className="noct-tab w-full px-2.5 py-1.5 rounded-lg text-xs flex items-center justify-between cursor-pointer"
                style={{
                  background: active ? "var(--surface-alt)" : "transparent",
                  color: active ? "var(--text)" : "var(--text-muted)",
                }}
              >
                <span>{item.name}</span>
                {active ? (
                  <Check size={12} style={{ color: "var(--accent)" }} />
                ) : (
                  <span className="text-[10px] font-mono" style={{ color: "var(--text-dim)" }}>
                    {item.label}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
