<script>
  import { onMount } from 'svelte';
  import { SvelteFlow, Background, Controls, MiniMap } from '@xyflow/svelte';
  import NoctNode from './NoctNode.svelte';
  import {
    Play, Save, Plus, Terminal, Send, Zap, Trash2,
    Copy, Check, GitBranch, Sun, Moon, RotateCcw,
    ChevronDown, Download, FilePlus, User, LogOut, X, Mail, Lock, Eye, EyeOff, Settings, Server, Palette, Database, Shield
  } from 'lucide-svelte';

  let API = $state(localStorage.getItem('noct-api') || 'http://localhost:3000');
  const nodeTypes = { noct: NoctNode };

  let theme = $state(localStorage.getItem('noct-theme') || 'dark');
  let isDark = $derived(theme === 'dark');

  let workflowName = $state('Workflow Baru');
  let savedId = $state(null);
  let statusText = $state('Siap');
  let statusKind = $state('idle');
  let logs = $state([]);
  let selectedId = $state(null);
  let workflows = $state([]);
  let copied = $state(false);
  let copiedCurl = $state(false);

  let saveMenuOpen = $state(false);
  let saveAsOpen = $state(false);
  let saveAsName = $state('');

  let toast = $state(null);
  let toastTimer = null;

  let user = $state(JSON.parse(localStorage.getItem('noct-user') || 'null'));
  let authOpen = $state(false);
  let authMode = $state('login');
  let authEmail = $state('');
  let authPass = $state('');
  let authName = $state('');
  let authError = $state('');
  let showPass = $state(false);
  let settingsOpen = $state(false);
  let settingsTab = $state('akun');
  let showGrid = $state(localStorage.getItem('noct-grid') !== 'false');
  let showMiniMap = $state(localStorage.getItem('noct-minimap') !== 'false');
  let editName = $state('');
  let apiInput = $state(localStorage.getItem('noct-api') || 'http://localhost:3000');
  let pingStatus = $state('');

  let nodes = $state.raw([
    {
      id: '1',
      type: 'noct',
      position: { x: 200, y: 100 },
      data: { label: 'Trigger', nodeType: 'trigger', url: '', method: 'GET', body: '', command: '', operator: 'contains', value: '' }
    }
  ]);

  let edges = $state.raw([]);

  let selectedNode = $derived(nodes.find((n) => n.id === selectedId));
  let webhookUrl = $derived(savedId ? `${API}/webhook/${savedId}` : '');
  let curlCmd = $derived(
    webhookUrl
      ? `curl -X POST ${webhookUrl} -H "Content-Type: application/json" -d '{"pesan":"tes"}'`
      : ''
  );

  let palette = [
    { type: 'trigger', label: 'Trigger', desc: 'Webhook masuk', color: '#f59e0b', icon: Zap },
    { type: 'http_request', label: 'HTTP Request', desc: 'API, WA, TG, GitHub', color: '#38bdf8', icon: Send },
    { type: 'shell', label: 'Shell', desc: 'Eksekusi perintah', color: '#22c55e', icon: Terminal },
    { type: 'condition', label: 'Condition', desc: 'Cabang If / Else', color: '#a855f7', icon: GitBranch }
  ];

  onMount(() => {
    document.documentElement.setAttribute('data-theme', theme);
    fetchWorkflows();
  });

  function showToast(msg, kind = 'success') {
    toast = { msg, kind };
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => (toast = null), 2600);
  }

  function miniNodeColor(n) {
    const t = n?.data?.nodeType;
    if (t === 'trigger') return '#f59e0b';
    if (t === 'http_request') return '#38bdf8';
    if (t === 'shell') return '#22c55e';
    if (t === 'condition') return '#a855f7';
    return '#71717a';
  }

  function openSettings(tab = 'akun') {
    settingsTab = tab;
    editName = user?.name || '';
    apiInput = API;
    pingStatus = '';
    settingsOpen = true;
  }

  function saveProfile() {
    if (!user || !editName.trim()) return;
    user = { ...user, name: editName.trim() };
    localStorage.setItem('noct-user', JSON.stringify(user));
    showToast('Profil diperbarui');
  }

  function toggleGrid() {
    showGrid = !showGrid;
    localStorage.setItem('noct-grid', String(showGrid));
  }

  function toggleMiniMap() {
    showMiniMap = !showMiniMap;
    localStorage.setItem('noct-minimap', String(showMiniMap));
  }

  async function saveApiUrl() {
    const clean = apiInput.trim().replace(/\/$/, '') || 'http://localhost:3000';
    API = clean;
    localStorage.setItem('noct-api', clean);
    pingStatus = 'Mengecek...';
    try {
      const res = await fetch(`${clean}/api/workflows`);
      pingStatus = res.ok ? 'Terhubung' : `Error ${res.status}`;
      if (res.ok) await fetchWorkflows();
      showToast(res.ok ? 'Backend terhubung' : 'Backend merespons error', res.ok ? 'success' : 'error');
    } catch {
      pingStatus = 'Offline / tidak terjangkau';
      showToast('Gagal terhubung ke backend', 'error');
    }
  }

  function exportAllWorkflows() {
    const blob = new Blob([JSON.stringify(workflows, null, 2)], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = 'noctflow-backup.json';
    a.click();
    URL.revokeObjectURL(a.href);
    showToast('Backup semua workflow diunduh');
  }

  function resetLocalPrefs() {
    localStorage.removeItem('noct-api');
    localStorage.removeItem('noct-grid');
    localStorage.removeItem('noct-minimap');
    API = 'http://localhost:3000';
    apiInput = API;
    showGrid = true;
    showMiniMap = true;
    showToast('Pengaturan lokal direset');
  }

  function toggleTheme() {
    theme = isDark ? 'light' : 'dark';
    localStorage.setItem('noct-theme', theme);
    document.documentElement.setAttribute('data-theme', theme);
  }

  function copyWebhook() {
    if (!webhookUrl) return;
    navigator.clipboard.writeText(webhookUrl);
    copied = true;
    showToast('Webhook URL disalin');
    setTimeout(() => (copied = false), 1500);
  }

  function copyCurl() {
    if (!curlCmd) return;
    navigator.clipboard.writeText(curlCmd);
    copiedCurl = true;
    showToast('Perintah cURL disalin');
    setTimeout(() => (copiedCurl = false), 1500);
  }

  function buildPayload(nameOverride) {
    return {
      name: nameOverride || workflowName,
      nodes_json: JSON.stringify(
        nodes.map((n) => ({
          id: n.id,
          type: n.data.nodeType,
          position: n.position,
          data: n.data
        }))
      ),
      edges_json: JSON.stringify(
        edges.map((e) => ({
          source: e.source,
          target: e.target,
          source_handle: e.sourceHandle || null
        }))
      )
    };
  }

  async function fetchWorkflows() {
    try {
      const res = await fetch(`${API}/api/workflows`);
      if (res.ok) workflows = await res.json();
    } catch {
      statusText = 'Backend offline';
      statusKind = 'error';
    }
  }

  function newWorkflow() {
    if (nodes.length > 1 || edges.length > 0) {
      if (!confirm('Pindah ke workflow baru? Perubahan yang belum disimpan bakal hilang.')) return;
    }
    savedId = null;
    workflowName = 'Workflow Baru';
    logs = [];
    selectedId = null;
    statusText = 'Siap';
    statusKind = 'idle';
    nodes = [
      {
        id: '1',
        type: 'noct',
        position: { x: 200, y: 100 },
        data: { label: 'Trigger', nodeType: 'trigger', url: '', method: 'GET', body: '', command: '', operator: 'contains', value: '' }
      }
    ];
    edges = [];
  }

  function openWorkflow(wf) {
    if (wf.id === savedId) return;
    savedId = wf.id;
    workflowName = wf.name;
    selectedId = null;
    logs = [];
    statusText = `Dibuka (${wf.id.slice(0, 8)})`;
    statusKind = 'idle';

    const rawNodes = JSON.parse(wf.nodes_json || '[]');
    nodes = rawNodes.map((n, i) => ({
      id: n.id,
      type: 'noct',
      position: n.position || { x: 200, y: 80 + i * 120 },
      data: {
        label: n.data?.label || n.type,
        nodeType: n.data?.nodeType || n.type,
        url: n.data?.url || '',
        method: n.data?.method || 'GET',
        body: n.data?.body || '',
        command: n.data?.command || '',
        operator: n.data?.operator || 'contains',
        value: n.data?.value || ''
      }
    }));

    const rawEdges = JSON.parse(wf.edges_json || '[]');
    edges = rawEdges.map((e, i) => ({
      id: e.id || `e-${e.source}-${e.target}-${i}`,
      source: e.source,
      target: e.target,
      sourceHandle: e.source_handle || null
    }));
  }

  async function deleteWorkflow(id, e) {
    e.stopPropagation();
    const res = await fetch(`${API}/api/workflows/${id}`, { method: 'DELETE' });
    if (res.ok) {
      if (savedId === id) newWorkflow();
      await fetchWorkflows();
      statusText = 'Terhapus';
      statusKind = 'idle';
      showToast('Workflow dihapus');
    }
  }

  function addNode(nodeType, label) {
    const id = String(Date.now());
    nodes = [
      ...nodes,
      {
        id,
        type: 'noct',
        position: { x: 180 + (nodes.length % 4) * 50, y: 140 + (nodes.length % 4) * 55 },
        data: { label, nodeType, url: '', method: 'GET', body: '', command: '', operator: 'contains', value: '' }
      }
    ];
    selectedId = id;
  }

  function updateField(field, value) {
    if (!selectedId) return;
    nodes = nodes.map((n) =>
      n.id === selectedId ? { ...n, data: { ...n.data, [field]: value } } : n
    );
  }

  function deleteSelected() {
    if (!selectedId) return;
    nodes = nodes.filter((n) => n.id !== selectedId);
    edges = edges.filter((e) => e.source !== selectedId && e.target !== selectedId);
    selectedId = null;
  }

  async function saveWorkflow() {
    saveMenuOpen = false;
    statusText = 'Menyimpan...';
    statusKind = 'running';

    const url = savedId ? `${API}/api/workflows/${savedId}` : `${API}/api/workflows`;
    const method = savedId ? 'PUT' : 'POST';

    const res = await fetch(url, {
      method,
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(buildPayload())
    });

    if (res.ok) {
      const data = await res.json();
      savedId = data.id;
      statusText = `Tersimpan (${savedId.slice(0, 8)})`;
      statusKind = 'success';
      await fetchWorkflows();
      showToast('Berhasil disimpan');
    } else {
      statusText = 'Gagal simpan';
      statusKind = 'error';
      showToast('Gagal menyimpan workflow', 'error');
    }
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
    statusText = 'Menyimpan salinan...';
    statusKind = 'running';

    const res = await fetch(`${API}/api/workflows`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(buildPayload(clean))
    });

    if (res.ok) {
      const data = await res.json();
      savedId = data.id;
      workflowName = clean;
      statusText = `Tersimpan (${savedId.slice(0, 8)})`;
      statusKind = 'success';
      await fetchWorkflows();
      showToast(`Disimpan sebagai "${clean}"`);
    } else {
      statusText = 'Gagal simpan';
      statusKind = 'error';
      showToast('Gagal menyimpan salinan', 'error');
    }
  }

  function exportJson() {
    saveMenuOpen = false;
    const blob = new Blob([JSON.stringify(buildPayload(), null, 2)], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `${workflowName.toLowerCase().replace(/\s+/g, '-') || 'noctflow'}.json`;
    a.click();
    URL.revokeObjectURL(a.href);
    showToast('File JSON diunduh');
  }

  async function runWorkflow() {
    await saveWorkflow();
    if (!savedId) return;

    statusText = 'Menjalankan...';
    statusKind = 'running';
    logs = [];

    const res = await fetch(`${API}/api/workflows/${savedId}/run`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({})
    });

    if (res.ok) {
      const exec = await res.json();
      statusText = exec.status === 'success' ? 'Selesai' : 'Gagal';
      statusKind = exec.status === 'success' ? 'success' : 'error';
      logs = JSON.parse(exec.logs_json || '[]');
      showToast(exec.status === 'success' ? 'Eksekusi selesai' : 'Eksekusi gagal', exec.status === 'success' ? 'success' : 'error');
    } else {
      statusText = 'Error server';
      statusKind = 'error';
      showToast('Server error', 'error');
    }
  }

  function submitAuth(e) {
    e.preventDefault();
    authError = '';
    if (!authEmail.includes('@') || authPass.length < 4) {
      authError = 'Email tidak valid atau password minimal 4 karakter.';
      return;
    }
    const profile = {
      name: authMode === 'register' && authName.trim() ? authName.trim() : authEmail.split('@')[0],
      email: authEmail.trim(),
      provider: authMode === 'register' ? 'NoctFlow' : 'Email'
    };
    user = profile;
    localStorage.setItem('noct-user', JSON.stringify(profile));
    authOpen = false;
    authPass = '';
    showToast(`Masuk sebagai ${profile.name}`);
  }

  function loginGoogle() {
    const profile = {
      name: 'Google User',
      email: 'user@gmail.com',
      provider: 'Google'
    };
    user = profile;
    localStorage.setItem('noct-user', JSON.stringify(profile));
    authOpen = false;
    showToast('Terhubung dengan Google');
  }

  function logout() {
    user = null;
    localStorage.removeItem('noct-user');
    showToast('Berhasil keluar');
  }

  function dotColor(kind) {
    if (kind === 'success') return '#22c55e';
    if (kind === 'error') return '#ef4444';
    if (kind === 'running') return '#f59e0b';
    return '#71717a';
  }
