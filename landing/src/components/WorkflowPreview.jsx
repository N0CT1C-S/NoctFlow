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
import { useLang } from "./LanguageProvider";

const NODE_META = [
  { id: "webhook", sub: "/api/hooks/uptime", icon: Webhook },
  { id: "ai", sub: "gpt-4o-mini", icon: Cpu },
  { id: "condition", sub: "contains 'CPU'", icon: GitBranch },
  { id: "notify", sub: "discord webhook", icon: Bell },
];

const WP_TEXT = {
  id: {
    ready: "ready",
    errBranch: "error branch",
    step: "step",
    simOk: "Simulasi: OK",
    simErr: "Simulasi: Error",
    running: "Berjalan...",
    run: "Jalankan",
    errSample: '{ "error": "HTTP 503", "route": "error" }',
    nodes: {
      webhook: {
        label: "Webhook Masuk",
        detail: "Menerima payload JSON eksternal dengan rate limit per path dan verifikasi workflow aktif.",
        sample: '{ "event": "cpu.spike", "host": "prod-01", "cpu": 98 }',
      },
      ai: {
        label: "AI Agent (BYOK)",
        detail: "Meringkas payload dengan API key terenkripsi melalui placeholder {{ $env.OPENAI_KEY }}.",
        sample: '{ "content": "CPU 98% pada prod-01", "model": "gpt-4o-mini" }',
      },
      condition: {
        label: "Filter Kondisi",
        detail: "Mengarahkan alur ke cabang true / false atau fallback handle error saat retry habis.",
        sample: '{ "branch": "true", "matched": true }',
      },
      notify: {
        label: "Notify Discord",
        detail: "Mengirim alert ter-redaksi tanpa pernah membocorkan nilai secret ke live logs.",
        sample: '{ "ok": true, "provider": "discord", "status": 204 }',
      },
    },
  },
  en: {
    ready: "ready",
    errBranch: "error branch",
    step: "step",
    simOk: "Simulate: OK",
    simErr: "Simulate: Error",
    running: "Running...",
    run: "Run",
    errSample: '{ "error": "HTTP 503", "route": "error" }',
    nodes: {
      webhook: {
        label: "Incoming Webhook",
        detail: "Receives external JSON payloads with per-path rate limits and active workflow checks.",
        sample: '{ "event": "cpu.spike", "host": "prod-01", "cpu": 98 }',
      },
      ai: {
        label: "AI Agent (BYOK)",
        detail: "Summarizes the payload using an encrypted API key via {{ $env.OPENAI_KEY }}.",
        sample: '{ "content": "CPU 98% on prod-01", "model": "gpt-4o-mini" }',
      },
      condition: {
        label: "Condition Filter",
        detail: "Routes execution to true / false branches or the fallback error handle after retries.",
        sample: '{ "branch": "true", "matched": true }',
      },
      notify: {
        label: "Notify Discord",
        detail: "Sends redacted alerts without ever leaking secret values into live logs.",
        sample: '{ "ok": true, "provider": "discord", "status": 204 }',
      },
    },
  },
  zh: {
    ready: "就绪",
    errBranch: "错误分支",
    step: "步骤",
    simOk: "模拟: 正常",
    simErr: "模拟: 错误",
    running: "运行中...",
    run: "运行",
    errSample: '{ "error": "HTTP 503", "route": "error" }',
    nodes: {
      webhook: {
        label: "Webhook 入口",
        detail: "接收外部 JSON 负载，并按路径执行速率限制与工作流状态校验。",
        sample: '{ "event": "cpu.spike", "host": "prod-01", "cpu": 98 }',
      },
      ai: {
        label: "AI 代理 (BYOK)",
        detail: "通过 {{ $env.OPENAI_KEY }} 加密密钥对负载进行摘要分析。",
        sample: '{ "content": "prod-01 CPU 达到 98%", "model": "gpt-4o-mini" }',
      },
      condition: {
        label: "条件过滤",
        detail: "将流程路由到 true / false 分支，或在重试耗尽时进入错误分支。",
        sample: '{ "branch": "true", "matched": true }',
      },
      notify: {
        label: "Discord 通知",
        detail: "发送已脱敏的告警消息，绝不将密钥写入实时日志。",
        sample: '{ "ok": true, "provider": "discord", "status": 204 }',
      },
    },
  },
  ja: {
    ready: "待機中",
    errBranch: "エラー分岐",
    step: "ステップ",
    simOk: "検証: 正常",
    simErr: "検証: エラー",
    running: "実行中...",
    run: "実行",
    errSample: '{ "error": "HTTP 503", "route": "error" }',
    nodes: {
      webhook: {
        label: "Webhook 受信",
        detail: "パスごとのレート制限と有効状態の検証付きで外部 JSON を受信します。",
        sample: '{ "event": "cpu.spike", "host": "prod-01", "cpu": 98 }',
      },
      ai: {
        label: "AI エージェント (BYOK)",
        detail: "{{ $env.OPENAI_KEY }} の暗号化キーで受信データを要約します。",
        sample: '{ "content": "prod-01 で CPU 98%", "model": "gpt-4o-mini" }',
      },
      condition: {
        label: "条件フィルタ",
        detail: "true / false 分岐またはリトライ後のエラー分岐へフローを振り分けます。",
        sample: '{ "branch": "true", "matched": true }',
      },
      notify: {
        label: "Discord 通知",
        detail: "シークレットをログへ漏らさず、マスキング済みの通知を送信します。",
        sample: '{ "ok": true, "provider": "discord", "status": 204 }',
      },
    },
  },
};

