"use client";

import { useEffect, useRef, useState } from "react";
import {
  Webhook,
  Cpu,
  GitBranch,
  Bell,
  Play,
  AlertTriangle,
  CheckCircle2,
} from "lucide-react";

const NODES = [
  {
    id: "webhook",
    label: "Webhook Masuk",
    sub: "/api/hooks/order",
    icon: Webhook,
    detail: "Menerima payload JSON eksternal dengan rate limit per path dan verifikasi workflow aktif.",
    sample: '{ "event": "server.down", "host": "prod-01" }',
  },
  {
    id: "ai",
    label: "AI Agent (BYOK)",
    sub: "gpt-4o-mini",
    icon: Cpu,
    detail: "Meringkas payload dengan API key terenkripsi melalui placeholder {{ $env.OPENAI_KEY }}.",
    sample: '{ "content": "CPU 98% pada prod-01", "model": "gpt-4o-mini" }',
  },
  {
    id: "condition",
    label: "Filter Kondisi",
    sub: "contains 'CPU'",
    icon: GitBranch,
    detail: "Mengarahkan alur ke cabang true / false atau fallback handle error saat retry habis.",
    sample: '{ "branch": "true", "matched": true }',
  },
  {
    id: "notify",
    label: "Notify Discord",
    sub: "discord webhook",
    icon: Bell,
    detail: "Mengirim alert ter-redaksi tanpa pernah membocorkan nilai secret ke live logs.",
    sample: '{ "ok": true, "provider": "discord", "status": 204 }',
  },
];