</script>

<svelte:window onclick={() => (saveMenuOpen = false)} />

<div class="flex flex-col h-screen overflow-hidden" style="background: var(--bg); color: var(--text);">
  <header
    class="h-14 px-4 border-b flex items-center justify-between shrink-0 backdrop-blur-md z-30"
    style="background: color-mix(in srgb, var(--surface) 90%, transparent); border-color: var(--border);"
  >
    <div class="flex items-center gap-3 min-w-0">
      <div class="flex items-center gap-2.5 shrink-0">
        <div
          class="w-7 h-7 rounded-lg flex items-center justify-center border"
          style="background: var(--accent); color: var(--accent-text); border-color: var(--border-strong);"
        >
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none">
            <path d="M5 17V7l7 10V7" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/>
            <circle cx="18.5" cy="7.5" r="2.2" fill="currentColor"/>
            <path d="M18.5 10v7" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/>
          </svg>
        </div>
        <span class="font-semibold text-sm tracking-tight">NoctFlow</span>
      </div>

      <span style="color: var(--border-strong);">/</span>

      <input
        bind:value={workflowName}
        class="rounded-lg px-2.5 py-1.5 text-xs border outline-none w-44 focus:border-zinc-500"
        style="background: var(--surface-alt); border-color: var(--border); color: var(--text);"
      />

      <div
        class="hidden sm:flex items-center gap-1.5 px-2.5 py-1 rounded-full border text-[11px]"
        style="background: var(--surface-alt); border-color: var(--border); color: var(--text-muted);"
      >
        <span class="w-1.5 h-1.5 rounded-full" style="background: {dotColor(statusKind)};"></span>
        <span>{statusText}</span>
      </div>
    </div>

    <div class="flex items-center gap-2 shrink-0">
      <button
        onclick={() => openSettings('akun')}
        class="p-2 rounded-lg border cursor-pointer"
        style="background: var(--surface-alt); border-color: var(--border); color: var(--text);"
        aria-label="Pengaturan"
      >
        <Settings size={14} />
      </button>

      <button
        onclick={toggleTheme}
        class="p-2 rounded-lg border cursor-pointer"
        style="background: var(--surface-alt); border-color: var(--border); color: var(--text);"
        aria-label="Ganti tema"
      >
        {#if isDark}
          <Sun size={14} />
        {:else}
          <Moon size={14} />
        {/if}
      </button>

      <div class="relative flex" onclick={(e) => e.stopPropagation()} onkeydown={() => {}} role="group">
        <button
          onclick={saveWorkflow}
          class="flex items-center gap-1.5 px-3 py-1.5 text-xs rounded-l-lg border cursor-pointer font-medium"
          style="background: var(--surface); border-color: var(--border); color: var(--text);"
        >
          <Save size={14} /> Simpan
        </button>
        <button
          onclick={() => (saveMenuOpen = !saveMenuOpen)}
          class="px-2 py-1.5 rounded-r-lg border border-l-0 cursor-pointer"
          style="background: var(--surface); border-color: var(--border); color: var(--text-muted);"
          aria-label="Menu simpan"
        >
          <ChevronDown size={13} />
        </button>

        {#if saveMenuOpen}
          <div
            class="noct-pop absolute right-0 top-10 w-44 rounded-xl border p-1 shadow-2xl z-50"
            style="background: var(--surface); border-color: var(--border);"
          >
            <button
              onclick={openSaveAs}
              class="w-full flex items-center gap-2 px-2.5 py-2 rounded-lg text-xs cursor-pointer text-left"
              style="color: var(--text);"
            >
              <FilePlus size={13} /> Simpan sebagai...
            </button>
            <button
              onclick={exportJson}
              class="w-full flex items-center gap-2 px-2.5 py-2 rounded-lg text-xs cursor-pointer text-left"
              style="color: var(--text);"
            >
              <Download size={13} /> Export JSON
            </button>
          </div>
        {/if}
      </div>

      <button
        onclick={runWorkflow}
        class="flex items-center gap-1.5 px-3.5 py-1.5 text-xs rounded-lg cursor-pointer hover:opacity-90 font-semibold"
        style="background: var(--accent); color: var(--accent-text);"
      >
        <Play size={14} /> Run
      </button>

      {#if user}
        <div
          class="flex items-center gap-2 pl-2 pr-1.5 py-1 rounded-lg border text-xs"
          style="background: var(--surface-alt); border-color: var(--border);"
        >
          <button
            onclick={() => openSettings('akun')}
            class="max-w-24 truncate font-medium cursor-pointer"
          >{user.name}</button>
          <button
            onclick={logout}
            class="p-1 rounded cursor-pointer hover:text-rose-500"
            style="color: var(--text-muted);"
            aria-label="Keluar"
          >
            <LogOut size={13} />
          </button>
        </div>
      {:else}
        <button
          onclick={() => {
            authError = '';
            authMode = 'login';
            authOpen = true;
          }}
          class="flex items-center gap-1.5 px-3 py-1.5 text-xs rounded-lg border cursor-pointer font-medium"
          style="background: var(--surface-alt); border-color: var(--border); color: var(--text);"
        >
          <User size={13} /> Masuk
        </button>
      {/if}
    </div>
  </header>

  <div class="flex flex-1 overflow-hidden">
    <aside
      class="w-60 border-r p-3.5 flex flex-col gap-5 overflow-y-auto shrink-0"
      style="background: var(--surface); border-color: var(--border);"
    >
      <div class="flex flex-col gap-2">
        <div class="text-[10px] font-semibold uppercase tracking-widest px-1" style="color: var(--text-dim);">
          Tambah Node
        </div>
        {#each palette as item}
          {@const Icon = item.icon}
          <button
            onclick={() => addNode(item.type, item.label)}
            class="flex items-center gap-2.5 p-2 rounded-xl border text-left cursor-pointer hover:border-zinc-500"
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
              <div class="text-[10px] truncate" style="color: var(--text-muted);">{item.desc}</div>
            </div>
          </button>
        {/each}
      </div>

      <div class="border-t pt-4 flex flex-col gap-2" style="border-color: var(--border);">
        <div class="flex items-center justify-between px-1">
          <span class="text-[10px] font-semibold uppercase tracking-widest" style="color: var(--text-dim);">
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
          <p class="text-xs px-1" style="color: var(--text-dim);">Belum ada workflow.</p>
        {:else}
          <div class="flex flex-col gap-1.5">
            {#each workflows as wf}
              {@const active = savedId === wf.id}
              <div
                role="button"
                tabindex="0"
                onclick={() => openWorkflow(wf)}
                onkeydown={(e) => e.key === 'Enter' && openWorkflow(wf)}
                class="flex items-center justify-between px-2.5 py-2 rounded-lg border text-xs cursor-pointer"
                style="background: {active ? 'var(--surface-hover)' : 'var(--surface-alt)'}; border-color: {active ? 'var(--accent)' : 'var(--border)'}; color: var(--text);"
              >
                <div class="min-w-0 pr-2">
                  <div class="truncate font-medium">{wf.name}</div>
                  <div class="text-[10px] font-mono" style="color: var(--text-dim);">{wf.id.slice(0, 8)}</div>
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
        {#if showGrid}
          <Background gap={22} size={1} patternColor={isDark ? '#23232a' : '#d4d4d8'} />
        {/if}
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
      </SvelteFlow>
    </main>

    <aside
      class="w-76 border-l p-3.5 flex flex-col gap-5 overflow-y-auto shrink-0"
      style="background: var(--surface); border-color: var(--border);"
    >
      <div>
        <div class="text-[10px] font-semibold uppercase tracking-widest mb-2.5" style="color: var(--text-dim);">
          Konfigurasi
        </div>

        {#if selectedNode}
          <div class="flex flex-col gap-2.5 text-xs">
            <div class="flex flex-col gap-1">
              <span class="text-[11px] font-medium" style="color: var(--text-muted);">Label</span>
              <input
                value={selectedNode.data.label}
                oninput={(e) => updateField('label', e.currentTarget.value)}
                class="rounded-lg px-2.5 py-1.5 border outline-none focus:border-zinc-500"
                style="background: var(--surface-alt); border-color: var(--border); color: var(--text);"
              />
            </div>

            {#if selectedNode.data.nodeType === 'trigger'}
              <div class="flex flex-col gap-1">
                <span class="text-[11px] font-medium" style="color: var(--text-muted);">Webhook URL (POST)</span>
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
                  <p class="text-[11px] leading-relaxed mt-1" style="color: var(--text-muted);">
                    Data masuk ke node berikutnya lewat <code class="font-mono px-1 rounded" style="background: var(--surface-alt);">&#123;&#123;input&#125;&#125;</code>.
                  </p>
                  <div class="flex items-center justify-between mt-1.5">
                    <span class="text-[11px]" style="color: var(--text-muted);">Contoh cURL</span>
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
                    style="background: var(--surface-alt); border-color: var(--border); color: var(--text);"
                  >{curlCmd}</pre>
                {:else}
                  <p class="text-[11px]" style="color: var(--text-muted);">Klik Simpan dulu untuk membuat URL webhook.</p>
                {/if}
              </div>
            {/if}

            {#if selectedNode.data.nodeType === 'http_request'}
              <div class="flex flex-col gap-1">
                <span class="text-[11px] font-medium" style="color: var(--text-muted);">Method</span>
                <select
                  value={selectedNode.data.method}
                  onchange={(e) => updateField('method', e.currentTarget.value)}
                  class="rounded-lg px-2.5 py-1.5 border outline-none"
                  style="background: var(--surface-alt); border-color: var(--border); color: var(--text);"
                >
                  <option value="GET">GET</option>
                  <option value="POST">POST</option>
                </select>
              </div>

              <div class="flex flex-col gap-1">
                <span class="text-[11px] font-medium" style="color: var(--text-muted);">URL</span>
                <input
                  value={selectedNode.data.url}
                  oninput={(e) => updateField('url', e.currentTarget.value)}
                  placeholder="https://api.example.com"
                  class="rounded-lg px-2.5 py-1.5 border outline-none focus:border-zinc-500"
                  style="background: var(--surface-alt); border-color: var(--border); color: var(--text);"
                />
              </div>

              {#if selectedNode.data.method === 'POST'}
                <div class="flex flex-col gap-1">
                  <span class="text-[11px] font-medium" style="color: var(--text-muted);">Body</span>
                  <textarea
                    value={selectedNode.data.body}
                    oninput={(e) => updateField('body', e.currentTarget.value)}
                    rows="3"
                    class="rounded-lg px-2.5 py-1.5 border font-mono text-[11px] outline-none focus:border-zinc-500"
                    style="background: var(--surface-alt); border-color: var(--border); color: var(--text);"
                  ></textarea>
                </div>
              {/if}
            {/if}

            {#if selectedNode.data.nodeType === 'condition'}
              <div class="flex flex-col gap-1">
                <span class="text-[11px] font-medium" style="color: var(--text-muted);">Operator</span>
                <select
                  value={selectedNode.data.operator || 'contains'}
                  onchange={(e) => updateField('operator', e.currentTarget.value)}
                  class="rounded-lg px-2.5 py-1.5 border outline-none"
                  style="background: var(--surface-alt); border-color: var(--border); color: var(--text);"
                >
                  <option value="contains">Contains</option>
                  <option value="equals">Equals</option>
                  <option value="not_contains">Not Contains</option>
                  <option value="not_empty">Not Empty</option>
                </select>
              </div>

              {#if selectedNode.data.operator !== 'not_empty'}
                <div class="flex flex-col gap-1">
                  <span class="text-[11px] font-medium" style="color: var(--text-muted);">Nilai</span>
                  <input
                    value={selectedNode.data.value || ''}
                    oninput={(e) => updateField('value', e.currentTarget.value)}
                    placeholder="teks yang dicari"
                    class="rounded-lg px-2.5 py-1.5 border outline-none focus:border-zinc-500"
                    style="background: var(--surface-alt); border-color: var(--border); color: var(--text);"
                  />
                </div>
              {/if}

              <p class="text-[11px] leading-relaxed" style="color: var(--text-muted);">
                Titik kiri (<span class="text-emerald-500 font-semibold">T</span>) = True, titik kanan (<span class="text-rose-500 font-semibold">F</span>) = False.
              </p>
            {/if}

            {#if selectedNode.data.nodeType === 'shell'}
              <div class="flex flex-col gap-1">
                <span class="text-[11px] font-medium" style="color: var(--text-muted);">Command</span>
                <textarea
                  value={selectedNode.data.command}
                  oninput={(e) => updateField('command', e.currentTarget.value)}
                  placeholder="echo halo dunia"
                  rows="3"
                  class="rounded-lg px-2.5 py-1.5 border font-mono text-[11px] outline-none focus:border-zinc-500"
                  style="background: var(--surface-alt); border-color: var(--border); color: var(--text);"
                ></textarea>
              </div>
            {/if}

            <button
              onclick={deleteSelected}
              class="mt-1 flex items-center justify-center gap-1.5 px-2.5 py-2 rounded-lg border cursor-pointer hover:text-rose-500 hover:border-rose-500"
              style="background: var(--surface-alt); border-color: var(--border); color: var(--text-muted);"
            >
              <Trash2 size={13} /> Hapus Node
            </button>
          </div>
        {:else}
          <div class="rounded-xl border p-3 text-xs flex flex-col gap-2 leading-relaxed" style="background: var(--surface-alt); border-color: var(--border); color: var(--text-muted);">
            <span class="font-semibold text-[11px]" style="color: var(--text);">Cara pakai</span>
            <ol class="list-decimal list-inside flex flex-col gap-1.5 text-[11px]">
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
          <span class="text-[10px] font-semibold uppercase tracking-widest" style="color: var(--text-dim);">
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
          <p class="text-xs" style="color: var(--text-dim);">Belum ada output.</p>
        {:else}
          <div class="flex flex-col gap-2">
            {#each logs as log}
              <div
                class="p-2.5 rounded-xl border text-xs"
                style="background: var(--surface-alt); border-color: var(--border);"
              >
                <div class="flex items-center justify-between mb-1.5">
                  <span class="font-medium text-[11px]" style="color: var(--text);">{log.node_type}</span>
                  <span
                    class="text-[10px] font-mono uppercase px-1.5 py-0.5 rounded"
                    style="background: var(--surface); color: {log.status === 'error' || log.status === 'false' ? '#ef4444' : '#22c55e'};"
                  >
                    {log.status}
                  </span>
                </div>
                <pre class="whitespace-pre-wrap break-all font-mono text-[10px]" style="color: var(--text-muted);">{log.output}</pre>
              </div>
            {/each}
          </div>
        {/if}
      </div>
    </aside>
  </div>

  {#if saveAsOpen}
    <div class="fixed inset-0 bg-black/60 backdrop-blur-sm flex items-center justify-center z-50 p-4">
      <div
        class="noct-pop w-full max-w-sm rounded-2xl border p-5 shadow-2xl flex flex-col gap-4"
        style="background: var(--surface); border-color: var(--border);"
      >
        <div class="flex items-center justify-between">
          <span class="text-sm font-semibold">Simpan sebagai</span>
          <button onclick={() => (saveAsOpen = false)} class="cursor-pointer" style="color: var(--text-muted);">
            <X size={16} />
          </button>
        </div>
        <input
          bind:value={saveAsName}
          placeholder="Nama workflow baru"
          class="rounded-xl px-3 py-2 text-xs border outline-none focus:border-zinc-500"
          style="background: var(--surface-alt); border-color: var(--border); color: var(--text);"
          onkeydown={(e) => e.key === 'Enter' && confirmSaveAs()}
        />
        <div class="flex justify-end gap-2">
          <button
            onclick={() => (saveAsOpen = false)}
            class="px-3 py-1.5 text-xs rounded-lg border cursor-pointer"
            style="background: var(--surface-alt); border-color: var(--border); color: var(--text-muted);"
          >
            Batal
          </button>
          <button
            onclick={confirmSaveAs}
            class="px-3.5 py-1.5 text-xs rounded-lg font-semibold cursor-pointer"
            style="background: var(--accent); color: var(--accent-text);"
          >
            Simpan
          </button>
        </div>
      </div>
    </div>
  {/if}

  {#if authOpen}
    <div
      class="fixed inset-0 bg-black/75 backdrop-blur-md flex items-center justify-center z-50 p-4"
      onclick={() => (authOpen = false)}
      onkeydown={(e) => e.key === 'Escape' && (authOpen = false)}
      role="dialog"
      tabindex="-1"
    >
      <div
        class="noct-pop relative w-full max-w-[380px] rounded-2xl border p-7 shadow-2xl flex flex-col gap-5 overflow-hidden"
        style="background: color-mix(in srgb, var(--surface) 94%, transparent); border-color: var(--border);"
        onclick={(e) => e.stopPropagation()}
        onkeydown={() => {}}
        role="document"
      >
        <button
          onclick={() => (authOpen = false)}
          class="absolute right-4 top-4 p-1.5 rounded-lg cursor-pointer hover:bg-white/5"
          style="color: var(--text-muted);"
          aria-label="Tutup"
        >
          <X size={16} />
        </button>

        <div class="flex flex-col items-center text-center gap-2.5 pt-1">
          <div
            class="w-10 h-10 rounded-xl flex items-center justify-center border shadow-sm"
            style="background: var(--accent); color: var(--accent-text); border-color: var(--border-strong);"
          >
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none">
              <path d="M5 17V7l7 10V7" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/>
              <circle cx="18.5" cy="7.5" r="2.2" fill="currentColor"/>
              <path d="M18.5 10v7" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/>
            </svg>
          </div>
          <div>
            <div class="text-lg font-semibold tracking-tight">
              {authMode === 'login' ? 'Masuk ke NoctFlow' : 'Buat akun NoctFlow'}
            </div>
            <div class="text-xs mt-1" style="color: var(--text-muted);">
              {authMode === 'login' ? 'Lanjutkan ke workspace automasi kamu.' : 'Simpan dan kelola semua workflow dalam satu tempat.'}
            </div>
          </div>
        </div>

        <div
          class="grid grid-cols-2 p-1 rounded-xl border text-xs font-medium"
          style="background: var(--surface-alt); border-color: var(--border);"
        >
          <button
            type="button"
            onclick={() => { authMode = 'login'; authError = ''; }}
            class="py-1.5 rounded-lg cursor-pointer"
            style="background: {authMode === 'login' ? 'var(--surface)' : 'transparent'}; color: {authMode === 'login' ? 'var(--text)' : 'var(--text-muted)'};"
          >
            Masuk
          </button>
          <button
            type="button"
            onclick={() => { authMode = 'register'; authError = ''; }}
            class="py-1.5 rounded-lg cursor-pointer"
            style="background: {authMode === 'register' ? 'var(--surface)' : 'transparent'}; color: {authMode === 'register' ? 'var(--text)' : 'var(--text-muted)'};"
          >
            Daftar
          </button>
        </div>

        <button
          onclick={loginGoogle}
          class="w-full flex items-center justify-center gap-2.5 py-2.5 px-3 rounded-xl border text-xs font-medium cursor-pointer hover:border-zinc-500"
          style="background: var(--surface-alt); border-color: var(--border); color: var(--text);"
        >
          <svg width="15" height="15" viewBox="0 0 24 24">
            <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"/>
            <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"/>
            <path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l3.66-2.84z"/>
            <path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"/>
          </svg>
          Lanjutkan dengan Google
        </button>

        <div class="flex items-center gap-3 text-[10px] uppercase tracking-widest" style="color: var(--text-dim);">
          <div class="flex-1 h-px" style="background: var(--border);"></div>
          atau
          <div class="flex-1 h-px" style="background: var(--border);"></div>
        </div>

        <form onsubmit={submitAuth} class="flex flex-col gap-3 text-xs">
          {#if authMode === 'register'}
            <div class="relative">
              <User size={14} class="absolute left-3.5 top-3" style="color: var(--text-dim);" />
              <input
                bind:value={authName}
                placeholder="Nama lengkap"
                class="w-full rounded-xl pl-9 pr-3 py-2.5 border outline-none focus:border-zinc-500"
                style="background: var(--surface-alt); border-color: var(--border); color: var(--text);"
              />
            </div>
          {/if}

          <div class="relative">
            <Mail size={14} class="absolute left-3.5 top-3" style="color: var(--text-dim);" />
            <input
              type="email"
              bind:value={authEmail}
              placeholder="nama@email.com"
              autocomplete="email"
              class="w-full rounded-xl pl-9 pr-3 py-2.5 border outline-none focus:border-zinc-500"
              style="background: var(--surface-alt); border-color: var(--border); color: var(--text);"
            />
          </div>

          <div class="relative">
            <Lock size={14} class="absolute left-3.5 top-3" style="color: var(--text-dim);" />
            <input
              type={showPass ? 'text' : 'password'}
              bind:value={authPass}
              placeholder="Password"
              autocomplete="current-password"
              class="w-full rounded-xl pl-9 pr-9 py-2.5 border outline-none focus:border-zinc-500"
              style="background: var(--surface-alt); border-color: var(--border); color: var(--text);"
            />
            <button
              type="button"
              onclick={() => (showPass = !showPass)}
              class="absolute right-3 top-2.5 p-0.5 cursor-pointer"
              style="color: var(--text-dim);"
              aria-label="Lihat password"
            >
              {#if showPass}
                <EyeOff size={14} />
              {:else}
                <Eye size={14} />
              {/if}
            </button>
          </div>

          {#if authError}
            <p class="text-[11px] text-rose-500 px-1">{authError}</p>
          {/if}

          <button
            type="submit"
            class="mt-1 py-2.5 rounded-xl font-semibold cursor-pointer hover:opacity-90"
            style="background: var(--accent); color: var(--accent-text);"
          >
            {authMode === 'login' ? 'Masuk' : 'Daftar dengan NoctFlow'}
          </button>
        </form>
      </div>
    </div>
  {/if}

  {#if settingsOpen}
    <div
      class="fixed inset-0 bg-black/75 backdrop-blur-md flex items-center justify-center z-50 p-4"
      onclick={() => (settingsOpen = false)}
      onkeydown={(e) => e.key === 'Escape' && (settingsOpen = false)}
      role="dialog"
      tabindex="-1"
    >
      <div
        class="noct-pop w-full max-w-2xl rounded-2xl border shadow-2xl overflow-hidden flex flex-col sm:flex-row min-h-[420px] max-h-[85vh]"
        style="background: color-mix(in srgb, var(--surface) 95%, transparent); border-color: var(--border);"
        onclick={(e) => e.stopPropagation()}
        onkeydown={() => {}}
        role="document"
      >
        <div
          class="w-full sm:w-48 border-b sm:border-b-0 sm:border-r p-3 flex sm:flex-col gap-1 overflow-x-auto shrink-0"
          style="background: var(--surface-alt); border-color: var(--border);"
        >
          <div class="hidden sm:block text-[10px] font-semibold uppercase tracking-widest px-2.5 py-2" style="color: var(--text-dim);">
            Pengaturan
          </div>
          {#each [
            { id: 'akun', label: 'Akun', icon: User },
            { id: 'tampilan', label: 'Tampilan', icon: Palette },
            { id: 'backend', label: 'Backend', icon: Server },
            { id: 'data', label: 'Data', icon: Database }
          ] as tab}
            {@const Icon = tab.icon}
            <button
              onclick={() => (settingsTab = tab.id)}
              class="flex items-center gap-2 px-3 py-2 rounded-lg text-xs font-medium cursor-pointer shrink-0"
              style="background: {settingsTab === tab.id ? 'var(--surface-hover)' : 'transparent'}; color: {settingsTab === tab.id ? 'var(--text)' : 'var(--text-muted)'};"
            >
              <Icon size={14} /> {tab.label}
            </button>
          {/each}
        </div>

        <div class="flex-1 p-5 sm:p-6 flex flex-col gap-5 overflow-y-auto relative">
          <button
            onclick={() => (settingsOpen = false)}
            class="absolute right-4 top-4 p-1.5 rounded-lg cursor-pointer hover:bg-white/5"
            style="color: var(--text-muted);"
            aria-label="Tutup"
          >
            <X size={16} />
          </button>

          {#if settingsTab === 'akun'}
            <div>
              <div class="text-sm font-semibold">Akun</div>
              <div class="text-xs mt-0.5" style="color: var(--text-muted);">Kelola profil dan sesi masuk NoctFlow.</div>
            </div>

            {#if user}
              <div class="flex flex-col gap-4">
                <div class="flex items-center gap-3 p-3.5 rounded-xl border" style="background: var(--surface-alt); border-color: var(--border);">
                  <div class="w-10 h-10 rounded-full flex items-center justify-center text-sm font-bold border" style="background: var(--accent); color: var(--accent-text); border-color: var(--border-strong);">
                    {user.name.slice(0, 1).toUpperCase()}
                  </div>
                  <div class="min-w-0">
                    <div class="text-xs font-semibold truncate">{user.name}</div>
                    <div class="text-[11px] truncate" style="color: var(--text-muted);">{user.email}</div>
                  </div>
                  <span class="ml-auto text-[10px] px-2 py-0.5 rounded-full border" style="background: var(--surface); border-color: var(--border); color: var(--text-muted);">
                    {user.provider}
                  </span>
                </div>

                <div class="flex flex-col gap-1.5">
                  <span class="text-[11px] font-medium" style="color: var(--text-muted);">Nama Tampilan</span>
                  <div class="flex gap-2">
                    <input
                      bind:value={editName}
                      class="flex-1 rounded-xl px-3 py-2 text-xs border outline-none focus:border-zinc-500"
                      style="background: var(--surface-alt); border-color: var(--border); color: var(--text);"
                    />
                    <button
                      onclick={saveProfile}
                      class="px-3.5 py-2 rounded-xl text-xs font-semibold cursor-pointer"
                      style="background: var(--accent); color: var(--accent-text);"
                    >
                      Simpan
                    </button>
                  </div>
                </div>

                <div class="pt-3 border-t flex items-center justify-between" style="border-color: var(--border);">
                  <div class="text-xs" style="color: var(--text-muted);">Keluar dari sesi saat ini</div>
                  <button
                    onclick={() => { logout(); settingsOpen = false; }}
                    class="flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-xs cursor-pointer hover:text-rose-500 hover:border-rose-500"
                    style="background: var(--surface-alt); border-color: var(--border); color: var(--text);"
                  >
                    <LogOut size={13} /> Keluar
                  </button>
                </div>
              </div>
            {:else}
              <div class="p-4 rounded-xl border flex flex-col gap-3 items-start" style="background: var(--surface-alt); border-color: var(--border);">
                <div class="text-xs" style="color: var(--text-muted);">Kamu belum masuk ke akun NoctFlow.</div>
                <button
                  onclick={() => { settingsOpen = false; authOpen = true; }}
                  class="px-3.5 py-2 rounded-xl text-xs font-semibold cursor-pointer"
                  style="background: var(--accent); color: var(--accent-text);"
                >
                  Masuk / Daftar
                </button>
              </div>
            {/if}
          {/if}

          {#if settingsTab === 'tampilan'}
            <div>
              <div class="text-sm font-semibold">Tampilan</div>
              <div class="text-xs mt-0.5" style="color: var(--text-muted);">Atur tema dan elemen visual kanvas.</div>
            </div>

            <div class="flex flex-col gap-2.5 text-xs">
              <div class="flex items-center justify-between p-3.5 rounded-xl border" style="background: var(--surface-alt); border-color: var(--border);">
                <div>
                  <div class="font-medium">Tema Warna</div>
                  <div class="text-[11px]" style="color: var(--text-muted);">Mode saat ini: {isDark ? 'Gelap' : 'Terang'}</div>
                </div>
                <button
                  onclick={toggleTheme}
                  class="flex items-center gap-1.5 px-3 py-1.5 rounded-lg border cursor-pointer"
                  style="background: var(--surface); border-color: var(--border); color: var(--text);"
                >
                  {#if isDark}<Sun size={13} /> Terang{:else}<Moon size={13} /> Gelap{/if}
                </button>
              </div>

              <div class="flex items-center justify-between p-3.5 rounded-xl border" style="background: var(--surface-alt); border-color: var(--border);">
                <div>
                  <div class="font-medium">Grid Titik Kanvas</div>
                  <div class="text-[11px]" style="color: var(--text-muted);">Tampilkan pola titik latar belakang</div>
                </div>
                <button
                  onclick={toggleGrid}
                  class="px-3 py-1.5 rounded-lg border cursor-pointer font-medium"
                  style="background: {showGrid ? 'var(--accent)' : 'var(--surface)'}; color: {showGrid ? 'var(--accent-text)' : 'var(--text-muted)'}; border-color: var(--border);"
                >
                  {showGrid ? 'Aktif' : 'Mati'}
                </button>
              </div>

              <div class="flex items-center justify-between p-3.5 rounded-xl border" style="background: var(--surface-alt); border-color: var(--border);">
                <div>
                  <div class="font-medium">MiniMap</div>
                  <div class="text-[11px]" style="color: var(--text-muted);">Tampilkan peta kecil di pojok kanan bawah</div>
                </div>
                <button
                  onclick={toggleMiniMap}
                  class="px-3 py-1.5 rounded-lg border cursor-pointer font-medium"
                  style="background: {showMiniMap ? 'var(--accent)' : 'var(--surface)'}; color: {showMiniMap ? 'var(--accent-text)' : 'var(--text-muted)'}; border-color: var(--border);"
                >
                  {showMiniMap ? 'Aktif' : 'Mati'}
                </button>
              </div>
            </div>
          {/if}

          {#if settingsTab === 'backend'}
            <div>
              <div class="text-sm font-semibold">Backend API</div>
              <div class="text-xs mt-0.5" style="color: var(--text-muted);">Alamat server Rust/Axum untuk menyimpan dan menjalankan workflow.</div>
            </div>

            <div class="flex flex-col gap-3">
              <div class="flex flex-col gap-1.5">
                <span class="text-[11px] font-medium" style="color: var(--text-muted);">Base URL</span>
                <input
                  bind:value={apiInput}
                  placeholder="http://localhost:3000"
                  class="rounded-xl px-3 py-2 text-xs font-mono border outline-none focus:border-zinc-500"
                  style="background: var(--surface-alt); border-color: var(--border); color: var(--text);"
                />
              </div>

              <div class="flex items-center gap-3">
                <button
                  onclick={saveApiUrl}
                  class="px-3.5 py-2 rounded-xl text-xs font-semibold cursor-pointer"
                  style="background: var(--accent); color: var(--accent-text);"
                >
                  Simpan & Tes Koneksi
                </button>
                {#if pingStatus}
                  <span class="text-xs" style="color: {pingStatus === 'Terhubung' ? '#22c55e' : 'var(--text-muted)'};">{pingStatus}</span>
                {/if}
              </div>
            </div>
          {/if}

          {#if settingsTab === 'data'}
            <div>
              <div class="text-sm font-semibold">Data & Penyimpanan</div>
              <div class="text-xs mt-0.5" style="color: var(--text-muted);">Backup workflow dari database atau reset preferensi lokal.</div>
            </div>

            <div class="flex flex-col gap-2.5 text-xs">
              <div class="flex items-center justify-between p-3.5 rounded-xl border" style="background: var(--surface-alt); border-color: var(--border);">
                <div>
                  <div class="font-medium">Backup Semua Workflow</div>
                  <div class="text-[11px]" style="color: var(--text-muted);">{workflows.length} workflow tersimpan di server</div>
                </div>
                <button
                  onclick={exportAllWorkflows}
                  class="flex items-center gap-1.5 px-3 py-1.5 rounded-lg border cursor-pointer"
                  style="background: var(--surface); border-color: var(--border); color: var(--text);"
                >
                  <Download size={13} /> Export
                </button>
              </div>

              <div class="flex items-center justify-between p-3.5 rounded-xl border" style="background: var(--surface-alt); border-color: var(--border);">
                <div>
                  <div class="font-medium">Reset Pengaturan Lokal</div>
                  <div class="text-[11px]" style="color: var(--text-muted);">Kembalikan grid, MiniMap, dan API URL ke default</div>
                </div>
                <button
                  onclick={resetLocalPrefs}
                  class="px-3 py-1.5 rounded-lg border cursor-pointer hover:text-rose-500 hover:border-rose-500"
                  style="background: var(--surface); border-color: var(--border); color: var(--text);"
                >
                  Reset
                </button>
              </div>
            </div>
          {/if}
        </div>
      </div>
    </div>
  {/if}

  {#if toast}
    <div
      class="noct-pop fixed bottom-5 right-5 z-50 flex items-center gap-2 px-3.5 py-2.5 rounded-xl border text-xs font-medium shadow-2xl backdrop-blur-md"
      style="background: var(--surface); border-color: var(--border); color: var(--text);"
    >
      <span
        class="w-2 h-2 rounded-full"
        style="background: {toast.kind === 'error' ? '#ef4444' : '#22c55e'};"
      ></span>
      <span>{toast.msg}</span>
    </div>
  {/if}
</div>
