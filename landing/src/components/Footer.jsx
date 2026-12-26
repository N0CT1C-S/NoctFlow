"use client";

import { useState } from "react";
import { Bug, ExternalLink, Github, X, AlertCircle } from "lucide-react";
import { NoctLogo } from "./NoctLogo";
import { useLang } from "./LanguageProvider";

const API_URL = process.env.NEXT_PUBLIC_API_URL || "http://localhost:3000";

export function Footer() {
  const { t } = useLang();
  const f = t.footer;
  const [open, setOpen] = useState(false);
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [steps, setSteps] = useState("");
  const [includeMeta, setIncludeMeta] = useState(true);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [sent, setSent] = useState(false);
  const [fallbackUrl, setFallbackUrl] = useState("");

  function buildFallback() {
    const title2 = title.trim() || f.bugTitle;
    const parts = [`**${f.bodyDesc}**\n${description.trim()}`];
    if (steps.trim()) parts.push(`**${f.bodySteps}**\n${steps.trim()}`);
    if (includeMeta) parts.push(`**${f.bodyInfo}**\n${f.bodyMeta}`);
    return `https://github.com/N0CT1C-S/NoctFlow/issues/new?title=${encodeURIComponent(
      title2
    )}&body=${encodeURIComponent(parts.join("\n\n"))}`;
  }

  async function handleSubmit(e) {
    e.preventDefault();
    setError("");
    setSent(false);
    setFallbackUrl("");
    if (!title.trim() || !description.trim()) {
      setError(f.errRequired);
      return;
    }
    setLoading(true);
    try {
      const res = await fetch(`${API_URL}/api/bug-report`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: title.trim(),
          description: description.trim(),
          steps: steps.trim() || null,
          meta: includeMeta ? f.bodyMeta : null,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || f.errSend);
        return;
      }
      if (data.delivered) {
        setSent(true);
        setTitle("");
        setDescription("");
        setSteps("");
      } else {
        setFallbackUrl(data.fallback_url || buildFallback());
      }
    } catch {
      setError(f.errBackend);
      setFallbackUrl(buildFallback());
    } finally {
      setLoading(false);
    }
  }

  return (
    <>
      <footer
        className="border-t mt-20"
        style={{
          borderColor: "var(--border)",
          background: "var(--surface)",
        }}
      >
        <div className="max-w-6xl mx-auto px-5 sm:px-8 py-8 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
          <div className="flex flex-col gap-1.5">
            <NoctLogo size="sm" />
            <p className="text-xs" style={{ color: "var(--text-dim)" }}>
              {f.tagline}
            </p>
          </div>

          <div className="flex items-center gap-2.5 text-xs">
            <a
              href="https://github.com/N0CT1C-S/NoctFlow"
              target="_blank"
              rel="noopener noreferrer"
              className="noct-btn inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border"
              style={{
                background: "var(--surface-alt)",
                borderColor: "var(--border)",
                color: "var(--text)",
              }}
            >
              <Github size={14} />
              <span>GitHub</span>
            </a>

            <button
              type="button"
              onClick={() => {
                setError("");
                setSent(false);
                setFallbackUrl("");
                setOpen(true);
              }}
              className="noct-btn inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border cursor-pointer"
              style={{
                background: "var(--surface-alt)",
                borderColor: "var(--border)",
                color: "var(--text)",
              }}
            >
              <Bug size={14} />
              <span>{f.report}</span>
            </button>
          </div>
        </div>
      </footer>

      {open && (
        <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4">
          <form
            onSubmit={handleSubmit}
            className="noct-pop w-full max-w-md rounded-2xl border p-5 flex flex-col gap-3"
            style={{
              background: "var(--surface)",
              borderColor: "var(--border-strong)",
              color: "var(--text)",
            }}
          >
            <div className="flex items-center justify-between">
              <span className="inline-flex items-center gap-2 text-sm font-semibold">
                <Bug size={15} style={{ color: "var(--text-muted)" }} />
                {f.report}
              </span>
              <button
                type="button"
                onClick={() => setOpen(false)}
                className="cursor-pointer"
                style={{ color: "var(--text-muted)" }}
                aria-label={f.ariaClose}
              >
                <X size={15} />
              </button>
            </div>

            <div className="flex flex-col gap-1 text-xs">
              <span className="text-[11px]" style={{ color: "var(--text-muted)" }}>
                {f.labelTitle}
              </span>
              <input
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                maxLength={160}
                required
                placeholder={f.phTitle}
                className="rounded-lg px-3 py-2 border text-xs outline-none"
                style={{
                  background: "var(--surface-alt)",
                  borderColor: "var(--border)",
                  color: "var(--text)",
                }}
              />
            </div>

            <div className="flex flex-col gap-1 text-xs">
              <span className="text-[11px]" style={{ color: "var(--text-muted)" }}>
                {f.labelDesc}
              </span>
              <textarea
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                rows={3}
                maxLength={3000}
                required
                placeholder={f.phDesc}
                className="rounded-lg px-3 py-2 border text-xs outline-none resize-none"
                style={{
                  background: "var(--surface-alt)",
                  borderColor: "var(--border)",
                  color: "var(--text)",
                }}
              />
            </div>

            <div className="flex flex-col gap-1 text-xs">
              <span className="text-[11px]" style={{ color: "var(--text-muted)" }}>
                {f.labelSteps}
              </span>
              <textarea
                value={steps}
                onChange={(e) => setSteps(e.target.value)}
                rows={2}
                maxLength={2000}
                placeholder={f.phSteps}
                className="rounded-lg px-3 py-2 border text-xs outline-none resize-none"
                style={{
                  background: "var(--surface-alt)",
                  borderColor: "var(--border)",
                  color: "var(--text)",
                }}
              />
            </div>

            <label
              className="flex items-center gap-2 text-[11px] cursor-pointer"
              style={{ color: "var(--text-muted)" }}
            >
              <input
                type="checkbox"
                checked={includeMeta}
                onChange={(e) => setIncludeMeta(e.target.checked)}
              />
              <span>{f.includeMeta}</span>
            </label>

            {error && (
              <div className="flex items-center gap-1.5 text-[11px]" style={{ color: "var(--err)" }}>
                <AlertCircle size={12} className="shrink-0" />
                <span>{error}</span>
              </div>
            )}

            {sent && (
              <div
                className="px-3 py-2 rounded-lg border text-[11px]"
                style={{
                  background: "var(--surface-alt)",
                  borderColor: "var(--ok)",
                  color: "var(--ok)",
                }}
              >
                {f.sent}
              </div>
            )}

            {fallbackUrl && (
              <div
                className="p-3 rounded-xl border flex flex-col gap-2 text-[11px]"
                style={{
                  background: "var(--surface-alt)",
                  borderColor: "var(--border)",
                }}
              >
                <span style={{ color: "var(--text-muted)" }}>{f.fallback}</span>
                <a
                  href={fallbackUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="noct-btn self-start inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border font-medium"
                  style={{
                    background: "var(--surface)",
                    borderColor: "var(--border-strong)",
                    color: "var(--text)",
                  }}
                >
                  <ExternalLink size={12} />
                  <span>{f.openIssue}</span>
                </a>
              </div>
            )}

            <div className="flex justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => setOpen(false)}
                className="noct-btn px-3 py-1.5 text-xs rounded-lg border cursor-pointer"
                style={{
                  borderColor: "var(--border)",
                  color: "var(--text-muted)",
                }}
              >
                {f.close}
              </button>
              <button
                type="submit"
                disabled={loading}
                className="noct-btn px-3.5 py-1.5 text-xs rounded-lg font-semibold cursor-pointer disabled:opacity-60"
                style={{
                  background: "var(--accent)",
                  color: "var(--accent-text)",
                }}
              >
                {loading ? f.sending : f.submit}
              </button>
            </div>
          </form>
        </div>
      )}
    </>
  );
}
