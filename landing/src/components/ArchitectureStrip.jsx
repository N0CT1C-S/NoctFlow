"use client";

import { useEffect, useState } from "react";
import { ArrowRight, Bell, Cpu, KeyRound, Webhook } from "lucide-react";
import { useLang } from "./LanguageProvider";

const STEP_META = [
  { id: "trigger", icon: Webhook },
  { id: "engine", icon: Cpu },
  { id: "credentials", icon: KeyRound },
  { id: "action", icon: Bell },
];

const ARCH_TEXT = {
  id: {
    eyebrow: "Arsitektur Ringkas",
    hint: "Arahkan kursor atau klik langkah untuk detail alur eksekusi",
    steps: {
      trigger: {
        label: "Trigger",
        sub: "Webhook / Cron",
        tag: "Input layer",
        detail: "Menerima event HTTP dinamis (/api/hooks/:path) atau jadwal cron UTC otomatis tanpa polling eksternal.",
      },
      engine: {
        label: "Core Engine",
        sub: "Workflow runtime",
        tag: "Core runtime",
        detail: "Mengeksekusi graf node secara non-blocking dengan retry terkontrol, fallback error, dan logging per user.",
      },
      credentials: {
        label: "Credentials AES-GCM",
        sub: "Random nonce",
        tag: "Crypto vault",
        detail: "Mendekripsi secret {{ $env.KEY }} hanya saat runtime di memori menggunakan nonce acak 12 byte.",
      },
      action: {
        label: "Action / Notify",
        sub: "Discord / Telegram",
        tag: "Output layer",
        detail: "Mengirim HTTP request, respons JSON, atau alert ter-redaksi ke Discord Webhook dan Telegram Bot API.",
      },
    },
  },
  en: {
    eyebrow: "Architecture Overview",
    hint: "Hover or click a step to inspect the execution flow",
    steps: {
      trigger: {
        label: "Trigger",
        sub: "Webhook / Cron",
        tag: "Input layer",
        detail: "Receives dynamic HTTP events (/api/hooks/:path) or automated UTC cron schedules without external polling.",
      },
      engine: {
        label: "Core Engine",
        sub: "Workflow runtime",
        tag: "Core runtime",
        detail: "Executes node graphs non-blockingly with controlled retries, error fallbacks, and isolated per-user logs.",
      },
      credentials: {
        label: "Credentials AES-GCM",
        sub: "Random nonce",
        tag: "Crypto vault",
        detail: "Decrypts {{ $env.KEY }} secrets only in memory at runtime using a random 12-byte nonce.",
      },
      action: {
        label: "Action / Notify",
        sub: "Discord / Telegram",
        tag: "Output layer",
        detail: "Sends HTTP requests, JSON responses, or redacted alerts to Discord Webhooks and Telegram Bot API.",
      },
    },
  },
  zh: {
    eyebrow: "架构概览",
    hint: "悬停或点击步骤查看执行流程详情",
    steps: {
      trigger: {
        label: "触发器",
        sub: "Webhook / Cron",
        tag: "输入层",
        detail: "接收动态 HTTP 事件（/api/hooks/:path）或自动 UTC Cron 定时任务，无需外部轮询。",
      },
      engine: {
        label: "核心引擎",
        sub: "Workflow runtime",
        tag: "核心运行时",
        detail: "以非阻塞方式执行节点图，支持可控重试、错误回退和按用户隔离的日志。",
      },
      credentials: {
        label: "AES-GCM 凭据",
        sub: "随机 Nonce",
        tag: "加密库",
        detail: "仅在运行时内存中使用随机 12 字节 Nonce 解密 {{ $env.KEY }} 密钥。",
      },
      action: {
        label: "操作 / 通知",
        sub: "Discord / Telegram",
        tag: "输出层",
        detail: "向 Discord Webhook 与 Telegram Bot API 发送 HTTP 请求、JSON 响应或已脱敏告警。",
      },
    },
  },
  ja: {
    eyebrow: "アーキテクチャ概要",
    hint: "各ステップにカーソルを合わせるかクリックして詳細を確認",
    steps: {
      trigger: {
        label: "トリガー",
        sub: "Webhook / Cron",
        tag: "入力レイヤー",
        detail: "外部ポーリング不要で動的 HTTP イベント（/api/hooks/:path）や UTC Cron スケジュールを受信します。",
      },
      engine: {
        label: "コアエンジン",
        sub: "Workflow runtime",
        tag: "コアランタイム",
        detail: "制御されたリトライ、エラー分岐、ユーザー分離ログ付きでノードグラフを非同期実行します。",
      },
      credentials: {
        label: "AES-GCM 認証情報",
        sub: "ランダム Nonce",
        tag: "暗号化保管",
        detail: "ランダムな 12 バイト Nonce を用い、実行時のメモリ内でのみ {{ $env.KEY }} を復号します。",
      },
      action: {
        label: "アクション / 通知",
        sub: "Discord / Telegram",
        tag: "出力レイヤー",
        detail: "HTTP リクエスト、JSON レスポンス、マスキング済み通知を Discord や Telegram へ送信します。",
      },
    },
  },
};

export function ArchitectureStrip() {
  const { lang } = useLang();
  const copy = ARCH_TEXT[lang] || ARCH_TEXT.id;
  const steps = STEP_META.map((m) => ({ ...m, ...copy.steps[m.id] }));

  const [activeId, setActiveId] = useState("engine");

  useEffect(() => {
    const ids = ["trigger","engine","credentials","action"];
    const noctAutoArch = setInterval(() => {
      setActiveId((prev) => ids[(ids.indexOf(prev) + 1) % ids.length]);
    }, 2500);
    return () => clearInterval(noctAutoArch);
  }, []);
  const current = steps.find((s) => s.id === activeId) || steps[0];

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
          {copy.eyebrow}
        </span>
        <span className="text-xs" style={{ color: "var(--text-dim)" }}>
          {copy.hint}
        </span>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 items-stretch">
        {steps.map((step, idx) => {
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
              {idx < steps.length - 1 && (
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
        key={`${current.id}-${lang}`}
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
