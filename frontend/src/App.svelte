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
  ];

  let apiUrl = $state(localStorage.getItem("noct-api") || DEFAULT_API);
  let token = $state(localStorage.getItem("noct-token") || "");
  let user = $state({ name: "Dev", email: "dev@noctflow.local" });
  let authReady = $state(false);
  let lang = $state(initLang());
  const tx = (k) => DICT[lang]?.[k] ?? k;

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
  let statusText = $state("Siap");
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
      desc: "Webhook masuk",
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
      desc: "Eksekusi perintah (30s)",
      color: "#22c55e",
      icon: Terminal,
    },
    {
      type: "condition",
      label: "Condition",
      desc: "Cabang If / Else",
      color: "#a855f7",
      icon: GitBranch,
    },
    {
      type: "wait",
      label: "Wait",
      desc: "Tunda eksekusi (detik)",
      color: "#f97316",
      icon: Clock,
    },
    {
      type: "set",
      label: "Set",
      desc: "Ubah / tambah JSON",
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
      authPassword = "";
      await refreshAllData();
      showToast(`${user.name}`);
    } catch (err) {
      authError = err.message;
    } finally {
      authLoading = false;
    }
  }

  function handleGoogleAuth() {
    authError = tx("googleLogin");
    authInfo = "";
  }

  async function logout() {
    if (token) {
      await fetch(`${apiUrl}/api/auth/logout`, {
        method: "POST",
        headers: { Authorization: `Bearer ${token}` },
      }).catch(() => {});
    }
    token = "";
    user = { name: "Dev", email: "dev@noctflow.local" };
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
    statusText = "Siap";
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
    showToast(`Template "${tpl.name}" dimuat`);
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
        pasteCopiedNodes();
      }
    }
  }

  function addNode(nodeType, label) {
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
    statusText = "Gagal simpan";
    statusKind = "error";
    showToast("Gagal menyimpan workflow", "error");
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
        exec.status === "success" ? `Selesai (${exec.duration_ms}ms)` : "Gagal";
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
      bugError = "Judul dan deskripsi bug wajib diisi.";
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
              <span class="text-sm font-semibold">Laporkan Bug</span>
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
            Laporan dikirim langsung ke pemilik NoctFlow melalui backend tanpa membocorkan webhook.
          </p>
          <div class="flex flex-col gap-1 text-xs">
            <span class="text-[10px]" style="color: var(--text-muted);">
              Judul
            </span>
            <input
              bind:value={bugTitle}
              maxlength="160"
              required
              placeholder="Ringkasan singkat masalah"
              class="rounded-lg px-2.5 py-2 border text-xs outline-none"
              style="background: var(--surface-alt); border-color: var(--border); color: var(--text);"
            />
          </div>
          <div class="flex flex-col gap-1 text-xs">
            <span class="text-[10px]" style="color: var(--text-muted);">
              Deskripsi bug
            </span>
            <textarea
              bind:value={bugDesc}
              rows="3"
              maxlength="3000"
              required
              placeholder="Apa yang terjadi dan apa yang seharusnya terjadi?"
              class="rounded-lg px-2.5 py-2 border text-xs outline-none resize-none"
              style="background: var(--surface-alt); border-color: var(--border); color: var(--text);"
            ></textarea>
          </div>
          <div class="flex flex-col gap-1 text-xs">
            <span class="text-[10px]" style="color: var(--text-muted);">
              Langkah reproduksi (opsional)
            </span>
            <textarea
              bind:value={bugSteps}
              rows="2"
              maxlength="2000"
              placeholder="1. Buka editor 2. Tambah node ..."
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
                <ExternalLink size={12} /> Buka GitHub Issue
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
              Batal
            </button>
            <button
              type="submit"
              disabled={bugLoading}
              class="noct-btn px-3.5 py-1.5 text-xs rounded-lg font-semibold cursor-pointer disabled:opacity-60"
              style="background: var(--accent); color: var(--accent-text);"
            >
              {bugLoading ? "Mengirim..." : "Kirim Laporan"}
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
            Jelaskan alur yang diinginkan. API key diambil langsung dari tabel
            credentials terenkripsi di backend.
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
                <option value="">Tanpa key (Ollama lokal)</option>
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
            <span class="text-[10px]" style="color: var(--text-muted);">
              Instruksi workflow
            </span>
            <textarea
              bind:value={aiBuildPrompt}
              rows="3"
              placeholder="Contoh: tiap jam 9 pagi cek uptime server, kalau gagal kirim alert ke Discord"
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
              Batal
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
            <span class="text-sm font-semibold">Simpan sebagai</span>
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
              Batal
            </button>
            <button
              onclick={confirmSaveAs}
              class="px-3 py-1.5 text-xs rounded-lg font-semibold cursor-pointer"
              style="background: var(--accent); color: var(--accent-text);"
            >
              Simpan
            </button>
          </div>
        </div>
      </div>
    {/if}

    {#if toast}
      <div
        class="noct-pop fixed bottom-5 right-5 z-50 flex items-center gap-2 px-3.5 py-2.5 rounded-xl border text-xs font-medium shadow-xl"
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
      <h3 class="text-sm font-semibold">Hapus workflow?</h3>
      <p class="mt-1.5 text-xs" style="color: var(--text-muted);">
        Data workflow ini bakal dihapus permanen dan tidak bisa dikembalikan.
      </p>
      <div class="mt-5 flex justify-end gap-2">
        <button
          onclick={() => (confirmDeleteId = null)}
          class="px-3 py-1.5 text-xs rounded-lg border"
          style="border-color: var(--border-strong); color: var(--text-muted);"
        >
          Batal
        </button>
        <button
          onclick={executeDeleteWorkflow}
          class="px-3 py-1.5 text-xs font-medium rounded-lg"
          style="background: #D95F2B; color: #F4F6F8;"
        >
          Hapus
        </button>
      </div>
    </div>
  </div>
{/if}

<OnboardingTour bind:active={showTour} />

<button onclick={() => (gitOpen = !gitOpen)} style="position:fixed;right:16px;bottom:16px;z-index:9999;padding:8px 12px;border-radius:8px;border:1px solid var(--border,#23262d);background:var(--surface,#0c0d10);color:var(--text,#e5e7eb);font-size:12px;font-family:ui-monospace,monospace;cursor:pointer;">Terminal</button>
<GitTerminal bind:open={gitOpen} />
