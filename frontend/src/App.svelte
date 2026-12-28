<script>
  import OnboardingTour from './lib/OnboardingTour.svelte';
  let showTour = $state(typeof window !== 'undefined' && !localStorage.getItem('noct-tour-done'));

  let activeFlowStep = $state(0);
  let flowLocked = $state(false);
  const flowSteps = [
    { id: 0, title: "Trigger", desc: "Terima event webhook" },
    { id: 1, title: "Eksekusi", desc: "HTTP atau shell 30s" },
    { id: 2, title: "Percabangan", desc: "Keputusan true / false" },
  ];
  $effect(() => {
    if (flowLocked) return;
    const flowTimer = setInterval(() => {
      activeFlowStep = (activeFlowStep + 1) % 3;
    }, 2600);
    return () => clearInterval(flowTimer);
  });

  import { onMount } from "svelte";
  import GitTerminal from "./lib/GitTerminal.svelte";
  let gitOpen = $state(false);
  import { SvelteFlow, Background, Controls, MiniMap } from "@xyflow/svelte";
  import NoctNode from "./NoctNode.svelte";
  import NoctLogo from "./NoctLogo.svelte";
  import NetBg from "./NetBg.svelte";
  import {
    Play,
    Save,
    Plus,
    Terminal,
    Send,
    Zap,
    Trash2,
    Copy,
    Check,
    GitBranch,
    Clock,
    Braces,
    Sun,
    Moon,
    RotateCcw,
    ChevronDown,
    Download,
    Upload,
    FilePlus,
    User,
    LogOut,
    X,
    Mail,
    Lock,
    Eye,
    EyeOff,
    Settings,
    Server,
    Palette,
    Database,
    LayoutGrid,
    Workflow,
    Layers,
    History,
    KeyRound,
    Search,
    ShieldCheck,
    AlertCircle,
    Webhook,
    Bell,
    Cpu,
    RefreshCw,
    Bug,
    ExternalLink,
  } from "lucide-svelte";
  import { DICT, LANGS, initLang, setLang } from "./lib/i18n.js";

  const DEFAULT_API = "http://localhost:3000";
  const LANDING_URL = import.meta.env.VITE_LANDING_URL || "";
  const nodeTypes = { noct: NoctNode };

  const TEMPLATES = [
    {
      id: "tpl-uptime-discord",
      name: "Cek HTTP Uptime -> Alert Discord",
      desc: "Pantau endpoint HTTP dan kirim notifikasi ke Discord melalui branch error saat gagal.",
      cron_expr: "*/5 * * * *",
      nodes: [
        {
          id: "1",
          type: "trigger",
          position: { x: 200, y: 60 },
          data: {
            label: "Trigger Uptime",
            nodeType: "trigger",
            url: "",
            method: "GET",
            body: "",
            headers: "{}",
            command: "",
            operator: "contains",
            value: "",
            path: "",
            provider: "discord",
            webhook_url: "",
            bot_token: "",
            chat_id: "",
            message: "",
          },
        },
        {
          id: "2",
          type: "http_request",
          position: { x: 200, y: 190 },
          data: {
            label: "Cek Endpoint",
            nodeType: "http_request",
            url: "https://httpbin.org/status/200",
            method: "GET",
            body: "",
            headers: "{}",
            timeout_secs: 10,
            command: "",
            operator: "contains",
            value: "",
            path: "",
            provider: "discord",
            webhook_url: "",
            bot_token: "",
            chat_id: "",
            message: "",
          },
        },
        {
          id: "3",
          type: "notify",
          position: { x: 430, y: 190 },
          data: {
            label: "Alert Discord",
            nodeType: "notify",
            url: "",
            method: "GET",
            body: "",
            headers: "{}",
            command: "",
            operator: "contains",
            value: "",
            path: "",
            provider: "discord",
            webhook_url: "{{ $env.DISCORD_WEBHOOK }}",
            bot_token: "",
            chat_id: "",
            message: "Service down: {{ $json.error }}",
          },
        },
      ],
      edges: [
        { id: "e1", source: "1", target: "2", source_handle: null },
        { id: "e2", source: "2", target: "3", source_handle: "error" },
      ],
    },
    {
      id: "tpl-webhook-telegram",
      name: "Webhook -> Filter Kondisi -> Telegram",
      desc: "Terima payload webhook custom, saring isi pesan, lalu kirim alert ke Telegram.",
      cron_expr: "",
      nodes: [
        {
          id: "1",
          type: "webhook",
          position: { x: 200, y: 60 },
          data: {
            label: "Order Hook",
            nodeType: "webhook",
            url: "",
            method: "GET",
            body: "",
            headers: "{}",
            command: "",
            operator: "contains",
            value: "",
            path: "order-masuk",
            provider: "discord",
            webhook_url: "",
            bot_token: "",
            chat_id: "",
            message: "",
          },
        },
        {
          id: "2",
          type: "condition",
          position: { x: 200, y: 190 },
          data: {
            label: "Filter Status",
            nodeType: "condition",
            url: "",
            method: "GET",
            body: "",
            headers: "{}",
            command: "",
            operator: "contains",
            value: "urgent",
            path: "",
            provider: "discord",
            webhook_url: "",
            bot_token: "",
            chat_id: "",
            message: "",
          },
        },
        {
          id: "3",
          type: "notify",
          position: { x: 120, y: 340 },
          data: {
            label: "Kirim Telegram",
            nodeType: "notify",
            url: "",
            method: "GET",
            body: "",
            headers: "{}",
            command: "",
            operator: "contains",
            value: "",
            path: "",
            provider: "telegram",
            webhook_url: "",
            bot_token: "{{ $env.TELEGRAM_TOKEN }}",
            chat_id: "{{ $env.TELEGRAM_CHAT_ID }}",
            message: "Alert webhook: {{input}}",
          },
        },
      ],
      edges: [
        { id: "e1", source: "1", target: "2", source_handle: null },
        { id: "e2", source: "2", target: "3", source_handle: "true" },
      ],
    },
    {
      id: "tpl-cron-shell",
      name: "Cron -> Shell Healthcheck",
      desc: "Jalankan pengecekan disk dan memori berkala menggunakan jadwal cron UTC.",
      cron_expr: "0 * * * *",
      nodes: [
        {
          id: "1",
          type: "trigger",
          position: { x: 200, y: 60 },
          data: {
            label: "Cron Tiap Jam",
            nodeType: "trigger",
            url: "",
            method: "GET",
            body: "",
            headers: "{}",
            command: "",
            operator: "contains",
            value: "",
            path: "",
            provider: "discord",
            webhook_url: "",
            bot_token: "",
            chat_id: "",
            message: "",
          },
        },
        {
          id: "2",
          type: "shell",
          position: { x: 200, y: 200 },
          data: {
            label: "Cek Disk & Uptime",
            nodeType: "shell",
            url: "",
            method: "GET",
            body: "",
            headers: "{}",
            command: "uptime && df -h /",
            timeout_secs: 15,
            operator: "contains",
            value: "",
            path: "",
            provider: "discord",
            webhook_url: "",
            bot_token: "",
            chat_id: "",
            message: "",
          },
        },
      ],
      edges: [{ id: "e1", source: "1", target: "2", source_handle: null }],
    },
    {
      id: "tpl-http-set-notify",
      name: "HTTP Fetch -> Set JSON Patch -> Notify",
      desc: "Ambil data JSON dari API, tambahkan metadata dengan Set, lalu kirim ringkasan.",
      cron_expr: "",
      nodes: [
        {
          id: "1",
          type: "trigger",
          position: { x: 200, y: 50 },
          data: {
            label: "Mulai",
            nodeType: "trigger",
            url: "",
            method: "GET",
            body: "",
            headers: "{}",
            command: "",
            operator: "contains",
            value: "",
            path: "",
            provider: "discord",
            webhook_url: "",
            bot_token: "",
            chat_id: "",
            message: "",
          },
        },
        {
          id: "2",
          type: "http_request",
          position: { x: 200, y: 170 },
          data: {
            label: "Fetch Data",
            nodeType: "http_request",
            url: "https://httpbin.org/json",
            method: "GET",
            body: "",
            headers: "{}",
            timeout_secs: 15,
            command: "",
            operator: "contains",
            value: "",
            path: "",
            provider: "discord",
            webhook_url: "",
            bot_token: "",
            chat_id: "",
            message: "",
          },
        },
        {
          id: "3",
          type: "set",
          position: { x: 200, y: 290 },
          data: {
            label: "Patch JSON",
            nodeType: "set",
            url: "",
            method: "GET",
            body: "",
            headers: "{}",
            json: '{"source":"noctflow","status":"ok"}',
            command: "",
            operator: "contains",
            value: "",
            path: "",
            provider: "discord",
            webhook_url: "",
            bot_token: "",
            chat_id: "",
            message: "",
          },
        },
        {
          id: "4",
          type: "notify",
          position: { x: 200, y: 410 },
          data: {
            label: "Notify Ringkasan",
            nodeType: "notify",
            url: "",
            method: "GET",
            body: "",
            headers: "{}",
            command: "",
            operator: "contains",
            value: "",
            path: "",
            provider: "discord",
            webhook_url: "{{ $env.DISCORD_WEBHOOK }}",
            bot_token: "",
            chat_id: "",
            message: "Sinkronisasi {{ $json.source }}: {{ $json.status }}",
          },
        },
      ],
      edges: [
        { id: "e1", source: "1", target: "2", source_handle: null },
        { id: "e2", source: "2", target: "3", source_handle: null },
        { id: "e3", source: "3", target: "4", source_handle: null },
      ],
    },
    {
      id: "tpl-ai-telegram",
      name: "Trigger -> AI Agent -> Telegram",
      desc: "Ringkas atau balas pesan otomatis menggunakan AI Agent lalu kirim hasilnya ke Telegram.",
      cron_expr: "",
      nodes: [
        {
          id: "1",
          type: "trigger",
          position: { x: 200, y: 50 },
          data: {
            label: "Mulai",
            nodeType: "trigger",
            url: "",
            method: "GET",
            body: "",
            headers: "{}",
            command: "",
            operator: "contains",
            value: "",
            path: "",
            provider: "discord",
            webhook_url: "",
            bot_token: "",
            chat_id: "",
            message: "",
          },
        },
        {
          id: "2",
          type: "ai_agent",
          position: { x: 200, y: 170 },
          data: {
            label: "AI Agent",
            nodeType: "ai_agent",
            base_url: "https://api.groq.com/openai/v1",
            model: "openai/gpt-oss-120b",
            api_key: "{{ $env.GROQ_API_KEY }}",
            system_prompt: "Kamu asisten singkat dan jelas.",
            prompt: "Ringkas teks ini: {{ $json.pesan }}",
            timeout_secs: 30,
          },
        },
        {
          id: "3",
          type: "notify",
          position: { x: 200, y: 290 },
          data: {
            label: "Kirim Telegram",
            nodeType: "notify",
            provider: "telegram",
            webhook_url: "",
            bot_token: "{{ $env.TELEGRAM_TOKEN }}",
            chat_id: "{{ $env.TELEGRAM_CHAT_ID }}",
            message: "{{ $json.content }}",
          },
        },
      ],
      edges: [
        { id: "e1", source: "1", target: "2", source_handle: null },
        { id: "e2", source: "2", target: "3", source_handle: null },
      ],
    },
    {
      id: "tpl-webhook-ai-discord",
      name: "Webhook -> AI Summary -> Discord",
      desc: "Terima payload webhook, ringkas dengan AI, lalu kirim laporan ke channel Discord.",
      cron_expr: "",
      nodes: [
        {
          id: "1",
          type: "webhook",
          position: { x: 200, y: 50 },
          data: {
            label: "Webhook Masuk",
            nodeType: "webhook",
            path: "ai-summary",
          },
        },
        {
          id: "2",
          type: "ai_agent",
          position: { x: 200, y: 170 },
          data: {
            label: "AI Summary",
            nodeType: "ai_agent",
            base_url: "https://api.groq.com/openai/v1",
            model: "openai/gpt-oss-120b",
            api_key: "{{ $env.GROQ_API_KEY }}",
            system_prompt: "Ringkas payload menjadi 2 kalimat.",
            prompt: "{{ $json.text }}",
            timeout_secs: 30,
          },
        },
        {
          id: "3",
          type: "notify",
          position: { x: 200, y: 290 },
          data: {
            label: "Alert Discord",
            nodeType: "notify",
            provider: "discord",
            webhook_url: "{{ $env.DISCORD_WEBHOOK }}",
            bot_token: "",
            chat_id: "",
            message: "{{ $json.content }}",
          },
        },
      ],
      edges: [
        { id: "e1", source: "1", target: "2", source_handle: null },
        { id: "e2", source: "2", target: "3", source_handle: null },
      ],
    },
    {
      id: "tpl-cron-ai-wa",
      name: "Cron -> AI Daily Report -> WhatsApp",
      desc: "Buat laporan harian otomatis sesuai jadwal cron lalu kirim ke WhatsApp.",
      cron_expr: "0 8 * * *",
      nodes: [
        {
          id: "1",
          type: "trigger",
          position: { x: 200, y: 50 },
          data: {
            label: "Jadwal Harian",
            nodeType: "trigger",
          },
        },
        {
          id: "2",
          type: "ai_agent",
          position: { x: 200, y: 170 },
          data: {
            label: "AI Report",
            nodeType: "ai_agent",
            base_url: "https://api.groq.com/openai/v1",
            model: "openai/gpt-oss-120b",
            api_key: "{{ $env.GROQ_API_KEY }}",
            system_prompt: "Buat pengingat pagi singkat.",
            prompt: "Buat checklist produktivitas hari ini.",
            timeout_secs: 30,
          },
        },
        {
          id: "3",
          type: "notify",
          position: { x: 200, y: 290 },
          data: {
            label: "Kirim WA",
            nodeType: "notify",
            provider: "whatsapp",
            webhook_url: "",
            bot_token: "",
            chat_id: "",
            message: "{{ $json.content }}",
          },
        },
      ],
      edges: [
        { id: "e1", source: "1", target: "2", source_handle: null },
        { id: "e2", source: "2", target: "3", source_handle: null },
      ],
    },
    {
      id: "tpl-http-cond-ai",
      name: "HTTP Fetch -> Condition -> AI -> Notify",
      desc: "Cek data API, saring dengan Condition, lalu analisis dengan AI sebelum kirim notifikasi.",
      cron_expr: "",
      nodes: [
        {
          id: "1",
          type: "trigger",
          position: { x: 200, y: 40 },
          data: { label: "Mulai", nodeType: "trigger" },
        },
        {
          id: "2",
          type: "http_request",
          position: { x: 200, y: 150 },
          data: {
            label: "Fetch API",
            nodeType: "http_request",
            url: "https://httpbin.org/json",
            method: "GET",
            headers: "{}",
            timeout_secs: 15,
          },
        },
        {
          id: "3",
          type: "condition",
          position: { x: 200, y: 260 },
          data: {
            label: "Cek Error",
            nodeType: "condition",
            operator: "contains",
            value: "error",
          },
        },
        {
          id: "4",
          type: "ai_agent",
          position: { x: 200, y: 370 },
          data: {
            label: "Analisis AI",
            nodeType: "ai_agent",
            base_url: "https://api.groq.com/openai/v1",
            model: "openai/gpt-oss-120b",
            api_key: "{{ $env.GROQ_API_KEY }}",
            system_prompt: "Jelaskan penyebab error dengan singkat.",
            prompt: "{{ $json }}",
            timeout_secs: 30,
          },
        },
        {
          id: "5",
          type: "notify",
          position: { x: 200, y: 480 },
          data: {
            label: "Notify Telegram",
            nodeType: "notify",
            provider: "telegram",
            bot_token: "{{ $env.TELEGRAM_TOKEN }}",
            chat_id: "{{ $env.TELEGRAM_CHAT_ID }}",
            message: "{{ $json.content }}",
          },
        },
      ],
      edges: [
        { id: "e1", source: "1", target: "2", source_handle: null },
        { id: "e2", source: "2", target: "3", source_handle: null },
        { id: "e3", source: "3", target: "4", source_handle: null },
        { id: "e4", source: "4", target: "5", source_handle: null },
      ],
    },
  ];

  let apiUrl = $state(localStorage.getItem("noct-api") || DEFAULT_API);
  let token = $state(localStorage.getItem("noct-token") || "");
  let user = $state({ name: "Dev", email: "dev@noctflow.local" });
  let authReady = $state(false);
  let lang = $state(initLang());
  const tx = (k) => DICT[lang]?.[k] ?? k;
  const tplPair = (tpl) => {
    const n = String(tpl.name || "");
    if (n.includes("Uptime")) return ["tpl1Title", "tpl1Desc"];
    if (n.includes("Telegram")) return ["tpl2Title", "tpl2Desc"];
    if (n.includes("Healthcheck")) return ["tpl3Title", "tpl3Desc"];
    if (n.includes("JSON Patch")) return ["tpl4Title", "tpl4Desc"];
    return null;
  };
  const tplName = (tpl) => { const p = tplPair(tpl); return p ? tx(p[0]) : tpl.name; };
  const tplDesc = (tpl) => { const p = tplPair(tpl); return p ? tx(p[1]) : tpl.desc; };

  let authTab = $state("login");
  let wfCron = $state("");
  let ghRepo = $state("");
  let authName = $state("");
  let authEmail = $state("");
  let authPassword = $state("");
  let showPass = $state(false);
  let authLoading = $state(false);
  let authError = $state("");
  let confirmDeleteId = $state(null);
  let authInfo = $state("");

  let nav = $state("editor");
  let theme = $state(localStorage.getItem("noct-theme") || "dark");
  let isDark = $derived(theme === "dark");
  let showGrid = $state(localStorage.getItem("noct-grid") !== "false");
  let showMiniMap = $state(localStorage.getItem("noct-minimap") !== "false");

  let nodeSearch = $state("");
  let wfSearch = $state("");
  let wfActive = $state(true);
  let wfInterval = $state(0);
  let workflowName = $state("Workflow Baru");
  let savedId = $state(null);
  let statusText = $state(tx("ready"));
  let statusKind = $state("idle");
  let logs = $state([]);
  let selectedId = $state(null);
  let workflows = $state([]);
  let allExecutions = $state([]);
  let liveLogs = $state([]);
  let credentials = $state([]);
  let dashboardStats = $state(null);

  let credName = $state("");
  let credService = $state("GitHub / API");
  let credSecret = $state("");

  let settingsTab = $state("akun");
  let editName = $state("");
  let apiInput = $state(apiUrl);
  let pingStatus = $state("");

  let copied = $state(false);
  let copiedCurl = $state(false);
  let saveMenuOpen = $state(false);
  let saveAsOpen = $state(false);
  let saveAsName = $state("");
  let importInputEl = $state(null);
  let testInput = $state('{"pesan":"tes"}');
  let testLoading = $state(false);
  let testResult = $state(null);
  let aiBuildOpen = $state(false);
  let aiBuildPrompt = $state("");
  let aiBuildBaseUrl = $state("https://api.openai.com/v1");
  let aiBuildModel = $state("gpt-4o-mini");
  let aiBuildCred = $state("");
  let aiBuildLoading = $state(false);
  let aiBuildError = $state("");
  let bugOpen = $state(false);
  let bugTitle = $state("");
  let bugDesc = $state("");
  let bugSteps = $state("");
  let bugIncludeMeta = $state(true);
  let bugLoading = $state(false);
  let bugError = $state("");
  let bugFallbackUrl = $state("");
  let toast = $state(null);
  let toastTimer = null;

  let tplQuery = $state("");
  let tplCat = $state("Semua");
  const tplCats = ["Semua", "AI Agent", "Monitoring", "Webhook", "Jadwal"];
  let filteredTemplates = $derived(
    TEMPLATES.filter((tpl) => {
      const name = tplName(tpl).toLowerCase();
      const desc = tplDesc(tpl).toLowerCase();
      const q = tplQuery.trim().toLowerCase();
      const matchQuery = !q || name.includes(q) || desc.includes(q);
      if (!matchQuery) return false;
      if (tplCat === "Semua") return true;
      if (tplCat === "AI Agent") return tpl.id.includes("ai") || tpl.nodes.some((n) => n.type === "ai_agent");
      if (tplCat === "Monitoring") return tpl.id.includes("uptime") || tpl.id.includes("http") || name.includes("health");
      if (tplCat === "Webhook") return tpl.id.includes("webhook") || tpl.nodes.some((n) => n.type === "webhook");
      if (tplCat === "Jadwal") return Boolean(tpl.cron_expr) || tpl.id.includes("cron");
      return true;
    })
  );

  $effect(() => {
    const onKey = (e) => {
      if (nav !== "editor") return;
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "s") {
        e.preventDefault();
        saveWorkflow();
      } else if ((e.ctrlKey || e.metaKey) && e.key === "Enter") {
        e.preventDefault();
        runWorkflow();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  let undoStack = [];
  let redoStack = [];
  function pushHistory() {
    undoStack.push(JSON.stringify({ nodes, edges }));
    if (undoStack.length > 30) undoStack.shift();
    redoStack = [];
  }
  function undoCanvas() {
    if (!undoStack.length) return;
    redoStack.push(JSON.stringify({ nodes, edges }));
    const prev = JSON.parse(undoStack.pop());
    nodes = prev.nodes;
    edges = prev.edges;
    showToast("Undo");
  }
  function redoCanvas() {
    if (!redoStack.length) return;
    undoStack.push(JSON.stringify({ nodes, edges }));
    const next = JSON.parse(redoStack.pop());
    nodes = next.nodes;
    edges = next.edges;
    showToast("Redo");
  }

  let savedAccounts = $state(
    JSON.parse(localStorage.getItem("noct-accounts") || "[]")
  );
  function rememberAccount(accUser, accToken) {
    if (!accUser?.email || !accToken) return;
    const list = savedAccounts.filter((a) => a.email !== accUser.email);
    list.unshift({ name: accUser.name, email: accUser.email, token: accToken });
    savedAccounts = list.slice(0, 5);
    localStorage.setItem("noct-accounts", JSON.stringify(savedAccounts));
  }
  async function switchAccount(acc) {
    if (!acc?.token) return;
    token = acc.token;
    localStorage.setItem("noct-token", token);
    await refreshAllData();
    showToast("Pindah ke " + acc.name);
  }
  function removeSavedAccount(email) {
    savedAccounts = savedAccounts.filter((a) => a.email !== email);
    localStorage.setItem("noct-accounts", JSON.stringify(savedAccounts));
  }

  let nodes = $state.raw([
    {
      id: "1",
      type: "noct",
      position: { x: 200, y: 100 },
      data: {
        label: "Trigger",
        nodeType: "trigger",
        url: "",
        method: "GET",
        body: "",
        headers: "{}",
        command: "",
        operator: "contains",
        value: "",
      },
    },
  ]);
  let edges = $state.raw([]);

  let selectedNode = $derived(nodes.find((n) => n.id === selectedId));
  let webhookUrl = $derived(savedId ? `${apiUrl}/webhook/${savedId}` : "");
  let curlCmd = $derived(
    webhookUrl
      ? `curl -X POST ${webhookUrl} -H "Content-Type: application/json" -d '{"pesan":"tes"}'`
      : "",
  );

  const palette = [
    {
      type: "trigger",
      label: "Trigger",
      desc: tx("descTrigger"),
      color: "#f59e0b",
      icon: Zap,
    },
    {
      type: "webhook",
      label: "Webhook",
      desc: "Endpoint /api/hooks/*",
      color: "#0ea5e9",
      icon: Webhook,
    },
    {
      type: "http_request",
      label: "HTTP Request",
      desc: "API, WA, TG, GitHub",
      color: "#38bdf8",
      icon: Send,
    },
    {
      type: "notify",
      label: "Notify",
      desc: "Discord / Telegram",
      color: "#6366f1",
      icon: Bell,
    },
    {
      type: "ai_agent",
      label: "AI Agent",
      desc: "OpenAI-compatible BYOK",
      color: "#64748b",
      icon: Cpu,
    },
    {
      type: "shell",
      label: "Shell",
      desc: tx("descShell"),
      color: "#22c55e",
      icon: Terminal,
    },
    {
      type: "condition",
      label: "Condition",
      desc: tx("descCondition"),
      color: "#a855f7",
      icon: GitBranch,
    },
    {
      type: "wait",
      label: "Wait",
      desc: tx("descWait"),
      color: "#f97316",
      icon: Clock,
    },
    {
      type: "set",
      label: "Set",
      desc: tx("descSet"),
      color: "#14b8a6",
      icon: Braces,
    },
  ];

  let filteredPalette = $derived(
    palette.filter((p) =>
      `${p.label} ${p.desc}`
        .toLowerCase()
        .includes(nodeSearch.trim().toLowerCase()),
    ),
  );

  let filteredWorkflows = $derived(
    workflows.filter((w) =>
      w.name.toLowerCase().includes(wfSearch.trim().toLowerCase()),
    ),
  );

  onMount(async () => {
    document.documentElement.setAttribute("data-theme", theme);
    document.documentElement.setAttribute("lang", lang);
    const params = new URLSearchParams(window.location.search);
    const ghToken = params.get("gh_token");
    if (ghToken) {
      token = ghToken;
      localStorage.setItem("noct-token", ghToken);
    }
    if (params.get("lang") || ghToken) {
      window.history.replaceState({}, "", window.location.pathname);
    }
    if (token) {
      await verifySession();
    } else {
      await checkAuthMode();
    }
    authReady = true;
  });

  $effect(() => {
    if (nav !== "executions" || !user || !token) return;
    fetchLiveLogs();
    const timer = setInterval(() => {
      fetchLiveLogs();
    }, 2000);
    return () => clearInterval(timer);
  });

  $effect(() => {
    selectedId;
    testResult = null;
  });

  function showToast(msg, kind = "success") {
    toast = { msg, kind };
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => (toast = null), 2600);
  }

  function authHeaders() {
    return {
      "Content-Type": "application/json",
      Authorization: `Bearer ${token}`,
    };
  }

  async function authMode() {
    try {
      const res = await fetch(`${apiUrl}/api/auth/status`);
      if (!res.ok) return null;
      return await res.json();
    } catch {
      return null;
    }
  }

  function goLanding(path) {
    const base = LANDING_URL.replace(/\/$/, "");
    window.location.href = `${base}${path}`;
  }

  async function checkAuthMode() {
    const mode = await authMode();
    if (!mode) return false;
    if (mode.needs_setup) {
      goLanding("/setup");
      return true;
    }
    if (mode.no_auth === true) {
      applyDevUser();
      return true;
    }
    return false;
  }

  function applyDevUser() {
    user = { name: "Dev", email: "dev@noctflow.local" };
    editName = user.name;
    refreshAllData();
  }

  async function handleAuthFailure() {
    const mode = await authMode();
    if (mode?.needs_setup) {
      goLanding("/setup");
      return;
    }
    if (mode?.no_auth === true) {
      applyDevUser();
      return;
    }
    goLanding("/login");
  }

  async function verifySession() {
    try {
      const res = await fetch(`${apiUrl}/api/auth/me`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!res.ok) {
        if (res.status === 401) await handleAuthFailure();
        token = "";
        user = { name: "Dev", email: "dev@noctflow.local" };
        localStorage.removeItem("noct-token");
        return;
      }
      user = await res.json();
      editName = user.name;
      await refreshAllData();
    } catch {
      authError = tx("connectBackend");
    }
  }

  async function refreshAllData() {
    if (!token) return;
    const [wfRes, exRes, crRes, dbRes] = await Promise.all([
      fetch(`${apiUrl}/api/workflows`, { headers: authHeaders() }),
      fetch(`${apiUrl}/api/executions`, { headers: authHeaders() }),
      fetch(`${apiUrl}/api/credentials`, { headers: authHeaders() }),
      fetch(`${apiUrl}/api/dashboard`, { headers: authHeaders() }),
    ]);
    if (wfRes.ok) workflows = await wfRes.json();
    if (exRes.ok) allExecutions = await exRes.json();
    if (crRes.ok) credentials = await crRes.json();
    if (dbRes.ok) dashboardStats = await dbRes.json();
  }

  async function handleAuthSubmit(e) {
    e.preventDefault();
    authError = "";
    authInfo = "";
    authLoading = true;
    try {
      const endpoint =
        authTab === "register" ? "/api/auth/register" : "/api/auth/login";
      const body =
        authTab === "register"
          ? { name: authName, email: authEmail, password: authPassword }
          : { email: authEmail, password: authPassword };

      const res = await fetch(`${apiUrl}${endpoint}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const data = await res.json();
      if (res.status === 401) {
        await handleAuthFailure();
        return;
      }
      if (!res.ok) throw new Error(data.error || tx("authFailed"));

      token = data.token;
      user = data.user;
      editName = user.name;
      localStorage.setItem("noct-token", token);
      rememberAccount(user, token);
      authPassword = "";
      await refreshAllData();
      showToast(`${user.name}`);
    } catch (err) {
      authError = err.message;
    } finally {
      authLoading = false;
    }
  }

  async function logout() {
    if (token) {
      await fetch(`${apiUrl}/api/auth/logout`, {
        method: "POST",
        headers: { Authorization: `Bearer ${token}` },
      }).catch(() => {});
    }
    token = "";
    user = null;
    workflows = [];
    allExecutions = [];
    credentials = [];
    dashboardStats = null;
    localStorage.removeItem("noct-token");
    nav = "editor";
    showToast(tx("logout"));
  }

  function switchLang(code) {
    lang = setLang(code);
    document.documentElement.setAttribute("lang", lang);
  }

  function miniNodeColor(n) {
    const t = n?.data?.nodeType;
    if (t === "trigger") return "#f59e0b";
    if (t === "webhook") return "#0ea5e9";
    if (t === "http_request") return "#38bdf8";
    if (t === "notify") return "#6366f1";
    if (t === "ai_agent") return "#64748b";
    if (t === "shell") return "#22c55e";
    if (t === "condition") return "#a855f7";
    if (t === "wait") return "#f97316";
    if (t === "set") return "#14b8a6";
    return "#71717a";
  }

  function toggleTheme() {
    theme = isDark ? "light" : "dark";
    localStorage.setItem("noct-theme", theme);
    document.documentElement.setAttribute("data-theme", theme);
  }

  function toggleGrid() {
    showGrid = !showGrid;
    localStorage.setItem("noct-grid", String(showGrid));
  }

  function toggleMiniMap() {
    showMiniMap = !showMiniMap;
    localStorage.setItem("noct-minimap", String(showMiniMap));
  }

  function copyWebhook() {
    if (!webhookUrl) return;
    navigator.clipboard.writeText(webhookUrl);
    copied = true;
    showToast("Webhook URL disalin");
    setTimeout(() => (copied = false), 1500);
  }

  function copyCurl() {
    if (!curlCmd) return;
    navigator.clipboard.writeText(curlCmd);
    copiedCurl = true;
    showToast("Perintah cURL disalin");
    setTimeout(() => (copiedCurl = false), 1500);
  }

  async function fetchLiveLogs() {
    try {
      const res = await fetch(`${apiUrl}/api/executions/live-logs`, {
        headers: authHeaders(),
      });
      if (res.ok) liveLogs = await res.json();
    } catch {}
  }

  function resetNodeErrors() {
    nodes = nodes.map((n) =>
      n.data?.hasError || n.data?.errorMessage
        ? { ...n, data: { ...n.data, hasError: false, errorMessage: "" } }
        : n,
    );
  }

  function applyNodeErrors(execLogs) {
    if (!Array.isArray(execLogs)) return;
    const errorMap = new Map();
    for (const l of execLogs) {
      const st = String(l?.status || "").toLowerCase();
      if ((st === "error" || st === "failed") && l?.node_id) {
        errorMap.set(String(l.node_id), String(l.output || "Node gagal"));
      }
    }
    nodes = nodes.map((n) => {
      const errMsg = errorMap.get(String(n.id));
      if (errMsg) {
        return {
          ...n,
          data: { ...n.data, hasError: true, errorMessage: errMsg },
        };
      }
      if (n.data?.hasError || n.data?.errorMessage) {
        return { ...n, data: { ...n.data, hasError: false, errorMessage: "" } };
      }
      return n;
    });
  }

  async function replayExecution(execId) {
    try {
      const res = await fetch(`${apiUrl}/api/executions/${execId}/replay`, {
        method: "POST",
        headers: authHeaders(),
      });
      const data = await res.json();
      if (!res.ok) return showToast(data.error || "Gagal replay", "error");
      if (savedId && data.workflow_id === savedId) {
        resetNodeErrors();
        const replayLogs = JSON.parse(data.logs_json || "[]");
        logs = replayLogs;
        applyNodeErrors(replayLogs);
      }
      showToast(
        `Replay selesai (${data.status})`,
        data.status === "success" ? "success" : "error",
      );
      await refreshAllData();
    } catch {
      showToast("Gagal koneksi ke backend", "error");
    }
  }

  async function pushToGithub() {
    if (!savedId) return showToast("Simpan workflow dulu");
    const repo = (
      ghRepo ||
      prompt("Repo GitHub (contoh: N0CT1C-S/noctflow-workflows)") ||
      ""
    ).trim();
    if (!repo) return;
    ghRepo = repo;
    try {
      const res = await fetch(
        `${apiUrl}/api/workflows/${savedId}/push-github`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({ repo }),
        },
      );
      const data = await res.json();
      if (!res.ok) return showToast(data.error || "Gagal push ke GitHub");
      showToast(`Tersimpan di ${data.repo}/${data.path}`);
    } catch {
      showToast("Gagal koneksi ke backend");
    }
  }

  function buildPayload(nameOverride) {
    return {
      name: (nameOverride || workflowName).trim() || "Workflow Baru",
      active: wfActive ? 1 : 0,
      interval_secs: Number(wfInterval) || 0,
      cron_expr: wfCron.trim(),
      nodes_json: JSON.stringify(
        nodes.map((n) => ({
          id: n.id,
          type: n.data.nodeType,
          position: n.position,
          data: { ...n.data, hasError: false, errorMessage: "" },
        })),
      ),
      edges_json: JSON.stringify(
        edges.map((e) => ({
          source: e.source,
          target: e.target,
          source_handle: e.sourceHandle || null,
        })),
      ),
    };
  }

  function newWorkflow() {
    if (nodes.length > 1 || edges.length > 0) {
      if (
        !confirm(
          "Buat workflow baru? Perubahan yang belum disimpan akan hilang.",
        )
      )
        return;
    }
    savedId = null;
    workflowName = `Workflow Baru ${workflows.length + 1}`;
    logs = [];
    selectedId = null;
    statusText = tx("ready");
    statusKind = "idle";
    nodes = [
      {
        id: "1",
        type: "noct",
        position: { x: 200, y: 100 },
        data: {
          label: "Trigger",
          nodeType: "trigger",
          url: "",
          method: "GET",
          body: "",
          headers: "{}",
          command: "",
          operator: "contains",
          value: "",
        },
      },
    ];
    edges = [];
    nav = "editor";
  }

  function useTemplate(tpl) {
    savedId = null;
    workflowName = tpl.name;
    wfCron = tpl.cron_expr || "";
    wfInterval = Number(tpl.interval_secs) || 0;
    selectedId = null;
    logs = [];
    nodes = tpl.nodes.map((n) => ({
      id: n.id,
      type: "noct",
      position: n.position,
      data: { ...n.data, hasError: false, errorMessage: "" },
    }));
    edges = tpl.edges.map((e) => ({
      id: e.id,
      source: e.source,
      target: e.target,
      sourceHandle: e.source_handle || null,
    }));
    nav = "editor";
    showToast(`Template "${tplName(tpl)}" dimuat`);
  }

  function normalizeWorkflowNodes(rawNodes) {
    return rawNodes.map((n, i) => ({
      id: String(n.id || i + 1),
      type: "noct",
      position:
        n.position &&
        typeof n.position.x === "number" &&
        typeof n.position.y === "number"
          ? n.position
          : { x: 200, y: 80 + i * 140 },
      data: {
        ...n.data,
        label: n.data?.label || n.type || "Node",
        nodeType: n.data?.nodeType || n.type || "trigger",
        url: n.data?.url || "",
        method: n.data?.method || "GET",
        body: n.data?.body || "",
        headers: n.data?.headers || "{}",
        command: n.data?.command || "",
        operator: n.data?.operator || "contains",
        value: n.data?.value || "",
        path: n.data?.path || "",
        provider: n.data?.provider || "discord",
        webhook_url: n.data?.webhook_url || "",
        bot_token: n.data?.bot_token || "",
        chat_id: n.data?.chat_id || "",
        message: n.data?.message || "",
        base_url: n.data?.base_url || "https://api.openai.com/v1",
        model: n.data?.model || "gpt-4o-mini",
        api_key: n.data?.api_key || "",
        system_prompt: n.data?.system_prompt || "",
        prompt: n.data?.prompt || "",
        hasError: false,
        errorMessage: "",
      },
    }));
  }

  function openWorkflow(wf) {
    savedId = wf.id;
    workflowName = wf.name;
    wfActive = wf.active !== 0;
    wfInterval = Number(wf.interval_secs) || 0;
    wfCron = wf.cron_expr || "";
    selectedId = null;
    logs = [];
    statusText = `Dibuka (${wf.id.slice(0, 8)})`;
    statusKind = "idle";

    const rawNodes = JSON.parse(wf.nodes_json || "[]");
    nodes = normalizeWorkflowNodes(rawNodes);

    const rawEdges = JSON.parse(wf.edges_json || "[]");
    edges = rawEdges.map((e, i) => ({
      id: e.id || `e-${e.source}-${e.target}-${i}`,
      source: String(e.source),
      target: String(e.target),
      sourceHandle: e.source_handle || e.sourceHandle || null,
    }));
    nav = "editor";
  }

  async function deleteWorkflow(id, e) {
    if (e) e.stopPropagation();
    confirmDeleteId = id;
    return;
  }

  async function executeDeleteWorkflow() {
    const id = confirmDeleteId;
    if (!id) return;
    confirmDeleteId = null;
    const res = await fetch(`${apiUrl}/api/workflows/${id}`, {
      method: "DELETE",
      headers: { Authorization: `Bearer ${token}` },
    });
    if (res.ok) {
      if (savedId === id) {
        savedId = null;
        workflowName = `Workflow Baru ${workflows.length + 1}`;
      }
      await refreshAllData();
      showToast("Workflow dihapus");
    }
  }

  let copiedNodes = $state([]);
  let copiedEdges = $state([]);

  function copySelectedNodes() {
    const selected = nodes.filter((n) => n.selected || n.id === selectedId);
    if (!selected.length) return;
    const ids = new Set(selected.map((n) => n.id));
    copiedNodes = selected.map((n) => JSON.parse(JSON.stringify(n)));
    copiedEdges = edges
      .filter((e) => ids.has(e.source) && ids.has(e.target))
      .map((e) => JSON.parse(JSON.stringify(e)));
    showToast(`${copiedNodes.length} node disalin`);
  }

  function pasteCopiedNodes() {
    if (!copiedNodes.length) return;
    const idMap = new Map();
    const base = Date.now();
    const newNodes = copiedNodes.map((n, i) => {
      const nid = String(base + i);
      idMap.set(n.id, nid);
      return {
        ...JSON.parse(JSON.stringify(n)),
        id: nid,
        selected: true,
        position: { x: n.position.x + 40, y: n.position.y + 40 },
      };
    });
    const newEdges = copiedEdges.map((e, i) => ({
      ...JSON.parse(JSON.stringify(e)),
      id: `e-${base}-${i}`,
      source: idMap.get(e.source),
      target: idMap.get(e.target),
    }));
    nodes = [...nodes.map((n) => ({ ...n, selected: false })), ...newNodes];
    edges = [...edges, ...newEdges];
    copiedNodes = newNodes.map((n) => JSON.parse(JSON.stringify(n)));
    selectedId = newNodes[0].id;
    showToast(`${newNodes.length} node ditempel`);
  }

  function handleCanvasKeydown(e) {
    const tag = e.target?.tagName?.toLowerCase();
    if (
      tag === "input" ||
      tag === "textarea" ||
      tag === "select" ||
      e.target?.isContentEditable
    )
      return;
    if (!(e.ctrlKey || e.metaKey)) return;
    const key = e.key.toLowerCase();
    if (key === "a") {
      if (nav !== "editor" || !nodes.length) return;
      e.preventDefault();
      nodes = nodes.map((n) => ({ ...n, selected: true }));
      selectedId = nodes[0].id;
      showToast(`${nodes.length} node dipilih`);
    } else if (key === "c") {
      if (nodes.some((n) => n.selected || n.id === selectedId)) {
        e.preventDefault();
        copySelectedNodes();
      }
    } else if (key === "v") {
      if (copiedNodes.length) {
        e.preventDefault();
        pushHistory();
        pasteCopiedNodes();
      }
    } else if (key === "d") {
      if (nav === "editor" && nodes.some((n) => n.selected || n.id === selectedId)) {
        e.preventDefault();
        pushHistory();
        copySelectedNodes();
        pasteCopiedNodes();
      }
    } else if (key === "z" && !e.shiftKey) {
      if (nav === "editor") {
        e.preventDefault();
        undoCanvas();
      }
    } else if ((key === "z" && e.shiftKey) || key === "y") {
      if (nav === "editor") {
        e.preventDefault();
        redoCanvas();
      }
    }
  }

  function autoLayout() {
    if (!nodes.length) return;
    pushHistory();
    const inDeg = new Map();
    const adj = new Map();
    for (const n of nodes) {
      inDeg.set(n.id, 0);
      adj.set(n.id, []);
    }
    for (const e of edges) {
      if (adj.has(e.source) && inDeg.has(e.target)) {
        adj.get(e.source).push(e.target);
        inDeg.set(e.target, inDeg.get(e.target) + 1);
      }
    }
    const levels = new Map();
    const queue = [];
    for (const [id, deg] of inDeg.entries()) {
      if (deg === 0) {
        levels.set(id, 0);
        queue.push(id);
      }
    }
    while (queue.length) {
      const cur = queue.shift();
      const lvl = levels.get(cur) || 0;
      for (const nxt of adj.get(cur) || []) {
        const nextLvl = Math.max(levels.get(nxt) ?? 0, lvl + 1);
        levels.set(nxt, nextLvl);
        inDeg.set(nxt, inDeg.get(nxt) - 1);
        if (inDeg.get(nxt) <= 0) queue.push(nxt);
      }
    }
    const groups = new Map();
    for (const n of nodes) {
      const lvl = levels.get(n.id) ?? 0;
      if (!groups.has(lvl)) groups.set(lvl, []);
      groups.get(lvl).push(n.id);
    }
    const pos = new Map();
    for (const [lvl, ids] of groups.entries()) {
      ids.forEach((id, i) => {
        pos.set(id, { x: 120 + lvl * 280, y: 100 + i * 140 });
      });
    }
    nodes = nodes.map((n) => ({ ...n, position: pos.get(n.id) || n.position }));
    showToast("Layout dirapikan");
  }

  function addNode(nodeType, label) {
    pushHistory();
    const id = String(Date.now());
    const col = nodes.length % 3;
    const row = Math.floor(nodes.length / 3);
    const position = { x: 180 + col * 260, y: 140 + row * 140 };
    nodes = [
      ...nodes,
      {
        id,
        type: "noct",
        position,
        data: {
          label,
          nodeType,
          url: "",
          method: "GET",
          body: "",
          headers: "{}",
          command: "",
          operator: "contains",
          value: "",
          path: nodeType === "webhook" ? "custom-hook" : "",
          provider: "discord",
          webhook_url: "",
          bot_token: "",
          chat_id: "",
          message: "",
          base_url: "https://api.openai.com/v1",
          model: "gpt-4o-mini",
          api_key: "",
          system_prompt: "",
          prompt: "",
          timeout_secs:
            nodeType === "ai_agent" ? 30 : nodeType === "shell" ? 30 : 15,
          hasError: false,
          errorMessage: "",
        },
      },
    ];
    selectedId = id;
  }

  function updateField(field, value) {
    if (!selectedId) return;
    nodes = nodes.map((n) =>
      n.id === selectedId ? { ...n, data: { ...n.data, [field]: value } } : n,
    );
  }

  function deleteSelected() {
    if (!selectedId) return;
    nodes = nodes.filter((n) => n.id !== selectedId);
    edges = edges.filter(
      (e) => e.source !== selectedId && e.target !== selectedId,
    );
    selectedId = null;
  }

  async function saveWorkflow() {
    saveMenuOpen = false;
    statusText = "Menyimpan...";
    statusKind = "running";

    const url = savedId
      ? `${apiUrl}/api/workflows/${savedId}`
      : `${apiUrl}/api/workflows`;
    const method = savedId ? "PUT" : "POST";

    const res = await fetch(url, {
      method,
      headers: authHeaders(),
      body: JSON.stringify(buildPayload()),
    });

    if (res.ok) {
      const data = await res.json();
      savedId = data.id;
      statusText = `Tersimpan (${savedId.slice(0, 8)})`;
      statusKind = "success";
      await refreshAllData();
      showToast("Berhasil disimpan");
      return true;
    }
    statusText = tx("saveFailed");
    statusKind = "error";
    showToast(tx("saveFailedToast"), "error");
    return false;
  }

  function openSaveAs() {
    saveMenuOpen = false;
    saveAsName = `${workflowName} Copy`;
    saveAsOpen = true;
  }

  async function confirmSaveAs() {
    const clean = saveAsName.trim();
    if (!clean) return;
    saveAsOpen = false;
    const res = await fetch(`${apiUrl}/api/workflows`, {
      method: "POST",
      headers: authHeaders(),
      body: JSON.stringify(buildPayload(clean)),
    });
    if (res.ok) {
      const data = await res.json();
      savedId = data.id;
      workflowName = clean;
      await refreshAllData();
      showToast(`Disimpan sebagai "${clean}"`);
    } else {
      showToast("Gagal menyimpan salinan", "error");
    }
  }

  function exportJson() {
    saveMenuOpen = false;
    const data = {
      name: workflowName.trim() || "Workflow Baru",
      active: wfActive ? 1 : 0,
      interval_secs: Number(wfInterval) || 0,
      cron_expr: wfCron.trim(),
      nodes: nodes.map((n) => ({
        id: n.id,
        type: n.data.nodeType,
        position: n.position,
        data: { ...n.data, hasError: false, errorMessage: "" },
      })),
      edges: edges.map((e) => ({
        id: e.id,
        source: e.source,
        target: e.target,
        source_handle: e.sourceHandle || null,
      })),
    };
    const blob = new Blob([JSON.stringify(data, null, 2)], {
      type: "application/json",
    });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `${workflowName.toLowerCase().replace(/\s+/g, "-") || "noctflow"}.json`;
    a.click();
    URL.revokeObjectURL(a.href);
    showToast("File JSON diunduh");
  }

  function triggerImportJson() {
    saveMenuOpen = false;
    importInputEl?.click();
  }

  async function handleImportJson(e) {
    const file = e.currentTarget?.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const parsed = JSON.parse(text);
      if (!parsed || typeof parsed !== "object") {
        throw new Error("Struktur JSON tidak valid");
      }
      const rawNodes = Array.isArray(parsed.nodes)
        ? parsed.nodes
        : typeof parsed.nodes_json === "string"
          ? JSON.parse(parsed.nodes_json)
          : null;
      const rawEdges = Array.isArray(parsed.edges)
        ? parsed.edges
        : typeof parsed.edges_json === "string"
          ? JSON.parse(parsed.edges_json)
          : [];
      if (!Array.isArray(rawNodes)) {
        throw new Error("Properti nodes harus berupa array");
      }
      if (!Array.isArray(rawEdges)) {
        throw new Error("Properti edges harus berupa array");
      }
      workflowName =
        typeof parsed.name === "string" && parsed.name.trim()
          ? parsed.name.trim()
          : workflowName;
      wfActive = parsed.active === undefined ? true : Boolean(parsed.active);
      wfInterval = Number(parsed.interval_secs) || 0;
      wfCron = typeof parsed.cron_expr === "string" ? parsed.cron_expr : "";
      savedId = null;
      selectedId = null;
      logs = [];
      nodes = normalizeWorkflowNodes(rawNodes);
      edges = rawEdges.map((edge, i) => ({
        id: edge.id || `e-${edge.source}-${edge.target}-${i}`,
        source: String(edge.source),
        target: String(edge.target),
        sourceHandle: edge.source_handle || edge.sourceHandle || null,
      }));
      statusText = "Diimpor dari JSON";
      statusKind = "idle";
      nav = "editor";
      showToast(`Workflow "${workflowName}" berhasil diimpor`);
    } catch (err) {
      showToast(err?.message || "File JSON tidak valid", "error");
    } finally {
      e.currentTarget.value = "";
    }
  }

  async function runWorkflow() {
    resetNodeErrors();
    const ok = await saveWorkflow();
    if (!ok || !savedId) return;

    statusText = "Menjalankan...";
    statusKind = "running";
    logs = [];

    const res = await fetch(`${apiUrl}/api/workflows/${savedId}/run`, {
      method: "POST",
      headers: authHeaders(),
      body: JSON.stringify({}),
    });

    if (res.ok) {
      const exec = await res.json();
      statusText =
        exec.status === "success" ? `Selesai (${exec.duration_ms}ms)` : tx("failedLabel");
      statusKind = exec.status === "success" ? "success" : "error";
      logs = JSON.parse(exec.logs_json || "[]");
      applyNodeErrors(logs);
      await refreshAllData();
      showToast(
        exec.status === "success" ? "Eksekusi selesai" : "Eksekusi gagal",
        exec.status === "success" ? "success" : "error",
      );
    } else {
      statusText = "Error server";
      statusKind = "error";
      showToast("Eksekusi gagal", "error");
    }
  }

  function openBugModal() {
    bugError = "";
    bugFallbackUrl = "";
    bugOpen = true;
  }

  function buildGithubFallbackUrl() {
    const title = bugTitle.trim() || "Laporan Bug NoctFlow";
    const parts = [`**Deskripsi**\n${bugDesc.trim()}`];
    if (bugSteps.trim()) parts.push(`**Langkah Reproduksi**\n${bugSteps.trim()}`);
    if (bugIncludeMeta) {
      parts.push(`**Info**\nVersi: NoctFlow v1.0 | Tab: ${nav} | Tema: ${theme}`);
    }
    return `https://github.com/N0CT1C-S/NoctFlow/issues/new?title=${encodeURIComponent(title)}&body=${encodeURIComponent(parts.join("\n\n"))}`;
  }

  async function submitBugReport(e) {
    e.preventDefault();
    bugError = "";
    bugFallbackUrl = "";
    if (!bugTitle.trim() || !bugDesc.trim()) {
      bugError = `${tx("bugTitleLabel")} dan deskripsi bug wajib diisi.`;
      return;
    }
    bugLoading = true;
    try {
      const res = await fetch(`${apiUrl}/api/bug-report`, {
        method: "POST",
        headers: authHeaders(),
        body: JSON.stringify({
          title: bugTitle.trim(),
          description: bugDesc.trim(),
          steps: bugSteps.trim() || null,
          meta: bugIncludeMeta ? `NoctFlow v1.0 | Tab: ${nav} | Tema: ${theme}` : null,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        bugError = data.error || "Gagal mengirim laporan bug.";
        return;
      }
      if (data.delivered) {
        bugOpen = false;
        bugTitle = "";
        bugDesc = "";
        bugSteps = "";
        showToast("Laporan bug berhasil terkirim. Terima kasih.");
      } else {
        bugFallbackUrl = data.fallback_url || buildGithubFallbackUrl();
      }
    } catch {
      bugError = "Tidak dapat terhubung ke backend. Gunakan fallback GitHub Issue.";
      bugFallbackUrl = buildGithubFallbackUrl();
    } finally {
      bugLoading = false;
    }
  }

  async function generateWorkflowWithAi(e) {
    e.preventDefault();
    aiBuildError = "";
    if (!aiBuildPrompt.trim()) {
      aiBuildError = "Tulis instruksi workflow terlebih dahulu.";
      return;
    }
    if (!aiBuildModel.trim()) {
      aiBuildError = "Model wajib diisi.";
      return;
    }
    aiBuildLoading = true;
    try {
      const res = await fetch(`${apiUrl}/api/ai/generate-workflow`, {
        method: "POST",
        headers: authHeaders(),
        body: JSON.stringify({
          prompt: aiBuildPrompt.trim(),
          base_url: aiBuildBaseUrl.trim() || "https://api.openai.com/v1",
          model: aiBuildModel.trim(),
          credential_name: aiBuildCred.trim() || null,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        aiBuildError = data.error || "Gagal generate workflow";
        return;
      }
      if (!Array.isArray(data.nodes) || !Array.isArray(data.edges)) {
        aiBuildError = "Struktur workflow hasil AI tidak valid.";
        return;
      }
      savedId = null;
      selectedId = null;
      logs = [];
      workflowName = (data.name || "Workflow AI").trim();
      wfCron = typeof data.cron_expr === "string" ? data.cron_expr : "";
      nodes = normalizeWorkflowNodes(data.nodes);
      edges = data.edges.map((edge, i) => ({
        id: edge.id || `e-${edge.source}-${edge.target}-${i}`,
        source: String(edge.source),
        target: String(edge.target),
        sourceHandle: edge.source_handle || edge.sourceHandle || null,
      }));
      statusText = "Dibuat dengan AI";
      statusKind = "success";
      aiBuildOpen = false;
      aiBuildPrompt = "";
      nav = "editor";
      showToast(`Workflow "${workflowName}" dimuat dari AI`);
    } catch {
      aiBuildError = "Gagal terhubung ke backend.";
    } finally {
      aiBuildLoading = false;
    }
  }

  async function testSelectedNode() {
    if (!selectedNode) return;
    let parsedInput = {};
    try {
      parsedInput = testInput.trim() ? JSON.parse(testInput) : {};
    } catch {
      showToast("Mock JSON input tidak valid", "error");
      return;
    }
    testLoading = true;
    testResult = null;
    try {
      const res = await fetch(`${apiUrl}/api/nodes/test`, {
        method: "POST",
        headers: authHeaders(),
        body: JSON.stringify({
          node: {
            id: selectedNode.id,
            type: selectedNode.data.nodeType,
            data: { ...selectedNode.data, hasError: false, errorMessage: "" },
          },
          input: parsedInput,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        testResult = {
          status: "error",
          duration_ms: 0,
          output: data.error || "Gagal menguji node",
        };
        return;
      }
      testResult = {
        status: data.log?.status || "ok",
        duration_ms: data.duration_ms || 0,
        output: data.log?.output || "",
      };
      const st = String(testResult.status).toLowerCase();
      nodes = nodes.map((n) =>
        n.id === selectedNode.id
          ? {
              ...n,
              data: {
                ...n.data,
                hasError: st === "error" || st === "failed",
                errorMessage:
                  st === "error" || st === "failed" ? testResult.output : "",
              },
            }
          : n,
      );
    } catch {
      testResult = {
        status: "error",
        duration_ms: 0,
        output: "Gagal koneksi ke backend",
      };
    } finally {
      testLoading = false;
    }
  }

  async function addCredential(e) {
    e.preventDefault();
    if (!credName.trim() || !credSecret.trim()) return;
    const res = await fetch(`${apiUrl}/api/credentials`, {
      method: "POST",
      headers: authHeaders(),
      body: JSON.stringify({
        name: credName,
        service: credService,
        secret: credSecret,
      }),
    });
    if (res.ok) {
      credName = "";
      credSecret = "";
      await refreshAllData();
      showToast("Credential tersimpan aman");
    }
  }

  async function deleteCredential(id) {
    if (!confirm("Hapus credential ini?")) return;
    const res = await fetch(`${apiUrl}/api/credentials/${id}`, {
      method: "DELETE",
      headers: { Authorization: `Bearer ${token}` },
    });
    if (res.ok) {
      await refreshAllData();
      showToast("Credential dihapus");
    }
  }

  async function testApiConnection() {
    const clean = apiInput.trim().replace(/\/$/, "") || DEFAULT_API;
    apiUrl = clean;
    localStorage.setItem("noct-api", clean);
    pingStatus = "Mengecek...";
    try {
      const res = await fetch(`${clean}/api/workflows`, {
        headers: token ? { Authorization: `Bearer ${token}` } : {},
      });
      pingStatus = res.ok ? "Terhubung" : `Status ${res.status}`;
    } catch {
      pingStatus = "Offline";
    }
  }

  function dotColor(kind) {
    if (kind === "success") return "#22c55e";
    if (kind === "error") return "#ef4444";
    if (kind === "running") return "#f59e0b";
    return "#71717a";
  }
</script>

<svelte:window
  onkeydown={handleCanvasKeydown}
  onclick={() => (saveMenuOpen = false)}
/>

{#if !authReady}
  <div
    class="h-screen flex flex-col items-center justify-center gap-5"
    style="background: var(--bg); color: var(--text);"
  >
    <NoctLogo size="lg" animated={true} />
    <div class="noct-loader-track">
      <div class="noct-loader-bar"></div>
    </div>
  </div>
{:else if !user}
  <div
    class="noct-auth-bg relative min-h-screen flex flex-col overflow-x-hidden"
    style="color: var(--text);"
  >
    <NetBg {isDark} />
    <header
      class="relative z-10 h-14 px-5 sm:px-8 border-b flex items-center justify-between shrink-0"
      style="border-color: var(--border); background: color-mix(in srgb, var(--bg) 86%, transparent);"
    >
      <div class="flex items-center">
        <NoctLogo size="md" />
      </div>

      <button
        type="button"
        onclick={toggleTheme}
        class="p-2 rounded-lg border cursor-pointer"
        style="background: var(--surface); border-color: var(--border); color: var(--text);"
        aria-label="Ganti tema"
      >
        {#if isDark}<Sun size={14} />{:else}<Moon size={14} />{/if}
      </button>
    </header>

    <main
      class="relative z-10 flex-1 flex items-center justify-center p-4 sm:p-8"
    >
      <div
        class="noct-auth-panel noct-login-enter w-full max-w-[1000px] rounded-2xl border overflow-hidden grid grid-cols-1 lg:grid-cols-12 shadow-2xl"
      >
        <section
          class="lg:col-span-7 p-6 sm:p-10 flex flex-col justify-between gap-7 lg:border-r"
          style="border-color: var(--border);"
        >
          <div class="flex flex-col gap-3.5">
            <div
              class="self-start inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full border text-[10px] font-mono uppercase tracking-wider"
              style="background: var(--surface-alt); border-color: var(--border); color: var(--text-muted);"
            >
              <Workflow size={12} /> Otomasi Tanpa Ribet
            </div>
            <h1
              class="text-2xl sm:text-[32px] font-semibold tracking-tight leading-[1.18]"
            >
              {tx("authHeroTitle")}
            </h1>
            <p
              class="text-xs sm:text-sm leading-relaxed max-w-lg"
              style="color: var(--text-muted);"
            >
              Dari webhook masuk, panggilan API, perintah shell berbatas waktu,
              hingga logika cabang — semua berjalan rapi di mesin sendiri tanpa
              bergantung cloud.
            </p>
          </div>

                    <div
            class="noct-auth-soft rounded-xl border p-4 sm:p-5 flex flex-col gap-3.5"
            onmouseleave={() => (flowLocked = false)}
          >
            <div
              class="flex items-center justify-between text-[10px] font-mono uppercase tracking-wider"
              style="color: var(--text-dim);"
            >
              <span>Contoh Alur</span>
              <span>3 Langkah</span>
            </div>

            <div class="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
              {#each flowSteps as step, idx}
                <button
                  type="button"
                  onclick={() => { activeFlowStep = step.id; flowLocked = true; }}
                  onmouseenter={() => { activeFlowStep = step.id; flowLocked = true; }}
                  class="flex-1 min-w-0 rounded-xl border p-3 flex flex-col gap-1 text-left cursor-pointer transition-all duration-200"
                  style="background: {activeFlowStep === step.id ? 'var(--surface-hover)' : 'var(--surface)'}; border-color: {activeFlowStep === step.id ? 'var(--accent, #D95F2B)' : 'var(--border)'}; transform: {activeFlowStep === step.id ? 'translateY(-1px)' : 'translateY(0)'};"
                >
                  <span class="inline-flex items-center gap-1.5 text-xs font-medium">
                    {#if step.id === 0}
                      <Zap size={13} style="color: {activeFlowStep === step.id ? '#D95F2B' : 'var(--text-muted)'};" />
                    {:else if step.id === 1}
                      <Terminal size={13} style="color: {activeFlowStep === step.id ? '#D95F2B' : 'var(--text-muted)'};" />
                    {:else}
                      <GitBranch size={13} style="color: {activeFlowStep === step.id ? '#D95F2B' : 'var(--text-muted)'};" />
                    {/if}
                    {step.title}
                  </span>
                  <span
                    class="text-[10px] font-mono truncate"
                    style="color: {activeFlowStep === step.id ? 'var(--text-muted)' : 'var(--text-dim)'};"
                  >
                    {step.desc}
                  </span>
                </button>

                {#if idx < flowSteps.length - 1}
                  <div
                    class="hidden sm:block w-5 h-px shrink-0 transition-colors duration-200"
                    style="background: {activeFlowStep > step.id ? 'var(--accent, #D95F2B)' : 'var(--border-strong)'};"
                  ></div>
                {/if}
              {/each}
            </div>

            <div
              class="rounded-lg border px-3 py-2.5 flex items-start gap-2.5"
              style="background: var(--surface); border-color: var(--border);"
            >
              <span
                class="w-6 h-6 rounded-md border flex items-center justify-center shrink-0 mt-0.5"
                style="background: var(--surface-alt); border-color: var(--border); color: var(--accent, #D95F2B);"
              >
                {#if activeFlowStep === 0}
                  <Zap size={12} />
                {:else if activeFlowStep === 1}
                  <Terminal size={12} />
                {:else}
                  <GitBranch size={12} />
                {/if}
              </span>
              <div class="flex flex-col gap-0.5 min-w-0">
                <div class="flex items-center gap-2">
                  <span class="text-[11px] font-semibold">{flowSteps[activeFlowStep].title}</span>
                  <span class="text-[10px] font-mono" style="color: var(--accent, #D95F2B);">
                    0{activeFlowStep + 1}/03
                  </span>
                </div>
                <p class="text-[11px] leading-relaxed" style="color: var(--text-muted);">
                  {flowSteps[activeFlowStep].desc}
                </p>
              </div>
            </div>
          </div>

          <div class="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
            <div
              class="noct-auth-soft rounded-xl border p-3 flex flex-col gap-1"
            >
              <Server size={14} style="color: var(--text-muted);" />
              <div class="font-medium mt-0.5">Cepat &amp; Lokal</div>
              <div class="text-[10px]" style="color: var(--text-dim);">
                Ditenagai Rust Axum
              </div>
            </div>
            <div
              class="noct-auth-soft rounded-xl border p-3 flex flex-col gap-1"
            >
              <Database size={14} style="color: var(--text-muted);" />
              <div class="font-medium mt-0.5">Data Utuh</div>
              <div class="text-[10px]" style="color: var(--text-dim);">
                Tersimpan di SQLite
              </div>
            </div>
            <div
              class="noct-auth-soft rounded-xl border p-3 flex flex-col gap-1"
            >
              <ShieldCheck size={14} style="color: var(--text-muted);" />
              <div class="font-medium mt-0.5">Akun Terpisah</div>
              <div class="text-[10px]" style="color: var(--text-dim);">
                Sesi token per user
              </div>
            </div>
          </div>
        </section>

        <section
          class="lg:col-span-5 p-6 sm:p-10 flex flex-col justify-center gap-5"
          style="background: color-mix(in srgb, var(--surface-alt) 50%, var(--surface));"
        >
          <div>
            <h2 class="text-lg font-semibold tracking-tight">
              {authTab === "login" ? tx("welcomeBack") : tx("startWorkspace")}
            </h2>
            <p
              class="text-xs mt-1 leading-relaxed"
              style="color: var(--text-muted);"
            >
              {authTab === "login" ? tx("descLogin") : tx("descRegister")}
            </p>
          </div>

          <div
            class="grid grid-cols-2 gap-1 p-1 rounded-xl border text-xs"
            style="background: var(--bg); border-color: var(--border);"
          >
            <button
              type="button"
              onclick={() => {
                authTab = "login";
                authError = "";
                authInfo = "";
              }}
              class="py-1.5 rounded-lg cursor-pointer font-medium"
              style="background: {authTab === 'login'
                ? 'var(--surface)'
                : 'transparent'}; color: {authTab === 'login'
                ? 'var(--text)'
                : 'var(--text-muted)'};"
            >
              {tx("login")}
            </button>
            <button
              type="button"
              onclick={() => {
                authTab = "register";
                authError = "";
                authInfo = "";
              }}
              class="py-1.5 rounded-lg cursor-pointer font-medium"
              style="background: {authTab === 'register'
                ? 'var(--surface)'
                : 'transparent'}; color: {authTab === 'register'
                ? 'var(--text)'
                : 'var(--text-muted)'};"
            >
              {tx("register")}
            </button>
          </div>

          <form
            onsubmit={handleAuthSubmit}
            class="flex flex-col gap-3.5 text-xs"
          >
            {#key authTab}
              <div class="noct-view-in flex flex-col gap-3.5">
                {#if authTab === "register"}
                  <div class="flex flex-col gap-1.5">
                    <span
                      class="text-[11px] font-medium"
                      style="color: var(--text-muted);"
                    >
                      {tx("fullName")}
                    </span>
                    <div class="relative">
                      <User
                        size={14}
                        class="absolute left-3.5 top-3"
                        style="color: var(--text-dim);"
                      />
                      <input
                        bind:value={authName}
                        placeholder={tx("yourName")}
                        required
                        class="w-full rounded-xl pl-9 pr-3 py-2.5 border outline-none"
                        style="background: var(--bg); border-color: var(--border); color: var(--text);"
                      />
                    </div>
                  </div>
                {/if}

                {#if authTab === "login" || authTab === "register"}
                  <div class="flex flex-col gap-1.5">
                    <span
                      class="text-[11px] font-medium"
                      style="color: var(--text-muted);"
                    >
                      Email
                    </span>
                    <div class="relative">
                      <Mail
                        size={14}
                        class="absolute left-3.5 top-3"
                        style="color: var(--text-dim);"
                      />
                      <input
                        type="email"
                        bind:value={authEmail}
                        placeholder="nama@email.com"
                        required
                        class="w-full rounded-xl pl-9 pr-3 py-2.5 border outline-none"
                        style="background: var(--bg); border-color: var(--border); color: var(--text);"
                      />
                    </div>
                  </div>
                {/if}

                {#if authTab === "login" || authTab === "register"}
                  <div class="flex flex-col gap-1.5">
                    <span
                      class="text-[11px] font-medium"
                      style="color: var(--text-muted);"
                    >
                      Password
                    </span>
                    <div class="relative">
                      <Lock
                        size={14}
                        class="absolute left-3.5 top-3"
                        style="color: var(--text-dim);"
                      />
                      <input
                        type={showPass ? "text" : "password"}
                        bind:value={authPassword}
                        placeholder="Minimal 6 karakter"
                        required
                        class="w-full rounded-xl pl-9 pr-9 py-2.5 border outline-none"
                        style="background: var(--bg); border-color: var(--border); color: var(--text);"
                      />
                      <button
                        type="button"
                        onclick={() => (showPass = !showPass)}
                        class="absolute right-3 top-2.5 cursor-pointer"
                        style="color: var(--text-dim);"
                        aria-label="Toggle password"
                      >
                        {#if showPass}<EyeOff size={14} />{:else}<Eye
                            size={14}
                          />{/if}
                      </button>
                    </div>
                  </div>
                {/if}
              </div>
            {/key}

            {#if authError}
              <div
                class="flex items-center gap-2 px-3 py-2 rounded-lg border text-rose-400 text-[11px]"
                style="background: rgba(244,63,94,0.08); border-color: rgba(244,63,94,0.25);"
              >
                <AlertCircle size={13} class="shrink-0" />
                <span>{authError}</span>
              </div>
            {/if}

            {#if authInfo}
              <div
                class="p-2.5 rounded-lg border text-[11px] font-mono break-all"
                style="background: var(--bg); border-color: var(--border);"
              >
                {authInfo}
              </div>
            {/if}

            <a
              href={`${apiUrl}/api/auth/github`}
              class="mt-1 py-2.5 rounded-xl border text-center text-xs font-semibold flex items-center justify-center gap-2 hover:opacity-90"
              style="background: var(--surface-alt); color: var(--text); border-color: var(--border);"
            >
              <svg
                width="14"
                height="14"
                viewBox="0 0 24 24"
                fill="currentColor"
              >
                <path
                  d="M12 2C6.477 2 2 6.484 2 12.017c0 4.425 2.865 8.18 6.839 9.504.5.092.682-.217.682-.483 0-.237-.008-.868-.013-1.703-2.782.605-3.369-1.343-3.369-1.343-.454-1.158-1.11-1.466-1.11-1.466-.908-.62.069-.608.069-.608 1.003.07 1.53 1.032 1.53 1.032.892 1.53 2.341 1.088 2.91.832.092-.647.35-1.088.636-1.338-2.22-.253-4.555-1.113-4.555-4.951 0-1.093.39-1.988 1.029-2.688-.103-.253-.446-1.272.098-2.65 0 0 .84-.27 2.75 1.026A9.564 9.564 0 0 1 12 6.844a9.59 9.59 0 0 1 2.504.337c1.909-1.296 2.747-1.027 2.747-1.027.546 1.379.202 2.398.1 2.651.64.7 1.028 1.595 1.028 2.688 0 3.848-2.339 4.695-4.566 4.943.359.309.678.92.678 1.855 0 1.338-.012 2.419-.012 2.747 0 .268.18.58.688.482A10.019 10.019 0 0 0 22 12.017C22 6.484 17.522 2 12 2z"
                />
              </svg>
              {tx("loginGithub")}
            </a>
            <button
              type="submit"
              disabled={authLoading}
              class="mt-1 py-2.5 rounded-xl font-semibold cursor-pointer hover:opacity-90 disabled:opacity-50"
              style="background: var(--accent); color: var(--accent-text);"
            >
              {#if authLoading}
                Memproses...
              {:else if authTab === "login"}
                Masuk ke NoctFlow
              {:else if authTab === "register"}
                Buat Akun{:else}
                Simpan Password Baru
              {/if}
            </button>
          </form>

          {#if authTab === "login" || authTab === "register"}
          {/if}

          <div
            class="flex items-center justify-between text-[11px] pt-2 border-t"
            style="color: var(--text-muted); border-color: var(--border);"
          >
            {#if authTab === "login"}
              <button
                type="button"
                onclick={() => {
                  authTab = "forgot";
                  authError = "";
                }}
                class="hover:underline cursor-pointer"
              >
                Lupa password?
              </button>
              <button
                type="button"
                onclick={() => {
                  authTab = "reset";
                  authError = "";
                }}
                class="hover:underline cursor-pointer"
              >
                Punya token reset?
              </button>
            {:else}
              <button
                type="button"
                onclick={() => {
                  authTab = "login";
                  authError = "";
                }}
                class="hover:underline cursor-pointer"
              >
                {tx("backToLogin")}
              </button>
            {/if}
          </div>
        </section>
      </div>
    </main>

    <footer
      class="relative z-10 py-3 px-6 text-center text-[11px]"
      style="color: var(--text-dim);"
    >
      Dibangun untuk alur kerja yang tenang, cepat, dan sepenuhnya dalam
      kendalimu.
    </footer>
  </div>
{:else}
  <div
    class="noct-ws-polish flex flex-col h-screen overflow-hidden"
    style="background: var(--bg); color: var(--text);"
  >
    <header
      class="h-14 px-3 sm:px-4 border-b flex items-center justify-between gap-2 shrink-0"
      style="background: var(--surface); border-color: var(--border);"
    >
      <div class="flex items-center gap-2.5 min-w-0">
        <button
          onclick={() => (nav = "dashboard")}
          class="flex items-center cursor-pointer shrink-0"
        >
          <NoctLogo size="sm" />
        </button>

        {#if nav === "editor"}
          <div class="hidden sm:flex items-center gap-2 mr-1">
            <button
              type="button"
              onclick={() => (wfActive = !wfActive)}
              data-tour="toggle"
              aria-label="Toggle status workflow"
              title={wfActive ? tx("scheduleOff") : tx("scheduleOn")}
              class="relative w-8 h-4.5 rounded-full transition-colors cursor-pointer shrink-0"
              style={wfActive
                ? "background: #22c55e;"
                : "background: var(--border-strong);"}
            >
              <span
                class="block w-3.5 h-3.5 rounded-full bg-white transition-transform"
                style={`transform: translateX(${wfActive ? "16px" : "2px"});`}
              ></span>
            </button>
            <div
              class="flex items-center h-7 px-2 rounded-lg border focus-within:border-[#D95F2B]"
              style="background: var(--surface); border-color: var(--border);"
              title={tx("intervalTitle")}
            >
              <input
                type="text"
                inputmode="numeric"
                value={wfInterval}
                oninput={(e) => {
                  const v = e.currentTarget.value.replace(/[^0-9]/g, "");
                  wfInterval = v === "" ? 0 : Number(v);
                }}
                class="w-8 bg-transparent text-xs font-mono text-right outline-none"
                style="color: var(--text);"
              />
              <input
                type="text"
                bind:value={wfCron}
                placeholder="cron"
                title="Cron UTC (contoh: 0 9 * * 1-5)"
                class="w-20 ml-1 pl-1.5 border-l bg-transparent text-[11px] font-mono outline-none"
                style="color: var(--text); border-color: var(--border);"
              />
              <button
                type="button"
                onclick={pushToGithub}
                title="Push workflow ke GitHub"
                class="ml-1 pl-1.5 border-l flex items-center gap-1 text-[11px] cursor-pointer hover:opacity-80"
                style="color: var(--text-muted); border-color: var(--border);"
              >
                <svg
                  width="12"
                  height="12"
                  viewBox="0 0 24 24"
                  fill="currentColor"
                >
                  <path
                    d="M12 2C6.477 2 2 6.484 2 12.017c0 4.425 2.865 8.18 6.839 9.504.5.092.682-.217.682-.483 0-.237-.008-.868-.013-1.703-2.782.605-3.369-1.343-3.369-1.343-.454-1.158-1.11-1.466-1.11-1.466-.908-.62.069-.608.069-.608 1.003.07 1.53 1.032 1.53 1.032.892 1.53 2.341 1.088 2.91.832.092-.647.35-1.088.636-1.338-2.22-.253-4.555-1.113-4.555-4.951 0-1.093.39-1.988 1.029-2.688-.103-.253-.446-1.272.098-2.65 0 0 .84-.27 2.75 1.026A9.564 9.564 0 0 1 12 6.844a9.59 9.59 0 0 1 2.504.337c1.909-1.296 2.747-1.027 2.747-1.027.546 1.379.202 2.398.1 2.651.64.7 1.028 1.595 1.028 2.688 0 3.848-2.339 4.695-4.566 4.943.359.309.678.92.678 1.855 0 1.338-.012 2.419-.012 2.747 0 .268.18.58.688.482A10.019 10.019 0 0 0 22 12.017C22 6.484 17.522 2 12 2z"
                  />
                </svg>
                {tx("sync")}
              </button>
              <span
                class="ml-1 text-[11px] font-mono select-none"
                style="color: var(--text-muted);"
              >
                s
              </span>
            </div>
          </div>
          <span style="color: var(--border-strong);">/</span>
          <input
            data-tour="name" bind:value={workflowName}
            class="rounded-lg px-2.5 py-1.5 text-xs border outline-none w-36 sm:w-48"
            style="background: var(--surface-alt); border-color: var(--border); color: var(--text);"
          />
          <div
            class="hidden md:flex items-center gap-1.5 px-2.5 py-1 rounded-full border text-[11px]"
            style="background: var(--surface-alt); border-color: var(--border); color: var(--text-muted);"
          >
            <span
              class="w-1.5 h-1.5 rounded-full"
              style="background: {dotColor(statusKind)};"
            ></span>
            <span>{statusText}</span>
          </div>
        {/if}
      </div>

      <div class="flex items-center gap-1.5 sm:gap-2 shrink-0">
        <button
          onclick={() => {
            nav = "settings";
            settingsTab = "akun";
          }}
          class="p-2 rounded-lg border cursor-pointer"
          style="background: var(--surface-alt); border-color: var(--border); color: var(--text);"
          aria-label={tx("settings")}
        >
          <Settings size={14} />
        </button>

        <button
          onclick={toggleTheme}
          class="p-2 rounded-lg border cursor-pointer"
          style="background: var(--surface-alt); border-color: var(--border); color: var(--text);"
          aria-label="Tema"
        >
          {#if isDark}<Sun size={14} />{:else}<Moon size={14} />{/if}
        </button>

        {#if nav === "editor"}
          <input
            type="file"
            accept=".json,application/json"
            bind:this={importInputEl}
            onchange={handleImportJson}
            class="hidden"
          />
          <button
            type="button"
            onclick={() => {
              aiBuildError = "";
              aiBuildOpen = true;
            }}
            class="hidden sm:flex items-center gap-1.5 px-2.5 py-1.5 text-xs rounded-lg border cursor-pointer font-medium"
            style="background: var(--surface); border-color: var(--border-strong); color: var(--text);"
            title={tx("aiBuildTitle")}
          >
            <span data-tour="ai-build" class="inline-flex items-center gap-1.5"><Cpu size={13} /> <span>{tx("aiBuild")}</span></span>
          </button>
          <button
            type="button"
            onclick={autoLayout}
            class="hidden sm:flex items-center gap-1.5 px-2.5 py-1.5 text-xs rounded-lg border cursor-pointer font-medium"
            style="background: var(--surface); border-color: var(--border); color: var(--text);"
            title="Rapikan posisi node"
          >
            <LayoutGrid size={13} /> <span>Layout</span>
          </button>
          <button
            type="button"
            onclick={triggerImportJson}
            class="hidden sm:flex items-center gap-1.5 px-2.5 py-1.5 text-xs rounded-lg border cursor-pointer font-medium"
            style="background: var(--surface); border-color: var(--border); color: var(--text);"
            data-tour="import"
            title="Import JSON workflow"
          >
            <Upload size={13} /> <span>{tx("importLabel")}</span>
          </button>
          <div
            class="relative flex"
            onclick={(e) => e.stopPropagation()}
            onkeydown={() => {}}
            role="group"
          >
            <button
              onclick={saveWorkflow}
              class="flex items-center gap-1.5 px-3 py-1.5 text-xs rounded-l-lg border cursor-pointer font-medium"
              style="background: var(--surface); border-color: var(--border); color: var(--text);"
            >
              <Save size={14} /> <span class="hidden sm:inline">{tx("save")}</span>
            </button>
            <button
              onclick={() => (saveMenuOpen = !saveMenuOpen)}
              class="px-2 py-1.5 rounded-r-lg border border-l-0 cursor-pointer"
              style="background: var(--surface); border-color: var(--border); color: var(--text-muted);"
              data-tour="run"
              aria-label={tx("saveOptions")}
            >
              <ChevronDown size={13} />
            </button>
            {#if saveMenuOpen}
              <div
                class="noct-pop absolute right-0 top-10 w-44 rounded-xl border p-1 shadow-xl z-50"
                style="background: var(--surface); border-color: var(--border);"
              >
                <button
                  onclick={openSaveAs}
                  class="w-full flex items-center gap-2 px-2.5 py-2 rounded-lg text-xs cursor-pointer text-left"
                >
                  <FilePlus size={13} /> {tx("saveAs")}
                </button>
                <button
                  onclick={exportJson}
                  class="w-full flex items-center gap-2 px-2.5 py-2 rounded-lg text-xs cursor-pointer text-left"
                >
                  <Download size={13} /> Export JSON
                </button>
                <button
                  onclick={triggerImportJson}
                  class="w-full flex items-center gap-2 px-2.5 py-2 rounded-lg text-xs cursor-pointer text-left"
                >
                  <Upload size={13} /> Import JSON
                </button>
              </div>
            {/if}
          </div>

          <button
            onclick={runWorkflow}
            class="flex items-center gap-1.5 px-3 py-1.5 text-xs rounded-lg cursor-pointer font-semibold"
            style="background: var(--accent); color: var(--accent-text);"
          >
            <Play size={14} /> {tx("run")}
          </button>
        {/if}
      </div>
    </header>

    <div class="flex flex-1 overflow-hidden">
      <nav
        class="w-14 sm:w-52 border-r p-2 flex flex-col justify-between gap-2 shrink-0 overflow-y-auto"
        style="background: var(--surface); border-color: var(--border);"
      >
        <div class="flex flex-col gap-1">
          <div data-tour="nav" class="flex flex-col gap-0.5">{#each [{ id: "dashboard", label: tx("navDashboard"), icon: LayoutGrid }, { id: "editor", label: tx("navEditor"), icon: Workflow }, { id: "workflows", label: tx("navWorkflows"), icon: ShieldCheck }, { id: "templates", label: tx("navTemplates"), icon: Layers }, { id: "executions", label: tx("navExecutions"), icon: History }, { id: "credentials", label: tx("navCredentials"), icon: KeyRound }, { id: "settings", label: tx("navSettings"), icon: Settings }] as item}
            {@const Icon = item.icon}
            <button
              onclick={() => (nav = item.id)}
              class="noct-btn flex items-center gap-2.5 px-2.5 py-2 rounded-lg text-xs font-medium cursor-pointer"
              style="background: {nav === item.id
                ? 'var(--surface-hover)'
                : 'transparent'}; color: {nav === item.id
                ? 'var(--text)'
                : 'var(--text-muted)'};"
            >
              <Icon size={15} class="shrink-0" />
              <span class="hidden sm:inline truncate">{item.label}</span>
            </button>
          {/each}
        </div>
        <div class="pt-2 border-t" style="border-color: var(--border);">
          <button
            type="button"
            onclick={openBugModal}
            class="noct-btn w-full flex items-center gap-2.5 px-2.5 py-2 rounded-lg text-xs font-medium cursor-pointer"
            style="color: var(--text-muted);"
            title={tx("reportBug")}
          >
            <Bug size={15} class="shrink-0" />
            <span class="hidden sm:inline truncate">{tx("reportBug")}</span>
          </button>
        </div>
      </nav>

      {#if nav === "editor"}
        <aside
          class="w-56 border-r p-3 flex flex-col gap-4 overflow-y-auto shrink-0 hidden md:flex"
          style="background: var(--surface); border-color: var(--border);"
        >
          <div class="flex flex-col gap-2">
            <div class="relative">
              <Search
                size={12}
                class="absolute left-2.5 top-2.5"
                style="color: var(--text-dim);"
              />
              <input
                bind:value={nodeSearch}
                data-tour="nodes"
                placeholder={tx("searchNode")}
                class="w-full rounded-lg pl-7 pr-2.5 py-1.5 text-xs border outline-none"
                style="background: var(--surface-alt); border-color: var(--border); color: var(--text);"
              />
            </div>

            {#each filteredPalette as item}
              {@const Icon = item.icon}
              <button
                onclick={() => addNode(item.type, item.label)}
                class="noct-card-lift flex items-center gap-2.5 p-2 rounded-xl border text-left cursor-pointer"
                style="background: var(--surface-alt); border-color: var(--border); color: var(--text);"
              >
                <div
                  class="w-7 h-7 rounded-lg border flex items-center justify-center shrink-0"
                  style="background: var(--surface); border-color: var(--border);"
                >
                  <Icon size={14} style="color: {item.color};" />
                </div>
                <div class="min-w-0">
                  <div class="text-xs font-medium">{item.label}</div>
                  <div
                    class="text-[10px] truncate"
                    style="color: var(--text-muted);"
                  >
                    {item.desc}
                  </div>
                </div>
              </button>
            {/each}
          </div>

          <div
            class="border-t pt-3 flex flex-col gap-1.5"
            style="border-color: var(--border);"
          >
            <div class="flex items-center justify-between px-1">
              <span
                class="text-[10px] font-semibold uppercase tracking-widest"
                style="color: var(--text-dim);"
              >
                {tx("saved")} ({workflows.length})
              </span>
              <button
                onclick={newWorkflow}
                class="flex items-center gap-1 text-[11px] cursor-pointer"
                style="color: var(--text-muted);"
              >
                <Plus size={12} /> {tx("new")}
              </button>
            </div>
            {#each workflows as wf}
              <div
                role="button"
                tabindex="0"
                onclick={() => openWorkflow(wf)}
                onkeydown={(e) => e.key === "Enter" && openWorkflow(wf)}
                class="flex items-center justify-between px-2.5 py-2 rounded-lg border text-xs cursor-pointer"
                style="background: {savedId === wf.id
                  ? 'var(--surface-hover)'
                  : 'var(--surface-alt)'}; border-color: {savedId === wf.id
                  ? 'var(--accent)'
                  : 'var(--border)'};"
              >
                <span class="truncate pr-2">{wf.name}</span>
                <button
                  onclick={(e) => deleteWorkflow(wf.id, e)}
                  class="cursor-pointer opacity-70 hover:text-rose-500"
                  aria-label={tx("delete")}
                >
                  <Trash2 size={13} />
                </button>
              </div>
            {/each}
          </div>
        </aside>

        <main
          class="flex-1 relative {statusKind === 'running'
            ? 'running-flow'
            : ''}"
          style="background: var(--canvas);"
        >
          <div data-tour="canvas" class="w-full h-full"><SvelteFlow
            bind:nodes
            bind:edges
            {nodeTypes}
            fitView
            colorMode={theme}
            proOptions={{ hideAttribution: true }}
            selectionOnDrag
            selectionMode="partial"
            panOnDrag={[1, 2]}
            onnodeclick={({ node }) => (selectedId = node.id)}
            onpaneclick={() => (selectedId = null)}
          >
            <Background
              variant="lines"
              gap={32}
              lineWidth={1}
              patternColor={isDark ? "rgba(255, 255, 255, 0.1)" : "rgba(15, 23, 42, 0.12)"}
            />
            <Controls />
            {#if showMiniMap}
              <MiniMap
                pannable
                zoomable
                nodeColor={miniNodeColor}
                nodeStrokeColor={miniNodeColor}
                nodeBorderRadius={4}
                nodeStrokeWidth={2}
              />
            {/if}
          </SvelteFlow></div>
        </main>

        <aside
          class="w-72 border-l p-3.5 flex flex-col gap-4 overflow-y-auto shrink-0 hidden lg:flex"
          style="background: var(--surface); border-color: var(--border);"
        >
          <div>
            <div
              data-tour="config"
              class="text-[10px] font-semibold uppercase tracking-widest mb-2"
              style="color: var(--text-dim);"
            >
              {tx("config")}
            </div>
            
            {#if selectedNode}
              {#key selectedNode.id}
                <div class="noct-inspector-in flex flex-col gap-2.5 text-xs">
                <span class="text-[11px]" style="color: var(--text-muted);">
                  Label
                </span>
                <input
                  value={selectedNode.data.label}
                  oninput={(e) => updateField("label", e.currentTarget.value)}
                  class="rounded-lg px-2.5 py-1.5 border outline-none"
                  style="background: var(--surface-alt); border-color: var(--border); color: var(--text);"
                />

                {#if selectedNode.data.hasError}
                  <div
                    class="flex items-start gap-2 px-2.5 py-2 rounded-lg border text-[11px]"
                    style="background: rgba(220,38,38,0.08); border-color: rgba(220,38,38,0.35); color: #ef4444;"
                  >
                    <AlertCircle size={13} class="shrink-0 mt-0.5" />
                    <span class="break-all">
                      {selectedNode.data.errorMessage || tx("nodeExecFailed")}
                    </span>
                  </div>
                {/if}

                {#if selectedNode.data.nodeType === "trigger"}
                  {#if webhookUrl}
                    <div class="flex gap-1.5">
                      <input
                        readonly
                        value={webhookUrl}
                        class="flex-1 rounded-lg px-2 py-1.5 border font-mono text-[10px]"
                        style="background: var(--surface-alt); border-color: var(--border);"
                      />
                      <button
                        onclick={copyWebhook}
                        class="px-2 rounded-lg border cursor-pointer"
                        style="border-color: var(--border);"
                      >
                        {#if copied}<Check size={13} />{:else}<Copy
                            size={13}
                          />{/if}
                      </button>
                    </div>
                    <pre
                      class="rounded-lg p-2 border font-mono text-[10px] whitespace-pre-wrap break-all"
                      style="background: var(--surface-alt); border-color: var(--border);">{curlCmd}</pre>
                    <button
                      onclick={copyCurl}
                      class="text-[10px] text-left underline cursor-pointer"
                      style="color: var(--text-muted);"
                    >
                      {copiedCurl ? "cURL tersalin" : "Salin cURL"}
                    </button>
                  {:else}
                    <p class="text-[11px]" style="color: var(--text-muted);">
                      {tx("saveFirstWebhook")}
                    </p>
                  {/if}
                {/if}

                {#if selectedNode.data.nodeType === "http_request"}
                  <select
                    value={selectedNode.data.method}
                    onchange={(e) =>
                      updateField("method", e.currentTarget.value)}
                    class="rounded-lg px-2.5 py-1.5 border"
                    style="background: var(--surface-alt); border-color: var(--border);"
                  >
                    <option value="GET">GET</option>
                    <option value="POST">POST</option>
                    <option value="PUT">PUT</option>
                    <option value="DELETE">DELETE</option>
                  </select>
                  <input
                    value={selectedNode.data.url}
                    oninput={(e) => updateField("url", e.currentTarget.value)}
                    placeholder="https://..."
                    class="rounded-lg px-2.5 py-1.5 border"
                    style="background: var(--surface-alt); border-color: var(--border);"
                  />
                  <textarea
                    rows="2"
                    placeholder={"Authorization: Bearer {{$env.TOKEN}}"}
                    class="rounded-lg px-2.5 py-1.5 border font-mono text-[10px]"
                    style="background: var(--surface-alt); border-color: var(--border);"
                    oninput={(e) =>
                      updateField("headers", e.currentTarget.value)}
                    >{selectedNode.data.headers ?? "{}"}</textarea
                  >
                  <textarea
                    value={selectedNode.data.body}
                    oninput={(e) => updateField("body", e.currentTarget.value)}
                    rows="2"
                    placeholder={"Body (gunakan {{input}} / {{$env.KEY}})"}
                    class="rounded-lg px-2.5 py-1.5 border font-mono text-[10px]"
                    style="background: var(--surface-alt); border-color: var(--border);"
                  ></textarea>
                  <div class="flex items-center justify-between gap-2">
                    <span class="text-[10px]" style="color: var(--text-muted);">
                      Timeout (detik, 1-60)
                    </span>
                    <input
                      type="number"
                      min="1"
                      max="60"
                      value={selectedNode.data.timeout_secs ?? 15}
                      oninput={(e) =>
                        updateField(
                          "timeout_secs",
                          Number(e.currentTarget.value) || 15,
                        )}
                      class="w-16 rounded-lg px-2 py-1 border text-xs text-right"
                      style="background: var(--surface-alt); border-color: var(--border);"
                    />
                  </div>
                {/if}

                {#if selectedNode.data.nodeType === "webhook"}
                  <label class="text-[10px]" style="color: var(--text-muted);">
                    Custom Path (POST /api/hooks/path)
                  </label>
                  <input
                    value={selectedNode.data.path || ""}
                    oninput={(e) => updateField("path", e.currentTarget.value)}
                    placeholder="order-masuk"
                    class="rounded-lg px-2.5 py-1.5 border font-mono text-[11px]"
                    style="background: var(--surface-alt); border-color: var(--border);"
                  />
                  {#if (selectedNode.data.path || "").trim()}
                    <div class="flex gap-1.5">
                      <input
                        readonly
                        value={`${apiUrl}/api/hooks/${selectedNode.data.path.trim().replace(/^\/+/, "")}`}
                        class="flex-1 rounded-lg px-2 py-1.5 border font-mono text-[10px]"
                        style="background: var(--surface-alt); border-color: var(--border);"
                      />
                      <button
                        onclick={() => {
                          navigator.clipboard.writeText(
                            `${apiUrl}/api/hooks/${selectedNode.data.path.trim().replace(/^\/+/, "")}`,
                          );
                          showToast("Webhook URL disalin");
                        }}
                        class="px-2 rounded-lg border cursor-pointer"
                        style="border-color: var(--border);"
                      >
                        <Copy size={13} />
                      </button>
                    </div>
                  {/if}
                {/if}

                {#if selectedNode.data.nodeType === "notify"}
                  <label class="text-[10px]" style="color: var(--text-muted);">
                    Platform
                  </label>
                  <select
                    value={selectedNode.data.provider || "discord"}
                    onchange={(e) =>
                      updateField("provider", e.currentTarget.value)}
                    class="rounded-lg px-2.5 py-1.5 border"
                    style="background: var(--surface-alt); border-color: var(--border);"
                  >
                    <option value="discord">Discord Webhook</option>
                    <option value="telegram">Telegram Bot</option>
                    <option value="whatsapp">WhatsApp</option>
                  </select>
                  {#if (selectedNode.data.provider || "discord") === "telegram"}
                    <input
                      value={selectedNode.data.bot_token || ""}
                      oninput={(e) =>
                        updateField("bot_token", e.currentTarget.value)}
                      placeholder={"Bot Token ({{ $env.TELEGRAM_TOKEN }})"}
                      class="rounded-lg px-2.5 py-1.5 border font-mono text-[11px]"
                      style="background: var(--surface-alt); border-color: var(--border);"
                    />
                    <input
                      value={selectedNode.data.chat_id || ""}
                      oninput={(e) =>
                        updateField("chat_id", e.currentTarget.value)}
                      placeholder={"Chat ID ({{ $env.TELEGRAM_CHAT_ID }})"}
                      class="rounded-lg px-2.5 py-1.5 border font-mono text-[11px]"
                      style="background: var(--surface-alt); border-color: var(--border);"
                    />
                  {:else}
                    <input
                      value={selectedNode.data.webhook_url || ""}
                      oninput={(e) =>
                        updateField("webhook_url", e.currentTarget.value)}
                      placeholder={"Discord URL ({{ $env.DISCORD_WEBHOOK }})"}
                      class="rounded-lg px-2.5 py-1.5 border font-mono text-[11px]"
                      style="background: var(--surface-alt); border-color: var(--border);"
                    />
                  {/if}
                  <textarea
                    value={selectedNode.data.message || ""}
                    oninput={(e) =>
                      updateField("message", e.currentTarget.value)}
                    rows="3"
                    placeholder={"Pesan (dukung {{input}}, {{$json.field}}, {{$env.NAMA}})"}
                    class="rounded-lg px-2.5 py-1.5 border font-mono text-[10px]"
                    style="background: var(--surface-alt); border-color: var(--border);"
                  ></textarea>
                  <div class="flex items-center justify-between gap-2">
                    <span class="text-[10px]" style="color: var(--text-muted);">
                      Timeout (detik, 1-60)
                    </span>
                    <input
                      type="number"
                      min="1"
                      max="60"
                      value={selectedNode.data.timeout_secs ?? 15}
                      oninput={(e) =>
                        updateField(
                          "timeout_secs",
                          Number(e.currentTarget.value) || 15,
                        )}
                      class="w-16 rounded-lg px-2 py-1 border text-xs text-right"
                      style="background: var(--surface-alt); border-color: var(--border);"
                    />
                  </div>
                {/if}

                {#if selectedNode.data.nodeType === "ai_agent"}
                  <span class="text-[10px]" style="color: var(--text-muted);">
                    Base URL (OpenAI-compatible)
                  </span>
                  <input
                    value={selectedNode.data.base_url ||
                      "https://api.openai.com/v1"}
                    oninput={(e) =>
                      updateField("base_url", e.currentTarget.value)}
                    placeholder="https://api.openai.com/v1"
                    class="rounded-lg px-2.5 py-1.5 border font-mono text-[11px]"
                    style="background: var(--surface-alt); border-color: var(--border);"
                  />
                  <span class="text-[10px]" style="color: var(--text-muted);">
                    Model
                  </span>
                  <input
                    value={selectedNode.data.model || ""}
                    oninput={(e) => updateField("model", e.currentTarget.value)}
                    placeholder="gpt-4o-mini / llama-3.3-70b-versatile / qwen2.5:1.5b"
                    class="rounded-lg px-2.5 py-1.5 border font-mono text-[11px]"
                    style="background: var(--surface-alt); border-color: var(--border);"
                  />
                  <span class="text-[10px]" style="color: var(--text-muted);">
                    API Key (gunakan {"{{ $env.NAMA }}"})
                  </span>
                  <input
                    value={selectedNode.data.api_key || ""}
                    oninput={(e) =>
                      updateField("api_key", e.currentTarget.value)}
                    placeholder={"{{ $env.OPENAI_API_KEY }}"}
                    class="rounded-lg px-2.5 py-1.5 border font-mono text-[11px]"
                    style="background: var(--surface-alt); border-color: var(--border);"
                  />
                  <span class="text-[10px]" style="color: var(--text-muted);">
                    System Prompt
                  </span>
                  <textarea
                    value={selectedNode.data.system_prompt || ""}
                    oninput={(e) =>
                      updateField("system_prompt", e.currentTarget.value)}
                    rows="2"
                    placeholder="Instruksi peran asisten"
                    class="rounded-lg px-2.5 py-1.5 border font-mono text-[10px]"
                    style="background: var(--surface-alt); border-color: var(--border);"
                  ></textarea>
                  <span class="text-[10px]" style="color: var(--text-muted);">
                    Prompt (dukung {"{{ $json.field }}"})
                  </span>
                  <textarea
                    value={selectedNode.data.prompt || ""}
                    oninput={(e) =>
                      updateField("prompt", e.currentTarget.value)}
                    rows="3"
                    placeholder={"Ringkas data ini: {{ $json.content }}"}
                    class="rounded-lg px-2.5 py-1.5 border font-mono text-[10px]"
                    style="background: var(--surface-alt); border-color: var(--border);"
                  ></textarea>
                  <div class="flex items-center justify-between gap-2">
                    <span class="text-[10px]" style="color: var(--text-muted);">
                      Timeout (detik, 1-30)
                    </span>
                    <input
                      type="number"
                      min="1"
                      max="30"
                      value={selectedNode.data.timeout_secs ?? 30}
                      oninput={(e) =>
                        updateField(
                          "timeout_secs",
                          Math.min(
                            30,
                            Math.max(1, Number(e.currentTarget.value) || 30),
                          ),
                        )}
                      class="w-16 rounded-lg px-2 py-1 border text-xs text-right"
                      style="background: var(--surface-alt); border-color: var(--border);"
                    />
                  </div>
                {/if}

                {#if selectedNode.data.nodeType === "wait"}
                  <label class="text-[10px]" style="color: var(--text-muted);">
                    Tunda (detik, maks 60)
                  </label>
                  <input
                    type="number"
                    min="1"
                    max="60"
                    value={selectedNode.data.seconds ?? 1}
                    oninput={(e) =>
                      updateField(
                        "seconds",
                        Number(e.currentTarget.value) || 1,
                      )}
                    class="rounded-lg px-2.5 py-1.5 border"
                    style="background: var(--surface-alt); border-color: var(--border);"
                  />
                {/if}

                {#if selectedNode.data.nodeType === "set"}
                  <label class="text-[10px]" style="color: var(--text-muted);">
                    JSON Patch (dukung {"{{ $json.field }}"})
                  </label>
                  <textarea
                    rows="4"
                    value={selectedNode.data.json ?? "{}"}
                    oninput={(e) => updateField("json", e.currentTarget.value)}
                    placeholder={'{"status":"ok"}'}
                    class="rounded-lg px-2.5 py-1.5 border font-mono text-[10px]"
                    style="background: var(--surface-alt); border-color: var(--border);"
                  ></textarea>
                {/if}

                {#if selectedNode.data.nodeType !== "trigger" && selectedNode.data.nodeType !== "webhook"}
                  <div
                    class="pt-2 mt-1 border-t flex flex-col gap-1.5"
                    style="border-color: var(--border);"
                  >
                    <div class="grid grid-cols-2 gap-1.5">
                      <div>
                        <label
                          class="text-[10px] block mb-0.5"
                          style="color: var(--text-muted);"
                        >
                          Retry (0-5)
                        </label>
                        <input
                          type="number"
                          min="0"
                          max="5"
                          value={selectedNode.data.retries ?? 0}
                          oninput={(e) =>
                            updateField(
                              "retries",
                              Number(e.currentTarget.value) || 0,
                            )}
                          class="w-full rounded-lg px-2 py-1 border text-xs"
                          style="background: var(--surface-alt); border-color: var(--border);"
                        />
                      </div>
                      <div>
                        <label
                          class="text-[10px] block mb-0.5"
                          style="color: var(--text-muted);"
                        >
                          Delay (ms)
                        </label>
                        <input
                          type="number"
                          min="100"
                          max="10000"
                          step="100"
                          value={selectedNode.data.retry_delay_ms ?? 1000}
                          oninput={(e) =>
                            updateField(
                              "retry_delay_ms",
                              Number(e.currentTarget.value) || 1000,
                            )}
                          class="w-full rounded-lg px-2 py-1 border text-xs"
                          style="background: var(--surface-alt); border-color: var(--border);"
                        />
                      </div>
                    </div>
                    <div class="flex items-center justify-between pt-1">
                      <span class="text-[11px]" style="color: var(--text-muted);">
                        Continue on Fail
                      </span>
                      <button
                        type="button"
                        role="switch"
                        aria-checked={Boolean(selectedNode.data.continue_on_fail)}
                        onclick={() =>
                          updateField(
                            "continue_on_fail",
                            !selectedNode.data.continue_on_fail,
                          )}
                        class="relative inline-flex h-5 w-9 shrink-0 cursor-pointer items-center rounded-full border transition-colors duration-200"
                        style="background: {selectedNode.data.continue_on_fail ? '#D95F2B' : 'var(--surface-alt)'}; border-color: {selectedNode.data.continue_on_fail ? '#D95F2B' : 'var(--border-strong)'};"
                      >
                        <span
                          class="pointer-events-none inline-block h-3.5 w-3.5 rounded-full bg-white transition-transform duration-200"
                          style="transform: translateX({selectedNode.data.continue_on_fail ? '17px' : '2px'});"
                        ></span>
                      </button>
                    </div>
                  </div>
                {/if}

                {#if selectedNode.data.nodeType === "condition"}
                  <select
                    value={selectedNode.data.operator || "contains"}
                    onchange={(e) =>
                      updateField("operator", e.currentTarget.value)}
                    class="rounded-lg px-2.5 py-1.5 border"
                    style="background: var(--surface-alt); border-color: var(--border);"
                  >
                    <option value="contains">Contains</option>
                    <option value="equals">Equals</option>
                    <option value="not_contains">Not Contains</option>
                    <option value="not_empty">Not Empty</option>
                  </select>
                  <input
                    value={selectedNode.data.value || ""}
                    oninput={(e) => updateField("value", e.currentTarget.value)}
                    placeholder="Nilai pembanding"
                    class="rounded-lg px-2.5 py-1.5 border"
                    style="background: var(--surface-alt); border-color: var(--border);"
                  />
                {/if}

                {#if selectedNode.data.nodeType === "shell"}
                  <textarea
                    value={selectedNode.data.command}
                    oninput={(e) =>
                      updateField("command", e.currentTarget.value)}
                    rows="3"
                    placeholder={"Perintah (dukung {{$env.NAMA}})"}
                    class="rounded-lg px-2.5 py-1.5 border font-mono text-[10px]"
                    style="background: var(--surface-alt); border-color: var(--border);"
                  ></textarea>
                  <div class="flex items-center justify-between gap-2">
                    <span class="text-[10px]" style="color: var(--text-muted);">
                      Timeout (detik, 1-60)
                    </span>
                    <input
                      type="number"
                      min="1"
                      max="60"
                      value={selectedNode.data.timeout_secs ?? 30}
                      oninput={(e) =>
                        updateField(
                          "timeout_secs",
                          Number(e.currentTarget.value) || 30,
                        )}
                      class="w-16 rounded-lg px-2 py-1 border text-xs text-right"
                      style="background: var(--surface-alt); border-color: var(--border);"
                    />
                  </div>
                {/if}

                <div
                  class="pt-2 mt-1 border-t flex flex-col gap-2"
                  style="border-color: var(--border);"
                >
                  <span
                    class="text-[10px] font-semibold uppercase tracking-widest"
                    style="color: var(--text-dim);"
                  >
                    Test 1 Node
                  </span>
                  <textarea
                    rows="2"
                    bind:value={testInput}
                    placeholder={'{"pesan":"tes"}'}
                    class="rounded-lg px-2.5 py-1.5 border font-mono text-[10px]"
                    style="background: var(--surface-alt); border-color: var(--border); color: var(--text);"
                  ></textarea>
                  <button
                    type="button"
                    onclick={testSelectedNode}
                    disabled={testLoading}
                    class="flex items-center justify-center gap-1.5 py-1.5 rounded-lg border text-xs font-medium cursor-pointer disabled:opacity-50"
                    style="background: var(--surface-alt); border-color: var(--border-strong); color: var(--text);"
                  >
                    <Play size={12} />
                    {testLoading ? "Menguji..." : tx("testNode")}
                  </button>
                  {#if testResult}
                    <div
                      class="p-2 rounded-lg border text-[10px]"
                      style="background: var(--surface-alt); border-color: {testResult.status ===
                      'error'
                        ? '#dc2626'
                        : 'var(--border)'};"
                    >
                      <div
                        class="flex items-center justify-between mb-1 font-mono"
                      >
                        <span
                          class="uppercase"
                          style="color: {testResult.status === 'error'
                            ? '#ef4444'
                            : '#22c55e'};"
                        >
                          {testResult.status}
                        </span>
                        <span style="color: var(--text-dim);">
                          {testResult.duration_ms}ms
                        </span>
                      </div>
                      <pre
                        class="whitespace-pre-wrap break-words font-mono text-[11px] leading-relaxed max-h-32 overflow-y-auto"
                        style="color: var(--text-muted);">{testResult.output}</pre>
                    </div>
                  {/if}
                </div>

                <button
                  onclick={deleteSelected}
                  class="noct-btn flex items-center justify-center gap-1.5 py-2 rounded-lg border cursor-pointer text-xs font-medium text-rose-400 transition-colors hover:bg-rose-500/10 hover:border-rose-500/40"
                  style="background: transparent; border-color: rgba(244, 63, 94, 0.25);"
                >
                  <Trash2 size={13} /> {tx("deleteNode")}
                </button>
                </div>
              {/key}
            {:else}
              <p class="text-xs" style="color: var(--text-muted);">
                {tx("selectNode")}
              </p>
            {/if}
          </div>

          <div class="border-t pt-3.5 px-1" style="border-color: var(--border);">
            <div class="flex items-center justify-between mb-2">
              <span
                class="text-[10px] font-semibold uppercase tracking-widest"
                style="color: var(--text-dim);"
              >
                {tx("executionLogs")}
              </span>
              {#if logs.length > 0}
                <button
                  onclick={() => (logs = [])}
                  class="text-[10px] flex items-center gap-1 cursor-pointer"
                  style="color: var(--text-muted);"
                >
                  <RotateCcw size={11} /> Clear
                </button>
              {/if}
            </div>
            {#if logs.length === 0}
              <p class="text-xs" style="color: var(--text-dim);">
                {tx("noOutput")}
              </p>
            {:else}
              <div class="flex flex-col gap-2">
                {#each logs as log}
                  <div
                    class="p-3 rounded-lg border text-xs leading-relaxed"
                    style="background: var(--surface); border-color: var(--border);"
                  >
                    <div class="flex items-center justify-between mb-1">
                      <span class="font-medium text-[11px]">
                        {log.node_type}
                      </span>
                      <div class="flex items-center gap-2">
                        <span class="text-[10px] font-mono uppercase">
                          {log.status}
                        </span>
                        <button
                          type="button"
                          onclick={() => {
                            navigator.clipboard?.writeText(String(log.output ?? ""));
                            showToast("Output disalin");
                          }}
                          class="text-[10px] px-1.5 py-0.5 rounded border cursor-pointer hover:opacity-80"
                          style="border-color: var(--border); color: var(--text-muted);"
                        >
                          Copy
                        </button>
                      </div>
                    </div>
                    <pre
                      class="whitespace-pre-wrap break-all font-mono text-[10px]"
                      style="color: var(--text-muted);">{log.output}</pre>
                  </div>
                {/each}
              </div>
            {/if}
          </div>
        </aside>
      {:else if nav === "dashboard"}
        <div
          class="noct-view-in flex-1 p-6 overflow-y-auto flex flex-col gap-6"
        >
          <div class="flex items-center justify-between">
            <div>
              <h2 class="text-lg font-semibold">{tx("navDashboard")}</h2>
              <p class="text-xs" style="color: var(--text-muted);">
                {tx("dashSub")}
              </p>
            </div>
            <button
              onclick={newWorkflow}
              class="px-3.5 py-2 rounded-lg text-xs font-semibold cursor-pointer"
              style="background: var(--accent); color: var(--accent-text);"
            >
              + {tx("newWorkflow")}
            </button>
          </div>
          <div class="grid grid-cols-2 lg:grid-cols-5 gap-3">
            {#each [[tx("totalWorkflow"), dashboardStats?.total_workflows ?? 0], [tx("activeLabel"), dashboardStats?.active_workflows ?? 0], [tx("totalExec"), dashboardStats?.total_executions ?? 0], [tx("successLabel"), dashboardStats?.successful_executions ?? 0], [tx("failedLabel"), dashboardStats?.failed_executions ?? 0]] as [label, val]}
              <div
                class="noct-card-lift p-4 rounded-xl border"
                style="background: var(--surface); border-color: var(--border);"
              >
                <div class="text-[11px]" style="color: var(--text-muted);">
                  {label}
                </div>
                <div class="text-2xl font-semibold mt-1">{val}</div>
              </div>
            {/each}
          </div>
        </div>
      {:else if nav === "workflows"}
        <div
          class="noct-view-in flex-1 p-6 overflow-y-auto flex flex-col gap-4"
        >
          <div class="flex items-center justify-between gap-3">
            <h2 class="text-lg font-semibold">{tx("navWorkflows")}</h2>
            <input
              bind:value={wfSearch}
              placeholder={tx("searchWorkflow")}
              class="rounded-lg px-3 py-1.5 text-xs border w-56"
              style="background: var(--surface); border-color: var(--border);"
            />
          </div>
          <div class="flex flex-col gap-2">
            {#each filteredWorkflows as wf}
              <div
                class="noct-card-lift flex items-center justify-between p-3.5 rounded-xl border"
                style="background: var(--surface); border-color: var(--border);"
              >
                <div>
                  <div class="text-sm font-medium">{wf.name}</div>
                  <div
                    class="text-[11px] font-mono"
                    style="color: var(--text-muted);"
                  >
                    {wf.id}
                  </div>
                </div>
                <div class="flex gap-2">
                  <button
                    onclick={() => openWorkflow(wf)}
                    class="px-3 py-1.5 rounded-lg border text-xs cursor-pointer"
                    style="border-color: var(--border);"
                  >
                    {tx("open")}
                  </button>
                  <button
                    onclick={(e) => deleteWorkflow(wf.id, e)}
                    class="px-3 py-1.5 rounded-lg border text-xs cursor-pointer hover:text-rose-500"
                    style="border-color: var(--border);"
                  >
                    {tx("delete")}
                  </button>
                </div>
              </div>
            {/each}
          </div>
        </div>
      {:else if nav === "templates"}
        <div class="noct-view-in flex-1 p-6 overflow-y-auto flex flex-col gap-4">
          <div class="flex flex-col md:flex-row gap-3 md:items-center md:justify-between">
            <input
              bind:value={tplQuery}
              placeholder="Cari template..."
              class="w-full md:w-72 rounded-lg px-3 py-2 text-xs border"
              style="background: var(--surface); border-color: var(--border); color: var(--text);"
            />
            <div class="flex flex-wrap gap-1.5">
              {#each tplCats as cat}
                <button
                  type="button"
                  onclick={() => (tplCat = cat)}
                  class="px-3 py-1.5 rounded-lg text-xs border cursor-pointer"
                  style={tplCat === cat
                    ? "background: var(--accent); color: var(--accent-text); border-color: var(--accent);"
                    : "background: var(--surface); color: var(--text-muted); border-color: var(--border);"}
                >
                  {cat}
                </button>
              {/each}
            </div>
          </div>
          {#if filteredTemplates.length === 0}
            <div class="text-xs py-10 text-center" style="color: var(--text-muted);">
              Template tidak ditemukan.
            </div>
          {:else}
            <div class="grid grid-cols-1 md:grid-cols-2 gap-4 content-start">
              {#each filteredTemplates as tpl}
                <div
                  class="noct-card-lift p-5 rounded-xl border flex flex-col gap-3"
                  style="background: var(--surface); border-color: var(--border);"
                >
                  <div class="text-sm font-semibold">{tplName(tpl)}</div>
                  <p class="text-xs" style="color: var(--text-muted);">
                    {tplDesc(tpl)}
                  </p>
                  <button
                    onclick={() => useTemplate(tpl)}
                    class="self-start px-3.5 py-1.5 rounded-lg text-xs font-semibold cursor-pointer"
                    style="background: var(--accent); color: var(--accent-text);"
                  >
                    {tx("useTemplate")}
                  </button>
                </div>
              {/each}
            </div>
          {/if}
        </div>
      {:else if nav === "executions"}
        <div
          class="noct-view-in flex-1 p-6 overflow-y-auto flex flex-col gap-3"
        >
          <div class="flex items-center justify-between">
            <h2 class="text-lg font-semibold">{tx("execHistory")}</h2>
            <button
              type="button"
              onclick={fetchLiveLogs}
              class="flex items-center gap-1.5 px-2.5 py-1 rounded border text-xs cursor-pointer hover:opacity-80"
              style="background: var(--surface); border-color: var(--border);"
            >
              <RefreshCw size={12} /> {tx("loadLiveLogs")}
            </button>
          </div>
          {#if liveLogs.length > 0}
            <div
              class="p-3 rounded-xl border font-mono text-[11px] max-h-40 overflow-y-auto whitespace-pre-wrap"
              style="background: var(--surface-alt); border-color: var(--border); color: var(--text-muted);"
            >
              {#each liveLogs as line}
                <div>{line}</div>
              {/each}
            </div>
          {/if}
          {#each allExecutions as ex}
            <div
              class="p-4 rounded-xl border flex flex-col gap-2"
              style="background: var(--surface); border-color: var(--border);"
            >
              <div class="flex items-center justify-between text-xs">
                <span class="font-mono">
                  {ex.id.slice(0, 8)} • wf {ex.workflow_id.slice(0, 8)}
                </span>
                <div class="flex items-center gap-2">
                  <span class="font-mono">
                    {ex.status} • {ex.duration_ms}ms
                  </span>
                  <button
                    type="button"
                    onclick={() => replayExecution(ex.id)}
                    class="px-2 py-0.5 rounded border text-[11px] cursor-pointer hover:opacity-80"
                    style="background: var(--surface-alt); border-color: var(--border);"
                  >
                    Replay
                  </button>
                </div>
              </div>
              <pre
                class="text-[11px] font-mono whitespace-pre-wrap break-all"
                style="color: var(--text-muted);">{ex.logs_json}</pre>
            </div>
          {/each}
        </div>
      {:else if nav === "credentials"}
        <div
          class="noct-view-in flex-1 p-6 overflow-y-auto flex flex-col gap-5 max-w-2xl"
        >
          <div>
            <h2 class="text-lg font-semibold">{tx("navCredentials")}</h2>
            <p class="text-xs mt-1" style="color: var(--text-muted);">
              {tx("credDesc1")} <code
                class="px-1 py-0.5 rounded border"
                style="background: var(--surface-alt); border-color: var(--border);"
              >
                {"{{ $env.NAMA }}"}
              </code> {tx("credDesc2")}
            </p>
          </div>
          <form
            onsubmit={addCredential}
            class="grid grid-cols-1 sm:grid-cols-3 gap-2"
          >
            <input
              bind:value={credName}
              placeholder={tx("credNamePlaceholder")}
              required
              class="rounded-lg px-3 py-2 text-xs border"
              style="background: var(--surface); border-color: var(--border);"
            />
            <input
              bind:value={credService}
              placeholder="Layanan"
              required
              class="rounded-lg px-3 py-2 text-xs border"
              style="background: var(--surface); border-color: var(--border);"
            />
            <div class="flex gap-2">
              <input
                type="password"
                bind:value={credSecret}
                placeholder="Secret"
                required
                class="flex-1 rounded-lg px-3 py-2 text-xs border"
                style="background: var(--surface); border-color: var(--border);"
              />
              <button
                type="submit"
                class="px-3 py-2 rounded-lg text-xs font-semibold cursor-pointer shrink-0 whitespace-nowrap"
                style="background: var(--accent); color: var(--accent-text);"
              >
                {tx("save")}
              </button>
            </div>
          </form>
          <div class="flex flex-col gap-2">
            {#each credentials as cr}
              <div
                class="p-3.5 rounded-xl border flex items-center justify-between text-xs"
                style="background: var(--surface); border-color: var(--border);"
              >
                <div>
                  <div class="font-medium">{cr.name}</div>
                  <div style="color: var(--text-muted);">
                    {cr.service} • secret disembunyikan
                  </div>
                </div>
                <button
                  onclick={() => deleteCredential(cr.id)}
                  class="cursor-pointer hover:text-rose-500"
                >
                  <Trash2 size={14} />
                </button>
              </div>
            {/each}
          </div>
        </div>
      {:else}
        <div
          class="noct-view-in flex-1 p-6 overflow-y-auto flex flex-col gap-5 max-w-xl"
        >
          <h2 class="text-lg font-semibold">{tx("settings")}</h2>
          <div
            class="p-4 rounded-xl border flex flex-col gap-3 text-xs"
            style="background: var(--surface); border-color: var(--border);"
          >
            <div class="flex items-center justify-between gap-2">
              <div class="font-medium">{tx("accountLabel")} {user.name} ({user.email})</div>
              <button
                onclick={logout}
                class="noct-btn px-3 py-1 rounded-lg border cursor-pointer shrink-0"
                style="background: var(--surface-alt); border-color: var(--border);"
              >
                Ganti Akun
              </button>
            </div>
            {#if savedAccounts.filter((a) => a.email !== user.email).length > 0}
              <div class="flex flex-col gap-1.5 pt-2 border-t" style="border-color: var(--border);">
                <span class="text-[10px] uppercase tracking-wider" style="color: var(--text-dim);">
                  Akun Tersimpan
                </span>
                {#each savedAccounts.filter((a) => a.email !== user.email) as acc}
                  <div class="flex items-center justify-between gap-2">
                    <button
                      type="button"
                      onclick={() => switchAccount(acc)}
                      class="text-left hover:opacity-80 cursor-pointer truncate"
                      style="color: var(--text-muted);"
                    >
                      {acc.name} ({acc.email})
                    </button>
                    <button
                      type="button"
                      onclick={() => removeSavedAccount(acc.email)}
                      class="text-[10px] px-2 py-0.5 rounded border cursor-pointer shrink-0"
                      style="border-color: var(--border); color: var(--text-dim);"
                    >
                      Hapus
                    </button>
                  </div>
                {/each}
              </div>
            {/if}
            <div class="flex items-center justify-between">
              <span style="color: var(--text-muted);">{tx("gridCanvas")}</span>
              <button
                onclick={toggleGrid}
                class="px-3 py-1 rounded-lg border cursor-pointer"
                style="border-color: var(--border);"
              >
                {showGrid ? tx("activeLabel") : "Mati"}
              </button>
            </div>
            <div class="flex items-center justify-between">
              <span style="color: var(--text-muted);">MiniMap</span>
              <button
                onclick={toggleMiniMap}
                class="px-3 py-1 rounded-lg border cursor-pointer"
                style="border-color: var(--border);"
              >
                {showMiniMap ? tx("activeLabel") : "Mati"}
              </button>
            </div>
            <div class="flex gap-2">
              <input
                bind:value={apiInput}
                class="flex-1 rounded-lg px-3 py-1.5 border font-mono"
                style="background: var(--surface-alt); border-color: var(--border);"
              />
              <button
                onclick={testApiConnection}
                class="px-3 py-1.5 rounded-lg border cursor-pointer"
                style="border-color: var(--border);"
              >{tx("testApi")}</button>
              {#if pingStatus}<span class="self-center">{pingStatus}</span>{/if}
            </div>
            <div class="flex items-center gap-2 pt-1">
              <button
                onclick={openBugModal}
                class="noct-btn flex items-center gap-1.5 px-3 py-1.5 rounded-lg border cursor-pointer"
                style="background: var(--surface-alt); border-color: var(--border);"
              >
                <Bug size={13} /> {tx("reportBug")}
              </button>
              
            </div>
          </div>
        </div>
      {/if}
    </div>

    {#if bugOpen}
      <div
        class="fixed inset-0 bg-black/60 flex items-center justify-center z-50 p-4"
      >
        <form
          onsubmit={submitBugReport}
          class="noct-pop w-full max-w-md rounded-2xl border p-5 flex flex-col gap-3"
          style="background: var(--surface); border-color: var(--border-strong); color: var(--text);"
        >
          <div class="flex items-center justify-between">
            <div class="flex items-center gap-2">
              <Bug size={15} style="color: var(--text-muted);" />
              <span class="text-sm font-semibold">{tx("reportBug")}</span>
            </div>
            <button
              type="button"
              onclick={() => (bugOpen = false)}
              class="cursor-pointer"
              style="color: var(--text-muted);"
            >
              <X size={15} />
            </button>
          </div>
          <p class="text-[11px]" style="color: var(--text-muted);">
            {tx("bugDesc")}
          </p>
          <div class="flex flex-col gap-1 text-xs">
            <span class="text-[10px]" style="color: var(--text-muted);">
              {tx("bugTitleLabel")}
            </span>
            <input
              bind:value={bugTitle}
              maxlength="160"
              required
              placeholder={tx("bugTitlePlaceholder")}
              class="rounded-lg px-2.5 py-2 border text-xs outline-none"
              style="background: var(--surface-alt); border-color: var(--border); color: var(--text);"
            />
          </div>
          <div class="flex flex-col gap-1 text-xs">
            <span class="text-[10px]" style="color: var(--text-muted);">
              {tx("bugBodyLabel")}
            </span>
            <textarea
              bind:value={bugDesc}
              rows="3"
              maxlength="3000"
              required
              placeholder={tx("bugBodyPlaceholder")}
              class="rounded-lg px-2.5 py-2 border text-xs outline-none resize-none"
              style="background: var(--surface-alt); border-color: var(--border); color: var(--text);"
            ></textarea>
          </div>
          <div class="flex flex-col gap-1 text-xs">
            <span class="text-[10px]" style="color: var(--text-muted);">
              {tx("bugStepsLabel")}
            </span>
            <textarea
              bind:value={bugSteps}
              rows="2"
              maxlength="2000"
              placeholder={tx("bugStepsPlaceholder")}
              class="rounded-lg px-2.5 py-2 border text-xs outline-none resize-none"
              style="background: var(--surface-alt); border-color: var(--border); color: var(--text);"
            ></textarea>
          </div>
          <label
            class="flex items-center gap-2 text-[11px] cursor-pointer"
            style="color: var(--text-muted);"
          >
            <input type="checkbox" bind:checked={bugIncludeMeta} />
            <span>Sertakan info versi &amp; tab aktif</span>
          </label>
          {#if bugError}
            <div class="flex items-center gap-1.5 text-[11px] text-rose-500">
              <AlertCircle size={12} class="shrink-0" />
              <span>{bugError}</span>
            </div>
          {/if}
          {#if bugFallbackUrl}
            <div
              class="p-3 rounded-xl border flex flex-col gap-2 text-[11px]"
              style="background: var(--surface-alt); border-color: var(--border);"
            >
              <span style="color: var(--text-muted);">
                Webhook/Telegram pemilik belum dikonfigurasi di server. Kirim lewat GitHub Issue dengan isi yang sudah terisi otomatis:
              </span>
              <a
                href={bugFallbackUrl}
                target="_blank"
                rel="noopener noreferrer"
                class="noct-btn self-start inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border font-medium"
                style="background: var(--surface); border-color: var(--border-strong); color: var(--text);"
              >
                <ExternalLink size={12} /> {tx("openGithubIssue")}
              </a>
            </div>
          {/if}
          <div class="flex justify-end gap-2 pt-1">
            <button
              type="button"
              onclick={() => (bugOpen = false)}
              disabled={bugLoading}
              class="noct-btn px-3 py-1.5 text-xs rounded-lg border cursor-pointer disabled:opacity-50"
              style="border-color: var(--border); color: var(--text-muted);"
            >
              {tx("cancel")}
            </button>
            <button
              type="submit"
              disabled={bugLoading}
              class="noct-btn px-3.5 py-1.5 text-xs rounded-lg font-semibold cursor-pointer disabled:opacity-60"
              style="background: var(--accent); color: var(--accent-text);"
            >
              {bugLoading ? "Mengirim..." : tx("bugSend")}
            </button>
          </div>
        </form>
      </div>
    {/if}

    {#if aiBuildOpen}
      <div
        class="fixed inset-0 bg-black/60 flex items-center justify-center z-50 p-4"
      >
        <form
          onsubmit={generateWorkflowWithAi}
          class="noct-pop w-full max-w-lg rounded-2xl border p-5 flex flex-col gap-3"
          style="background: var(--surface); border-color: var(--border-strong); color: var(--text);"
        >
          <div class="flex items-center justify-between">
            <div class="flex items-center gap-2">
              <Cpu size={15} style="color: var(--text-muted);" />
              <span class="text-sm font-semibold">AI Build Workflow</span>
            </div>
            <button
              type="button"
              onclick={() => (aiBuildOpen = false)}
              class="cursor-pointer"
              style="color: var(--text-muted);"
            >
              <X size={15} />
            </button>
          </div>
          <p class="text-[11px]" style="color: var(--text-muted);">
            {tx("aiPromptDescFull")}
          </p>
          <div class="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
            <div class="flex flex-col gap-1">
              <span class="text-[10px]" style="color: var(--text-muted);">
                Credential (BYOK)
              </span>
              <select
                bind:value={aiBuildCred}
                class="rounded-lg px-2.5 py-1.5 border outline-none"
                style="background: var(--surface-alt); border-color: var(--border); color: var(--text);"
              >
                <option value="">{tx("aiNoKey")}</option>
                {#each credentials as cr}
                  <option value={cr.name}>{cr.name} ({cr.service})</option>
                {/each}
              </select>
            </div>
            <div class="flex flex-col gap-1">
              <span class="text-[10px]" style="color: var(--text-muted);">
                Model
              </span>
              <input
                bind:value={aiBuildModel}
                placeholder="gpt-4o-mini"
                required
                class="rounded-lg px-2.5 py-1.5 border font-mono text-[11px] outline-none"
                style="background: var(--surface-alt); border-color: var(--border); color: var(--text);"
              />
            </div>
          </div>
          <div class="flex flex-col gap-1 text-xs">
            <span class="text-[10px]" style="color: var(--text-muted);">
              Base URL (OpenAI-compatible)
            </span>
            <input
              bind:value={aiBuildBaseUrl}
              placeholder="https://api.openai.com/v1"
              class="rounded-lg px-2.5 py-1.5 border font-mono text-[11px] outline-none"
              style="background: var(--surface-alt); border-color: var(--border); color: var(--text);"
            />
          </div>
          <div class="flex flex-col gap-1 text-xs">
            <span class="text-[10px]" style="color: var(--text-muted);">{tx("aiInstructionLabel")}</span>
            <textarea
              bind:value={aiBuildPrompt}
              rows="3"
              placeholder={tx("aiPromptPlaceholder")}
              class="rounded-lg px-2.5 py-2 border text-xs outline-none resize-none"
              style="background: var(--surface-alt); border-color: var(--border); color: var(--text);"
            ></textarea>
          </div>
          <div class="min-h-[18px] text-[11px]">
            {#if aiBuildError}
              <span class="text-rose-500 flex items-center gap-1.5">
                <AlertCircle size={12} class="shrink-0" />
                {aiBuildError}
              </span>
            {:else if aiBuildLoading}
              <div
                class="flex items-center gap-2"
                style="color: var(--text-muted);"
              >
                <div class="noct-loader-track" style="width: 72px;">
                  <div class="noct-loader-bar"></div>
                </div>
                <span>Menyusun node dan edge...</span>
              </div>
            {/if}
          </div>
          <div class="flex justify-end gap-2 pt-1">
            <button
              type="button"
              onclick={() => (aiBuildOpen = false)}
              disabled={aiBuildLoading}
              class="px-3 py-1.5 text-xs rounded-lg border cursor-pointer disabled:opacity-50"
              style="border-color: var(--border); color: var(--text-muted);"
            >
              {tx("cancel")}
            </button>
            <button
              type="submit"
              disabled={aiBuildLoading}
              class="px-3.5 py-1.5 text-xs rounded-lg font-semibold cursor-pointer disabled:opacity-60"
              style="background: var(--accent); color: var(--accent-text);"
            >
              {aiBuildLoading ? "Memproses..." : "Generate"}
            </button>
          </div>
        </form>
      </div>
    {/if}

    {#if saveAsOpen}
      <div
        class="fixed inset-0 bg-black/60 flex items-center justify-center z-50 p-4"
      >
        <div
          class="noct-pop w-full max-w-sm rounded-2xl border p-5 flex flex-col gap-3"
          style="background: var(--surface); border-color: var(--border);"
        >
          <div class="flex items-center justify-between">
            <span class="text-sm font-semibold">{tx("saveAsTitle")}</span>
            <button onclick={() => (saveAsOpen = false)} class="cursor-pointer">
              <X size={15} />
            </button>
          </div>
          <input
            bind:value={saveAsName}
            class="rounded-lg px-3 py-2 text-xs border"
            style="background: var(--surface-alt); border-color: var(--border);"
          />
          <div class="flex justify-end gap-2">
            <button
              onclick={() => (saveAsOpen = false)}
              class="px-3 py-1.5 text-xs rounded-lg border cursor-pointer"
              style="border-color: var(--border);"
            >
              {tx("cancel")}
            </button>
            <button
              onclick={confirmSaveAs}
              class="px-3 py-1.5 text-xs rounded-lg font-semibold cursor-pointer shrink-0 whitespace-nowrap"
              style="background: var(--accent); color: var(--accent-text);"
            >
              {tx("save")}
            </button>
          </div>
        </div>
      </div>
    {/if}

    {#if toast}
      <div
        class="noct-pop fixed bottom-16 right-5 z-50 flex items-center gap-2 px-3.5 py-2.5 rounded-xl border text-xs font-medium shadow-xl"
        style="background: var(--surface); border-color: var(--border);"
      >
        <span
          class="w-2 h-2 rounded-full"
          style="background: {toast.kind === 'error' ? '#ef4444' : '#22c55e'};"
        ></span>
        <span>{toast.msg}</span>
      </div>
    {/if}
  </div>
{/if}

{#if confirmDeleteId}
  <div
    class="fixed inset-0 z-50 flex items-center justify-center p-4"
    style="background: rgba(0, 0, 0, 0.65);"
  >
    <div
      class="noct-pop w-full max-w-sm rounded-xl border p-5"
      style="background: var(--surface); border-color: var(--border-strong); color: var(--text);"
    >
      <h3 class="text-sm font-semibold">{tx("deleteWfTitle")}</h3>
      <p class="mt-1.5 text-xs" style="color: var(--text-muted);">
        {tx("deleteWfDesc")}
      </p>
      <div class="mt-5 flex justify-end gap-2">
        <button
          onclick={() => (confirmDeleteId = null)}
          class="px-3 py-1.5 text-xs rounded-lg border"
          style="border-color: var(--border-strong); color: var(--text-muted);"
        >
          {tx("cancel")}
        </button>
        <button
          onclick={executeDeleteWorkflow}
          class="px-3 py-1.5 text-xs font-medium rounded-lg"
          style="background: #D95F2B; color: #F4F6F8;"
        >
          {tx("delete")}
        </button>
      </div>
    </div>
  </div>
{/if}

<OnboardingTour bind:active={showTour} />



<button data-tour="terminal" onclick={() => (gitOpen = !gitOpen)} aria-label="Terminal" title="Terminal" style="position:fixed;right:16px;bottom:16px;z-index:9999;width:36px;height:36px;display:flex;align-items:center;justify-content:center;border-radius:8px;border:1px solid var(--border,#23262d);background:var(--surface,#0c0d10);color:var(--text,#e5e7eb);cursor:pointer;"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="4 17 10 11 4 5"></polyline><line x1="12" y1="19" x2="20" y2="19"></line></svg></button>
<select aria-label="Language" value={lang} onchange={(e) => (lang = setLang(e.target.value))} style="position:fixed;right:60px;bottom:16px;z-index:9999;height:36px;padding:0 8px;border-radius:8px;border:1px solid var(--border,#23262d);background:var(--surface,#0c0d10);color:var(--text,#e5e7eb);font-size:12px;cursor:pointer;outline:none;">{#each LANGS as l}<option value={l.code}>{l.label}</option>{/each}</select>
<GitTerminal {lang} bind:open={gitOpen} onTour={() => (showTour = true)} />