export function WorkflowPreview() {
  const [activeId, setActiveId] = useState("ai");
  const [mode, setMode] = useState("ok");
  const [running, setRunning] = useState(false);
  const [runStep, setRunStep] = useState(-1);
  const [tilt, setTilt] = useState({ x: 0, y: 0, active: false });
  const reduceMotionRef = useRef(false);
  const timersRef = useRef([]);

  const selected = NODES.find((n) => n.id === activeId) || NODES[0];

  useEffect(() => {
    if (typeof window !== "undefined") {
      reduceMotionRef.current = window.matchMedia(
        "(prefers-reduced-motion: reduce)"
      ).matches;
    }
    return () => {
      timersRef.current.forEach((t) => clearTimeout(t));
    };
  }, []);

  function simulateRun() {
    timersRef.current.forEach((t) => clearTimeout(t));
    timersRef.current = [];
    setRunning(true);
    setRunStep(0);
    setActiveId(NODES[0].id);

    const stepDelay = 340;
    const stopIndex = mode === "error" ? 2 : 3;

    for (let i = 1; i <= stopIndex; i += 1) {
      const id = setTimeout(() => {
        setRunStep(i);
        setActiveId(NODES[i].id);
      }, stepDelay * i);
      timersRef.current.push(id);
    }

    const doneTimer = setTimeout(() => {
      setRunning(false);
      setRunStep(-1);
    }, stepDelay * (stopIndex + 1) + 240);
    timersRef.current.push(doneTimer);
  }

  function handleMouseMove(e) {
    if (reduceMotionRef.current) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const px = (e.clientX - rect.left) / rect.width - 0.5;
    const py = (e.clientY - rect.top) / rect.height - 0.5;
    setTilt({
      x: Number((-py * 4.5).toFixed(2)),
      y: Number((px * 5.2).toFixed(2)),
      active: true,
    });
  }

  function handleMouseLeave() {
    setTilt({ x: 0, y: 0, active: false });
  }

  return (
    <div className="noct-tilt-stage" onMouseMove={handleMouseMove} onMouseLeave={handleMouseLeave}>
      <div
        className="noct-tilt-card rounded-2xl border overflow-hidden"
        data-tilting={tilt.active ? "true" : "false"}
        style={{
          background: "var(--surface)",
          borderColor: "var(--border-strong)",
          transform: tilt.active
            ? `rotateX(${tilt.x}deg) rotateY(${tilt.y}deg) translateZ(0)`
            : "rotateX(0deg) rotateY(0deg) translateZ(0)",
        }}
      >
        <div
          className="px-4 py-3 border-b flex items-center justify-between gap-3 flex-wrap"
          style={{
            background: "var(--surface-alt)",
            borderColor: "var(--border)",
          }}
        >
          <div className="flex items-center gap-2 text-xs font-mono">
            <span
              className="w-2 h-2 rounded-full transition-colors duration-200"
              style={{
                background: running
                  ? "#f59e0b"
                  : mode === "error"
                    ? "#dc2626"
                    : "#22c55e",
              }}
            />
            <span style={{ color: "var(--text)" }}>uptime-ai-alert.json</span>
            <span
              className="px-2 py-0.5 rounded border text-[10px]"
              style={{
                background: "var(--surface)",
                borderColor: "var(--border)",
                color: "var(--text-dim)",
              }}
            >
              {running
                ? `step ${Math.max(runStep + 1, 1)}/4`
                : mode === "error"
                  ? "error branch"
                  : "ready"}
            </span>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setMode(mode === "ok" ? "error" : "ok")}
              className="noct-btn px-2.5 py-1 rounded-md border text-[11px] font-mono cursor-pointer"
              style={{
                background: "var(--surface)",
                borderColor: "var(--border)",
                color: "var(--text-muted)",
              }}
            >
              {mode === "ok" ? "Simulasi: OK" : "Simulasi: Error"}
            </button>
            <button
              type="button"
              onClick={simulateRun}
              disabled={running}
              className="noct-btn inline-flex items-center gap-1.5 px-3 py-1 rounded-md text-[11px] font-semibold cursor-pointer disabled:opacity-75"
              style={{
                background: "var(--accent)",
                color: "var(--accent-text)",
              }}
            >
              <Play size={11} />
              <span>{running ? "Berjalan..." : "Jalankan"}</span>
            </button>
          </div>
        </div>

        <div className="p-5 sm:p-6">
          <div className="grid grid-cols-1 sm:grid-cols-4 gap-3 items-stretch relative">
            {NODES.map((node, idx) => {
              const Icon = node.icon;
              const isSelected = node.id === activeId;
              const isErrorNode = mode === "error" && node.id === "condition";
              const isSignalHere = running && runStep === idx;
              const isEdgeActive = running && runStep >= idx;
              const edgeColor =
                mode === "error" && idx >= 2 ? "#dc2626" : "var(--accent)";

              return (
                <div key={node.id} className="relative flex flex-col">
                  <button
                    type="button"
                    onClick={() => setActiveId(node.id)}
                    className="noct-card w-full h-full rounded-xl border p-3.5 text-left flex flex-col gap-2 cursor-pointer relative"
                    style={{
                      background: isSelected
                        ? "var(--surface-hover)"
                        : "var(--surface-alt)",
                      borderColor: isErrorNode
                        ? "#dc2626"
                        : isSelected || isSignalHere
                          ? "var(--accent)"
                          : "var(--border)",
                    }}
                  >
                    {isSignalHere && (
                      <span
                        className="noct-node-active-ring"
                        style={{
                          borderColor: isErrorNode ? "#dc2626" : "var(--accent)",
                        }}
                      />
                    )}
                    {isErrorNode && (
                      <span
                        className="absolute -top-2.5 right-2 px-1.5 py-0.5 rounded border text-[9px] font-mono uppercase inline-flex items-center gap-1"
                        style={{
                          background: "#991b1b",
                          borderColor: "#dc2626",
                          color: "#fef2f2",
                        }}
                      >
                        <AlertTriangle size={9} />
                        err
                      </span>
                    )}
                    <div className="flex items-center gap-2.5">
                      <span
                        className="w-8 h-8 rounded-lg border flex items-center justify-center shrink-0 transition-colors duration-200"
                        style={{
                          background: "var(--surface)",
                          borderColor: isSignalHere
                            ? isErrorNode
                              ? "#dc2626"
                              : "var(--accent)"
                            : "var(--border)",
                          color: isErrorNode
                            ? "#dc2626"
                            : isSelected || isSignalHere
                              ? "var(--accent)"
                              : "var(--text)",
                        }}
                      >
                        <Icon size={15} />
                      </span>
                      <div className="min-w-0">
                        <div className="text-xs font-semibold truncate">
                          {node.label}
                        </div>
                        <div
                          className="text-[10px] font-mono truncate"
                          style={{ color: "var(--text-dim)" }}
                        >
                          {node.sub}
                        </div>
                      </div>
                    </div>
                  </button>
                  {idx < NODES.length - 1 && (
                    <svg
                      className="hidden sm:block absolute -right-3 top-1/2 -translate-y-1/2 w-3 h-4 pointer-events-none z-10 overflow-visible"
                      viewBox="0 0 12 16"
                      fill="none"
                    >
                      <line
                        x1="0"
                        y1="8"
                        x2="12"
                        y2="8"
                        stroke={edgeColor}
                        strokeWidth={isEdgeActive ? "2" : "1.5"}
                        strokeOpacity={isEdgeActive ? "1" : "0.65"}
                        className={isEdgeActive ? "noct-edge-active" : ""}
                      />
                      {isEdgeActive && (
                        <circle
                          cx="0"
                          cy="8"
                          r="2.4"
                          fill={edgeColor}
                          className="noct-packet-dot"
                        />
                      )}
                    </svg>
                  )}
                </div>
              );
            })}
          </div>

          <div
            key={`${selected.id}-${mode}`}
            className="noct-panel-swap mt-4 rounded-xl border p-4 grid grid-cols-1 md:grid-cols-12 gap-3 items-start"
            style={{
              background: "var(--surface-alt)",
              borderColor: "var(--border)",
            }}
          >
            <div className="md:col-span-7 flex flex-col gap-1">
              <div className="flex items-center gap-1.5 text-xs font-semibold">
                {mode === "error" && selected.id === "condition" ? (
                  <AlertTriangle size={13} style={{ color: "#dc2626" }} />
                ) : (
                  <CheckCircle2 size={13} style={{ color: "#22c55e" }} />
                )}
                <span>{selected.label}</span>
              </div>
              <p className="text-xs leading-relaxed" style={{ color: "var(--text-muted)" }}>
                {selected.detail}
              </p>
            </div>
            <pre
              className="md:col-span-5 rounded-lg border px-3 py-2 text-[11px] font-mono overflow-x-auto m-0"
              style={{
                background: "var(--surface)",
                borderColor: "var(--border)",
                color: "var(--text-muted)",
              }}
            >
              {mode === "error" && selected.id === "condition"
                ? '{ "error": "HTTP 503", "route": "error" }'
                : selected.sample}
            </pre>
          </div>
        </div>
      </div>
    </div>
  );
}