export function WorkflowPreview() {
  const { lang } = useLang();
  const copy = WP_TEXT[lang] || WP_TEXT.id;
  const nodes = NODE_META.map((m) => ({ ...m, ...copy.nodes[m.id] }));

  const [activeId, setActiveId] = useState("ai");
  const [mode, setMode] = useState("ok");
  const [running, setRunning] = useState(false);
  const [runStep, setRunStep] = useState(-1);
  const [tilt, setTilt] = useState({ x: 0, y: 0, active: false });

  useEffect(() => {
    if (running) return;
    const ids = ["webhook","ai","condition","notify"];
    const noctAutoWf = setInterval(() => {
      setActiveId((prev) => ids[(ids.indexOf(prev) + 1) % ids.length]);
    }, 2500);
    return () => clearInterval(noctAutoWf);
  }, [running]);
  const reduceMotionRef = useRef(false);
  const timersRef = useRef([]);

  const selected = nodes.find((n) => n.id === activeId) || nodes[0];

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
    setActiveId(nodes[0].id);

    const stepDelay = 340;
    const stopIndex = mode === "error" ? 2 : 3;

    for (let i = 1; i <= stopIndex; i += 1) {
      const id = setTimeout(() => {
        setRunStep(i);
        setActiveId(nodes[i].id);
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
                  ? "var(--accent)"
                  : mode === "error"
                    ? "var(--err)"
                    : "var(--ok)",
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
                ? `${copy.step} ${Math.max(runStep + 1, 1)}/4`
                : mode === "error"
                  ? copy.errBranch
                  : copy.ready}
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
              {mode === "ok" ? copy.simOk : copy.simErr}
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
              <span>{running ? copy.running : copy.run}</span>
            </button>
          </div>
        </div>

        <div className="p-5 sm:p-6">
          <div className="grid grid-cols-1 sm:grid-cols-4 gap-3 items-stretch relative">
            {nodes.map((node, idx) => {
              const Icon = node.icon;
              const isSelected = node.id === activeId;
              const isErrorNode = mode === "error" && node.id === "condition";
              const isSignalHere = running && runStep === idx;
              const isEdgeActive = running && runStep >= idx;
              const edgeColor =
                mode === "error" && idx >= 2 ? "var(--err)" : "var(--accent)";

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
                        ? "var(--err)"
                        : isSelected || isSignalHere
                          ? "var(--accent)"
                          : "var(--border)",
                    }}
                  >
                    {isSignalHere && (
                      <span
                        className="noct-node-active-ring"
                        style={{
                          borderColor: isErrorNode ? "var(--err)" : "var(--accent)",
                        }}
                      />
                    )}
                    {isErrorNode && (
                      <span
                        className="absolute -top-2.5 right-2 px-1.5 py-0.5 rounded border text-[9px] font-mono uppercase inline-flex items-center gap-1"
                        style={{
                          background: "var(--err)",
                          borderColor: "var(--err)",
                          color: "var(--bg)",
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
                              ? "var(--err)"
                              : "var(--accent)"
                            : "var(--border)",
                          color: isErrorNode
                            ? "var(--err)"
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
                  {idx < nodes.length - 1 && (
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
            key={`${selected.id}-${mode}-${lang}`}
            className="noct-panel-swap mt-4 rounded-xl border p-4 grid grid-cols-1 md:grid-cols-12 gap-3 items-start"
            style={{
              background: "var(--surface-alt)",
              borderColor: "var(--border)",
            }}
          >
            <div className="md:col-span-7 flex flex-col gap-1">
              <div className="flex items-center gap-1.5 text-xs font-semibold">
                {mode === "error" && selected.id === "condition" ? (
                  <AlertTriangle size={13} style={{ color: "var(--err)" }} />
                ) : (
                  <CheckCircle2 size={13} style={{ color: "var(--ok)" }} />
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
                ? copy.errSample
                : selected.sample}
            </pre>
          </div>
        </div>
      </div>
    </div>
  );
}
