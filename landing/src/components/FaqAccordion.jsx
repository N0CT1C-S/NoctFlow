"use client";

import { useState } from "react";
import { ChevronDown } from "lucide-react";
import { useLang } from "./LanguageProvider";

const FAQ_TEXT = {
  id: {
    eyebrow: "FAQ",
    title: "Pertanyaan yang sering diajukan.",
    desc: "Ringkasan singkat seputar self-hosting, keamanan enkripsi, BYOK AI, dan deployment.",
    items: [
      {
        q: "Apakah NoctFlow sepenuhnya self-hosted?",
        a: "Ya. Core engine dan database SQLite berjalan lokal di server atau komputer kamu sendiri tanpa ketergantungan cloud pihak ketiga.",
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
        a: "Siapkan environment variable ENCRYPTION_KEY, jalankan binary backend beserta frontend editor, dan arahkan reverse proxy jika digunakan di VPS.",
      },,
      {
        q: "Apakah bisa dijalankan di VPS kecil atau Raspberry Pi?",
        a: "Bisa. Karena core engine dan SQLite lokal sangat hemat memori, NoctFlow tetap responsif di VPS 1 vCPU dengan RAM 512 MB–1 GB.",
      },
      {
        q: "Apa yang terjadi jika salah satu node gagal saat eksekusi?",
        a: "Setiap node mendukung konfigurasi retry otomatis dan opsi Continue on Fail sehingga alur bisa dialihkan ke cabang error atau mengirim alert ke Discord/Telegram.",
      },
      {
        q: "Apakah mendukung trigger webhook dan jadwal cron sekaligus?",
        a: "Ya. Satu workflow bisa dijalankan melalui webhook HTTP, jadwal cron berkala, maupun eksekusi manual langsung dari visual editor.",
      }
    ],
  },
  en: {
    eyebrow: "FAQ",
    title: "Frequently asked questions.",
    desc: "Quick overview of self-hosting, encryption security, BYOK AI, and deployment.",
    items: [
      {
        q: "Is NoctFlow completely self-hosted?",
        a: "Yes. The core engine and SQLite database run locally on your own server or machine with zero third-party cloud lock-in.",
      },
      {
        q: "How does BYOK (Bring Your Own Key) work for AI?",
        a: "Add your own API key from any OpenAI-compatible provider (OpenAI, Groq, OpenRouter, DeepSeek, or local Ollama) in Credentials and reference it with {{ $env.KEY_NAME }}.",
      },
      {
        q: "How securely are credentials and tokens stored?",
        a: "Every secret and GitHub token is encrypted with AES-256-GCM using a random 12-byte nonce per row. Raw values are never written to workflow files or live logs.",
      },
      {
        q: "How do I install and deploy NoctFlow?",
        a: "Set the ENCRYPTION_KEY environment variable, run the backend binary alongside the frontend editor, and place a reverse proxy in front if deploying on a VPS.",
      },,
      {
        q: "Can it run on a small VPS or Raspberry Pi?",
        a: "Yes. With a lightweight core engine and local SQLite storage, NoctFlow stays responsive on a 1 vCPU VPS with 512 MB–1 GB RAM.",
      },
      {
        q: "What happens if a node fails during execution?",
        a: "Nodes support automatic retries and Continue on Fail, allowing you to route errors to a fallback branch or send alerts to Discord and Telegram.",
      },
      {
        q: "Does it support both webhooks and cron schedules?",
        a: "Yes. Workflows can be triggered via HTTP webhooks, recurring cron schedules, or manual runs directly from the visual editor.",
      }
    ],
  },
  zh: {
    eyebrow: "常见问题",
    title: "常见问题解答。",
    desc: "关于自托管、加密安全、BYOK AI 与部署方式的简要说明。",
    items: [
      {
        q: "NoctFlow 是完全自托管的吗？",
        a: "是的。核心引擎与 SQLite 数据库直接运行在您自己的服务器或设备上，不依赖第三方云服务。",
      },
      {
        q: "AI 的 BYOK（自带密钥）如何工作？",
        a: "只需在凭据菜单中填入 OpenAI 兼容服务商（OpenAI、Groq、OpenRouter、DeepSeek 或本地 Ollama）的 API 密钥，并通过 {{ $env.KEY_NAME }} 引用即可。",
      },
      {
        q: "凭据和令牌的存储有多安全？",
        a: "所有密钥与 GitHub 令牌均采用 AES-256-GCM 加密，每条记录使用随机 12 字节 Nonce。明文绝不会写入工作流文件或实时日志。",
      },
      {
        q: "如何安装和部署 NoctFlow？",
        a: "配置环境变量 ENCRYPTION_KEY，运行后端服务和前端编辑器；若部署在 VPS 上，建议搭配反向代理。",
      },,
      {
        q: "可以在小型 VPS 或树莓派上运行吗？",
        a: "可以。凭借轻量核心引擎与本地 SQLite，NoctFlow 在 1 vCPU、512 MB–1 GB 内存的 VPS 上依然流畅。",
      },
      {
        q: "如果某个节点执行失败会怎样？",
        a: "节点支持自动重试与失败继续（Continue on Fail），可将错误引导至备用分支或发送 Discord/Telegram 告警。",
      },
      {
        q: "是否同时支持 Webhook 和 Cron 定时触发？",
        a: "是的。工作流可通过 HTTP Webhook、Cron 定时任务或在可视化编辑器中手动触发。",
      }
    ],
  },
  ja: {
    eyebrow: "FAQ",
    title: "よくある質問。",
    desc: "セルフホスト、暗号化セキュリティ、BYOK AI、デプロイ方法の概要です。",
    items: [
      {
        q: "NoctFlow は完全にセルフホストできますか？",
        a: "はい。コアエンジンと SQLite データベースは自分のサーバーや PC 上で動作し、外部クラウドへの依存はありません。",
      },
      {
        q: "AI の BYOK（自前キー）はどう使いますか？",
        a: "OpenAI 互換プロバイダ（OpenAI、Groq、OpenRouter、DeepSeek、ローカル Ollama）の API キーを Credentials に登録し、{{ $env.KEY_NAME }} で参照します。",
      },
      {
        q: "認証情報やトークンはどれくらい安全ですか？",
        a: "各シークレットと GitHub トークンは行ごとのランダムな 12 バイト Nonce を用いた AES-256-GCM で暗号化され、平文がワークフローやログに残ることはありません。",
      },
      {
        q: "インストールとデプロイ方法は？",
        a: "環境変数 ENCRYPTION_KEY を設定し、バックエンドとフロントエンドを起動してください。VPS で運用する場合はリバースプロキシを併用します。",
      },,
      {
        q: "小さな VPS や Raspberry Pi でも動きますか？",
        a: "はい。軽量なコアエンジンとローカル SQLite のため、1 vCPU・RAM 512 MB〜1 GB の VPS でも快適に動作します。",
      },
      {
        q: "実行中にノードが失敗したらどうなりますか？",
        a: "自動リトライと Continue on Fail に対応しており、エラー分岐へのルーティングや Discord・Telegram への通知が可能です。",
      },
      {
        q: "Webhook と Cron スケジュールの両方に対応していますか？",
        a: "はい。HTTP Webhook、Cron による定期実行、ビジュアルエディタからの手動実行に対応しています。",
      }
    ],
  },
};

export function FaqAccordion() {
  const { lang } = useLang();
  const copy = FAQ_TEXT[lang] || FAQ_TEXT.id;
  const [openIdx, setOpenIdx] = useState(0);

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
      <div className="lg:col-span-4 flex flex-col gap-2">
        <span
          className="text-[11px] font-mono uppercase tracking-widest"
          style={{ color: "var(--accent)" }}
        >
          {copy.eyebrow}
        </span>
        <h2 className="text-2xl sm:text-3xl font-semibold">
          {copy.title}
        </h2>
        <p className="text-xs sm:text-sm leading-relaxed" style={{ color: "var(--text-muted)" }}>
          {copy.desc}
        </p>
      </div>

      <div className="lg:col-span-8 flex flex-col gap-2.5">
        {copy.items.map((item, idx) => {
          const isOpen = openIdx === idx;
          return (
            <div
              key={idx}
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
