<script>
  import { onMount } from "svelte";
  import { SvelteFlow, Background, Controls, MiniMap } from "@xyflow/svelte";
  import NoctNode from "./NoctNode.svelte";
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
    Sun,
    Moon,
    RotateCcw,
    Workflow,
  } from "lucide-svelte";

  const API = "http://localhost:3000";
  const nodeTypes = { noct: NoctNode };

  let theme = $state(localStorage.getItem("noct-theme") || "dark");
  let isDark = $derived(theme === "dark");

  let workflowName = $state("Workflow Baru");
  let savedId = $state(null);
  let statusText = $state("Siap");
  let statusKind = $state("idle");
  let logs = $state([]);
  let selectedId = $state(null);
  let workflows = $state([]);
  let copied = $state(false);
  let copiedCurl = $state(false);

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
        command: "",
        operator: "contains",
        value: "",
      },
    },
  ]);

  let edges = $state.raw([]);

  let selectedNode = $derived(nodes.find((n) => n.id === selectedId));
  let webhookUrl = $derived(savedId ? `${API}/webhook/${savedId}` : "");
  let curlCmd = $derived(
    webhookUrl
      ? `curl -X POST ${webhookUrl} -H "Content-Type: application/json" -d '{"pesan":"tes"}'`
      : "",
  );

  let palette = [
    {
      type: "trigger",
      label: "Trigger",
      desc: "Webhook masuk",
      color: "#f59e0b",
      icon: Zap,
    },
    {
      type: "http_request",
      label: "HTTP Request",
      desc: "API, WA, TG, GitHub",
      color: "#38bdf8",
      icon: Send,
    },
    {
      type: "shell",
      label: "Shell",
      desc: "Eksekusi perintah",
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
  ];

  onMount(() => {
    document.documentElement.setAttribute("data-theme", theme);
    fetchWorkflows();
  });

  function toggleTheme() {
    theme = isDark ? "light" : "dark";
    localStorage.setItem("noct-theme", theme);
    document.documentElement.setAttribute("data-theme", theme);
  }

  function copyWebhook() {
    if (!webhookUrl) return;
    navigator.clipboard.writeText(webhookUrl);
    copied = true;
    setTimeout(() => (copied = false), 1500);
  }

  function copyCurl() {
    if (!curlCmd) return;
    navigator.clipboard.writeText(curlCmd);
    copiedCurl = true;
    setTimeout(() => (copiedCurl = false), 1500);
  }

  async function fetchWorkflows() {
    try {
      const res = await fetch(`${API}/api/workflows`);
      if (res.ok) workflows = await res.json();
    } catch {
      statusText = "Backend offline";
      statusKind = "error";
    }
  }

  function newWorkflow() {
    if (nodes.length > 1 || edges.length > 0) {
      if (
        !confirm(
          "Pindah ke workflow baru? Perubahan yang belum disimpan bakal hilang.",
        )
      )
        return;
    }
    savedId = null;
    workflowName = "Workflow Baru";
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
          command: "",
          operator: "contains",
          value: "",
        },
      },
    ];
    edges = [];
  }

  function openWorkflow(wf) {
    if (wf.id === savedId) return;
    if (nodes.length > 1 || edges.length > 0) {
      if (
        !confirm("Pindah workflow? Perubahan yang belum disimpan bakal hilang.")
      )
        return;
    }
    savedId = wf.id;
    workflowName = wf.name;
    selectedId = null;
    logs = [];
    statusText = `Dibuka (${wf.id.slice(0, 8)})`;
    statusKind = "idle";

    const rawNodes = JSON.parse(wf.nodes_json || "[]");
    nodes = rawNodes.map((n, i) => ({
      id: n.id,
      type: "noct",
      position: n.position || { x: 200, y: 80 + i * 120 },
      data: {
        label: n.data?.label || n.type,
        nodeType: n.data?.nodeType || n.type,
        url: n.data?.url || "",
        method: n.data?.method || "GET",
        body: n.data?.body || "",
        command: n.data?.command || "",
        operator: n.data?.operator || "contains",
        value: n.data?.value || "",
      },
    }));

    const rawEdges = JSON.parse(wf.edges_json || "[]");
    edges = rawEdges.map((e, i) => ({
      id: e.id || `e-${e.source}-${e.target}-${i}`,
      source: e.source,
      target: e.target,
      sourceHandle: e.source_handle || null,
    }));
  }

  async function deleteWorkflow(id, e) {
    e.stopPropagation();
    const res = await fetch(`${API}/api/workflows/${id}`, { method: "DELETE" });
    if (res.ok) {
      if (savedId === id) newWorkflow();
      await fetchWorkflows();
      statusText = "Terhapus";
      statusKind = "idle";
    }
  }

  function addNode(nodeType, label) {
    const id = String(Date.now());
    nodes = [
      ...nodes,
      {
        id,
        type: "noct",
        position: {
          x: 180 + (nodes.length % 4) * 50,
          y: 140 + (nodes.length % 4) * 55,
        },
        data: {
          label,
          nodeType,
          url: "",
          method: "GET",
          body: "",
          command: "",
          operator: "contains",
          value: "",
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
    statusText = "Menyimpan...";
    statusKind = "running";
    const payload = {
      name: workflowName,
      nodes_json: JSON.stringify(
        nodes.map((n) => ({
          id: n.id,
          type: n.data.nodeType,
          position: n.position,
          data: n.data,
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

    const url = savedId
      ? `${API}/api/workflows/${savedId}`
      : `${API}/api/workflows`;
    const method = savedId ? "PUT" : "POST";
    const res = await fetch(url, {
      method,
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });

    if (res.ok) {
      const data = await res.json();
      savedId = data.id;
      statusText = `Tersimpan (${savedId.slice(0, 8)})`;
      statusKind = "success";
      await fetchWorkflows();
    } else {
      statusText = "Gagal simpan";
      statusKind = "error";
    }
  }

  async function runWorkflow() {
    await saveWorkflow();
    if (!savedId) return;

    statusText = "Menjalankan...";
    statusKind = "running";
    logs = [];

    const res = await fetch(`${API}/api/workflows/${savedId}/run`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({}),
    });

    if (res.ok) {
      const exec = await res.json();
      statusText = exec.status === "success" ? "Selesai" : "Gagal";
      statusKind = exec.status === "success" ? "success" : "error";
      logs = JSON.parse(exec.logs_json || "[]");
    } else {
      statusText = "Error server";
      statusKind = "error";
    }
  }

  function dotColor(kind) {
    if (kind === "success") return "#22c55e";
    if (kind === "error") return "#ef4444";
    if (kind === "running") return "#f59e0b";
    return "#71717a";
  }
</script>

<div
  class="flex flex-col h-screen"
  style="background: var(--bg); color: var(--text);"
>
  <header
    class="h-14 px-4 border-b flex items-center justify-between shrink-0"
    style="background: var(--surface); border-color: var(--border);"
  >
    <div class="flex items-center gap-3 min-w-0">
      <div class="flex items-center gap-2 shrink-0">
        <div
          class="w-7 h-7 rounded-lg flex items-center justify-center"
          style="background: var(--accent); color: var(--accent-text);"
        >
          <Workflow size={15} />
        </div>
        <span class="font-semibold text-sm tracking-tight">NoctFlow</span>
      </div>

      <span style="color: var(--border-strong);">/</span>

      <input
        bind:value={workflowName}
        class="rounded-lg px-2.5 py-1.5 text-xs border outline-none w-44 transition-colors"
        style="background: var(--surface-alt); border-color: var(--border); color: var(--text);"
      />

      <div
        class="hidden sm:flex items-center gap-1.5 px-2.5 py-1 rounded-full border text-[11px]"
        style="background: var(--surface-alt); border-color: var(--border); color: var(--text-muted);"
      >
        <span
          class="w-1.5 h-1.5 rounded-full"
          style="background: {dotColor(statusKind)};"
        ></span>
        <span>{statusText}</span>
      </div>
    </div>

    <div class="flex items-center gap-2 shrink-0">
      <button
        onclick={toggleTheme}
        class="p-2 rounded-lg border cursor-pointer transition-colors"
        style="background: var(--surface-alt); border-color: var(--border); color: var(--text);"
        aria-label="Ganti tema"
      >
        {#if isDark}
          <Sun size={14} />
        {:else}
          <Moon size={14} />
        {/if}
      </button>

      <button
        onclick={saveWorkflow}
        class="flex items-center gap-1.5 px-3 py-1.5 text-xs rounded-lg border cursor-pointer transition-colors font-medium"
        style="background: var(--surface); border-color: var(--border); color: var(--text);"
      >
        <Save size={14} /> Simpan
      </button>

      <button
        onclick={runWorkflow}
        class="flex items-center gap-1.5 px-3.5 py-1.5 text-xs rounded-lg cursor-pointer transition-opacity hover:opacity-90 font-semibold"
        style="background: var(--accent); color: var(--accent-text);"
      >
        <Play size={14} /> Run
      </button>
    </div>
  </header>

  <div class="flex flex-1 overflow-hidden">
    <aside
      class="w-60 border-r p-3.5 flex flex-col gap-5 overflow-y-auto shrink-0"
      style="background: var(--surface); border-color: var(--border);"
    >
      <div class="flex flex-col gap-2">
        <div
          class="text-[10px] font-semibold uppercase tracking-widest px-1"
          style="color: var(--text-dim);"
        >
          Tambah Node
        </div>
        {#each palette as item}
          {@const Icon = item.icon}
          <button
            onclick={() => addNode(item.type, item.label)}
            class="flex items-center gap-2.5 p-2 rounded-xl border text-left cursor-pointer transition-colors"
            style="background: var(--surface-alt); border-color: var(--border); color: var(--text);"
          >
            <div
              class="w-7 h-7 rounded-lg border flex items-center justify-center shrink-0"
              style="background: var(--surface); border-color: var(--border);"
            >
              <Icon size={14} style="color: {item.color};" />
            </div>
            <div class="min-w-0">
              <div class="text-xs font-medium leading-tight">{item.label}</div>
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
        class="border-t pt-4 flex flex-col gap-2"
        style="border-color: var(--border);"
      >
        <div class="flex items-center justify-between px-1">
          <span
            class="text-[10px] font-semibold uppercase tracking-widest"
            style="color: var(--text-dim);"
          >
            Tersimpan ({workflows.length})
          </span>
          <button
            onclick={newWorkflow}
            class="flex items-center gap-1 text-[11px] font-medium cursor-pointer"
            style="color: var(--text-muted);"
          >
            <Plus size={12} /> Baru
          </button>
        </div>

        {#if workflows.length === 0}
          <p class="text-xs px-1" style="color: var(--text-dim);">
            Belum ada workflow.
          </p>
        {:else}
          <div class="flex flex-col gap-1.5">
            {#each workflows as wf}
              {@const active = savedId === wf.id}
              <div
                role="button"
                tabindex="0"
                onclick={() => openWorkflow(wf)}
                onkeydown={(e) => e.key === "Enter" && openWorkflow(wf)}
                class="flex items-center justify-between px-2.5 py-2 rounded-lg border text-xs cursor-pointer transition-colors"
                style="background: {active
                  ? 'var(--surface-hover)'
                  : 'var(--surface-alt)'}; border-color: {active
                  ? 'var(--accent)'
                  : 'var(--border)'}; color: var(--text);"
              >
                <div class="min-w-0 pr-2">
                  <div class="truncate font-medium">{wf.name}</div>
                  <div
                    class="text-[10px] font-mono"
                    style="color: var(--text-dim);"
                  >
                    {wf.id.slice(0, 8)}
                  </div>
                </div>
                <button
                  onclick={(e) => deleteWorkflow(wf.id, e)}
                  class="shrink-0 cursor-pointer opacity-60 hover:opacity-100 hover:text-rose-500"
                  aria-label="Hapus workflow"
                >
                  <Trash2 size={13} />
                </button>
              </div>
            {/each}
          </div>
        {/if}
      </div>
    </aside>

    <main
      class="flex-1 relative {statusKind === 'running' ? 'running-flow' : ''}"
      style="background: var(--canvas);"
    >
      <SvelteFlow
        bind:nodes
        bind:edges
        {nodeTypes}
        fitView
        colorMode={theme}
        proOptions={{ hideAttribution: true }}
        onnodeclick={({ node }) => (selectedId = node.id)}
        onpaneclick={() => (selectedId = null)}
      >
        <Background
          gap={22}
          size={1}
          patternColor={isDark ? "#262626" : "#d4d4d8"}
        />
        <Controls />
        <MiniMap pannable zoomable />
      </SvelteFlow>
    </main>

    <aside
      class="w-76 border-l p-3.5 flex flex-col gap-5 overflow-y-auto shrink-0"
      style="background: var(--surface); border-color: var(--border);"
    >
      <div>
        <div
          class="text-[10px] font-semibold uppercase tracking-widest mb-2.5"
          style="color: var(--text-dim);"
        >
          Konfigurasi
        </div>

        {#if selectedNode}
          <div class="flex flex-col gap-2.5 text-xs">
            <div class="flex flex-col gap-1">
              <label
                class="text-[11px] font-medium"
                style="color: var(--text-muted);"
              >
                Label
              </label>
              <input
                value={selectedNode.data.label}
                oninput={(e) => updateField("label", e.currentTarget.value)}
                class="rounded-lg px-2.5 py-1.5 border outline-none"
                style="background: var(--surface-alt); border-color: var(--border); color: var(--text);"
              />
            </div>

            {#if selectedNode.data.nodeType === "trigger"}
              <div class="flex flex-col gap-1">
                <label
                  class="text-[11px] font-medium"
                  style="color: var(--text-muted);"
                >
                  Webhook URL (POST)
                </label>
                {#if webhookUrl}
                  <div class="flex gap-1.5">
                    <input
                      readonly
                      value={webhookUrl}
                      class="flex-1 rounded-lg px-2 py-1.5 border font-mono text-[11px] outline-none"
                      style="background: var(--surface-alt); border-color: var(--border); color: var(--text);"
                    />
                    <button
                      onclick={copyWebhook}
                      class="px-2.5 rounded-lg border cursor-pointer"
                      style="background: var(--surface-alt); border-color: var(--border); color: var(--text);"
                      aria-label="Salin webhook"
                    >
                      {#if copied}
                        <Check size={13} class="text-emerald-500" />
                      {:else}
                        <Copy size={13} />
                      {/if}
                    </button>
                  </div>
                  <p
                    class="text-[11px] leading-relaxed mt-1"
                    style="color: var(--text-muted);"
                  >
                    Kirim JSON ke URL di atas. Data masuk ke node berikutnya
                    lewat <code
                      class="font-mono px-1 rounded"
                      style="background: var(--surface-alt);"
                    >
                      &#123;&#123;input&#125;&#125;
                    </code>.
                  </p>
                  <div class="flex items-center justify-between mt-1.5">
                    <span class="text-[11px]" style="color: var(--text-muted);">
                      Contoh cURL
                    </span>
                    <button
                      onclick={copyCurl}
                      class="flex items-center gap-1 text-[10px] cursor-pointer"
                      style="color: var(--text-muted);"
                    >
                      {#if copiedCurl}
                        <Check size={11} class="text-emerald-500" /> Tersalin
                      {:else}
                        <Copy size={11} /> Salin
                      {/if}
                    </button>
                  </div>
                  <pre
                    class="rounded-lg p-2.5 border font-mono text-[10px] whitespace-pre-wrap break-all"
                    style="background: var(--surface-alt); border-color: var(--border); color: var(--text);">{curlCmd}</pre>
                {:else}
                  <p class="text-[11px]" style="color: var(--text-muted);">
                    Klik Simpan dulu untuk membuat URL webhook.
                  </p>
                {/if}
              </div>
            {/if}

            {#if selectedNode.data.nodeType === "http_request"}
              <div class="flex flex-col gap-1">
                <label
                  class="text-[11px] font-medium"
                  style="color: var(--text-muted);"
                >
                  Method
                </label>
                <select
                  value={selectedNode.data.method}
                  onchange={(e) => updateField("method", e.currentTarget.value)}
                  class="rounded-lg px-2.5 py-1.5 border outline-none"
                  style="background: var(--surface-alt); border-color: var(--border); color: var(--text);"
                >
                  <option value="GET">GET</option>
                  <option value="POST">POST</option>
                </select>
              </div>

              <div class="flex flex-col gap-1">
                <label
                  class="text-[11px] font-medium"
                  style="color: var(--text-muted);"
                >
                  URL
                </label>
                <input
                  value={selectedNode.data.url}
                  oninput={(e) => updateField("url", e.currentTarget.value)}
                  placeholder="https://api.example.com"
                  class="rounded-lg px-2.5 py-1.5 border outline-none"
                  style="background: var(--surface-alt); border-color: var(--border); color: var(--text);"
                />
              </div>

              {#if selectedNode.data.method === "POST"}
                <div class="flex flex-col gap-1">
                  <label
                    class="text-[11px] font-medium"
                    style="color: var(--text-muted);"
                  >
                    Body
                  </label>
                  <textarea
                    value={selectedNode.data.body}
                    oninput={(e) => updateField("body", e.currentTarget.value)}
                    rows="3"
                    class="rounded-lg px-2.5 py-1.5 border font-mono text-[11px] outline-none"
                    style="background: var(--surface-alt); border-color: var(--border); color: var(--text);"
                  ></textarea>
                </div>
              {/if}
            {/if}

            {#if selectedNode.data.nodeType === "condition"}
              <div class="flex flex-col gap-1">
                <label
                  class="text-[11px] font-medium"
                  style="color: var(--text-muted);"
                >
                  Operator
                </label>
                <select
                  value={selectedNode.data.operator || "contains"}
                  onchange={(e) =>
                    updateField("operator", e.currentTarget.value)}
                  class="rounded-lg px-2.5 py-1.5 border outline-none"
                  style="background: var(--surface-alt); border-color: var(--border); color: var(--text);"
                >
                  <option value="contains">Contains</option>
                  <option value="equals">Equals</option>
                  <option value="not_contains">Not Contains</option>
                  <option value="not_empty">Not Empty</option>
                </select>
              </div>

              {#if selectedNode.data.operator !== "not_empty"}
                <div class="flex flex-col gap-1">
                  <label
                    class="text-[11px] font-medium"
                    style="color: var(--text-muted);"
                  >
                    Nilai
                  </label>
                  <input
                    value={selectedNode.data.value || ""}
                    oninput={(e) => updateField("value", e.currentTarget.value)}
                    placeholder="teks yang dicari"
                    class="rounded-lg px-2.5 py-1.5 border outline-none"
                    style="background: var(--surface-alt); border-color: var(--border); color: var(--text);"
                  />
                </div>
              {/if}

              <p
                class="text-[11px] leading-relaxed"
                style="color: var(--text-muted);"
              >
                Titik kiri (<span class="text-emerald-500 font-semibold">
                  T
                </span>) = True, titik kanan (<span
                  class="text-rose-500 font-semibold"
                >
                  F
                </span>) = False.
              </p>
            {/if}

            {#if selectedNode.data.nodeType === "shell"}
              <div class="flex flex-col gap-1">
                <label
                  class="text-[11px] font-medium"
                  style="color: var(--text-muted);"
                >
                  Command
                </label>
                <textarea
                  value={selectedNode.data.command}
                  oninput={(e) => updateField("command", e.currentTarget.value)}
                  placeholder="echo halo dunia"
                  rows="3"
                  class="rounded-lg px-2.5 py-1.5 border font-mono text-[11px] outline-none"
                  style="background: var(--surface-alt); border-color: var(--border); color: var(--text);"
                ></textarea>
              </div>
            {/if}

            <button
              onclick={deleteSelected}
              class="mt-1 flex items-center justify-center gap-1.5 px-2.5 py-2 rounded-lg border cursor-pointer hover:text-rose-500 hover:border-rose-500 transition-colors"
              style="background: var(--surface-alt); border-color: var(--border); color: var(--text-muted);"
            >
              <Trash2 size={13} /> Hapus Node
            </button>
          </div>
        {:else}
          <div
            class="rounded-xl border p-3 text-xs flex flex-col gap-2 leading-relaxed"
            style="background: var(--surface-alt); border-color: var(--border); color: var(--text-muted);"
          >
            <span class="font-semibold text-[11px]" style="color: var(--text);">
              Cara pakai
            </span>
            <ol
              class="list-decimal list-inside flex flex-col gap-1.5 text-[11px]"
            >
              <li>Pilih node di sidebar kiri.</li>
              <li>Tarik titik bawah node ke titik atas tujuan.</li>
              <li>Klik node buat atur URL, command, atau kondisi.</li>
              <li>Klik Simpan lalu Run untuk eksekusi.</li>
            </ol>
          </div>
        {/if}
      </div>

      <div class="border-t pt-4" style="border-color: var(--border);">
        <div class="flex items-center justify-between mb-2.5">
          <span
            class="text-[10px] font-semibold uppercase tracking-widest"
            style="color: var(--text-dim);"
          >
            Log Eksekusi
          </span>
          {#if logs.length > 0}
            <button
              onclick={() => (logs = [])}
              class="flex items-center gap-1 text-[10px] cursor-pointer"
              style="color: var(--text-muted);"
            >
              <RotateCcw size={11} /> Clear
            </button>
          {/if}
        </div>

        {#if logs.length === 0}
          <p class="text-xs" style="color: var(--text-dim);">
            Belum ada output.
          </p>
        {:else}
          <div class="flex flex-col gap-2">
            {#each logs as log}
              <div
                class="p-2.5 rounded-xl border text-xs"
                style="background: var(--surface-alt); border-color: var(--border);"
              >
                <div class="flex items-center justify-between mb-1.5">
                  <span
                    class="font-medium text-[11px]"
                    style="color: var(--text);"
                  >
                    {log.node_type}
                  </span>
                  <span
                    class="text-[10px] font-mono uppercase px-1.5 py-0.5 rounded"
                    style="background: var(--surface); color: {log.status ===
                      'error' || log.status === 'false'
                      ? '#ef4444'
                      : '#22c55e'};"
                  >
                    {log.status}
                  </span>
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
  </div>
</div>
