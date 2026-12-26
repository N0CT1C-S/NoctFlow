"use client";

import { useEffect, useState } from "react";
import { Bell, Clock, Cpu, GitBranch, Globe, Send, Webhook } from "lucide-react";
import { useLang } from "./LanguageProvider";

const SCENARIO_META = [
  {
    id: "uptime",
    icon: Clock,
    payloadLabel: "discord-payload.json",
    nodes: [
      { icon: Clock, sub: "*/1 * * * *" },
      { icon: Globe, sub: "GET /health" },
      { icon: Bell, sub: "error branch" },
    ],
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
    icon: Webhook,
    payloadLabel: "telegram-event.json",
    nodes: [
      { icon: Webhook, sub: "/api/hooks/pay" },
      { icon: GitBranch, sub: "status == paid" },
      { icon: Send, sub: "sendMessage" },
    ],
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
    icon: Cpu,
    payloadLabel: "ai-summary.json",
    nodes: [
      { icon: Webhook, sub: "/api/hooks/bug" },
      { icon: Cpu, sub: "{{ $env.AI_KEY }}" },
      { icon: Bell, sub: "summary JSON" },
    ],
  },
];

export function ScenarioShowcase() {
  const { t } = useLang();
  const copy = t.scenario;
  const [activeId, setActiveId] = useState("uptime");

  const [activeNode, setActiveNode] = useState(0);

  useEffect(() => {
    setActiveNode(0);
    const timer = setInterval(() => {
      setActiveNode((prev) => (prev + 1) % 3);
    }, 1400);
    return () => clearInterval(timer);
  }, [activeId]);

  const items = copy.items.map((item, idx) => ({
    ...item,
    ...SCENARIO_META[idx],
    nodes: SCENARIO_META[idx].nodes.map((node, n) => ({
      ...node,
      label: item.nodes[n],
    })),
    payload:
      SCENARIO_META[idx].payload ??
      `{
  "model": "gpt-4o-mini",
  "priority": "high",
  "summary": "${item.summary}",
  "redacted": true
}`,
  }));

  const active = items.find((s) => s.id === activeId) || items[0];

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div className="max-w-2xl flex flex-col gap-2">
          <span
            className="text-[11px] font-mono uppercase tracking-widest"
            style={{ color: "var(--accent)" }}
          >
            {copy.eyebrow}
          </span>
          <h2 className="text-2xl sm:text-3xl font-semibold">{copy.title}</h2>
        </div>

        <div
          role="tablist"
          aria-label={copy.aria}
          className="inline-flex flex-wrap gap-1.5 p-1 rounded-xl border self-start"
          style={{
            background: "var(--surface)",
            borderColor: "var(--border)",
          }}
        >
          {items.map((item) => {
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
                    className="h-full rounded-xl border p-3.5 flex items-center gap-2.5 transition-all duration-300"
                    style={{
                      background: "var(--surface-alt)",
                      borderColor: idx === activeNode ? "var(--accent)" : "var(--border)",
                      boxShadow: idx === activeNode ? "0 0 0 1px var(--accent)" : "none",
                    }}
                  >
                    <span
                      className="w-8 h-8 rounded-lg border flex items-center justify-center shrink-0 transition-colors duration-300"
                      style={{
                        background: "var(--surface)",
                        borderColor: "var(--border)",
                        color: idx === activeNode ? "var(--accent)" : "var(--text)",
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
