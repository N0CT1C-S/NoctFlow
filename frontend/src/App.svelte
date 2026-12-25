<script>
  import { onMount } from 'svelte';
  import { SvelteFlow, Background, Controls } from '@xyflow/svelte';
  import NoctNode from './NoctNode.svelte';
  import { Play, Save, Plus, Terminal, Globe, Zap, Trash2, Copy, Check, GitBranch, Sun, Moon } from 'lucide-svelte';

  const API = 'http://localhost:3000';
  const nodeTypes = { noct: NoctNode };

  let workflowName = $state('Workflow Baru');
  let savedId = $state(null);
  let statusText = $state('Siap');
  let logs = $state([]);
  let selectedId = $state(null);
  let workflows = $state([]);
  let theme = $state(localStorage.getItem('noct-theme') || 'dark');
  let isDark = $derived(theme === 'dark');
  function toggleTheme() {
    theme = isDark ? 'light' : 'dark';
    localStorage.setItem('noct-theme', theme);
  }
  let copied = $state(false);
  let copiedCurl = $state(false);
  let curlCmd = $derived(webhookUrl ? `curl -X POST ${webhookUrl} -H "Content-Type: application/json" -d '{"pesan":"tes"}'` : "");

  function copyCurl() {
    if (!curlCmd) return;
    navigator.clipboard.writeText(curlCmd);
    copiedCurl = true;
    setTimeout(() => (copiedCurl = false), 1500);
  }
  let webhookUrl = $derived(savedId ? `${API}/webhook/${savedId}` : '');

  function copyWebhook() {
    if (!webhookUrl) return;
    navigator.clipboard.writeText(webhookUrl);
    copied = true;
    setTimeout(() => (copied = false), 1500);
  }

  let nodes = $state.raw([
    {
      id: '1',
      type: 'noct',
      position: { x: 180, y: 120 },
      data: { label: 'Trigger', nodeType: 'trigger', url: '', method: 'GET', body: '', command: '', operator: 'contains', value: '' }
    }
  ]);

  let edges = $state.raw([]);

  let selectedNode = $derived(nodes.find((n) => n.id === selectedId));

  onMount(() => {
    fetchWorkflows();
  });

  async function fetchWorkflows() {
    const res = await fetch(`${API}/api/workflows`);
    if (res.ok) workflows = await res.json();
  }

  function newWorkflow() {
    if (nodes.length > 1 || edges.length > 0) {
      if (!confirm("Pindah ke workflow baru? Perubahan yang belum disimpan bakal hilang.")) return;
    }
    savedId = null;
    workflowName = 'Workflow Baru';
    logs = [];
    selectedId = null;
    statusText = 'Siap';
    nodes = [
      {
        id: '1',
        type: 'noct',
        position: { x: 180, y: 120 },
        data: { label: 'Trigger', nodeType: 'trigger', url: '', method: 'GET', body: '', command: '', operator: 'contains', value: '' }
      }
    ];
    edges = [];
  }

  function openWorkflow(wf) {
    if (wf.id === savedId) return;
    if (nodes.length > 1 || edges.length > 0) {
      if (!confirm("Pindah workflow? Perubahan yang belum disimpan bakal hilang.")) return;
    }
    savedId = wf.id;
    workflowName = wf.name;
    selectedId = null;
    logs = [];
    statusText = `Dibuka (${wf.id.slice(0, 8)})`;

    const rawNodes = JSON.parse(wf.nodes_json || '[]');
    nodes = rawNodes.map((n, i) => ({
      id: n.id,
      type: 'noct',
      position: n.position || { x: 180, y: 80 + i * 120 },
      data: {
        label: n.data?.label || n.type,
        nodeType: n.data?.nodeType || n.type,
        url: n.data?.url || '',
        method: n.data?.method || 'GET',
        body: n.data?.body || '',
        command: n.data?.command || ''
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
    }
  }

  function addNode(nodeType, label) {
    const id = String(Date.now());
    nodes = [
      ...nodes,
      {
        id,
        type: 'noct',
        position: { x: 180 + nodes.length * 40, y: 160 + nodes.length * 40 },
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
    statusText = 'Menyimpan...';
    const payload = {
      name: workflowName,
      nodes_json: JSON.stringify(
        nodes.map((n) => ({
          id: n.id,
          type: n.data.nodeType,
          position: n.position,
          data: n.data
        }))
      ),
      edges_json: JSON.stringify(edges.map((e) => ({ source: e.source, target: e.target, source_handle: e.sourceHandle || null })))
    };

    const res = await fetch(`${API}/api/workflows`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    });

    if (res.ok) {
      const data = await res.json();
      savedId = data.id;
      statusText = `Tersimpan (${savedId.slice(0, 8)})`;
      await fetchWorkflows();
    } else {
      statusText = 'Gagal simpan';
    }
  }

  async function runWorkflow() {
    await saveWorkflow();
    if (!savedId) return;

    statusText = 'Menjalankan...';
    logs = [];

    const res = await fetch(`${API}/api/workflows/${savedId}/run`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({})
    });

    if (res.ok) {
      const exec = await res.json();
      statusText = exec.status === 'success' ? 'Selesai' : 'Gagal';
      logs = JSON.parse(exec.logs_json || '[]');
    } else {
      statusText = 'Error server';
    }
  }
</script>

<div class="flex flex-col h-screen {isDark ? 'bg-[#0a0a0a] text-neutral-200' : 'bg-neutral-50 text-neutral-900'}">
  <header class="h-12 px-4 border-b flex items-center justify-between {isDark ? 'border-neutral-800 bg-[#0f0f0f]' : 'border-neutral-200 bg-white'}">
    <div class="flex items-center gap-3">
      <span class="font-semibold tracking-tight {isDark ? 'text-white' : 'text-neutral-900'}">NoctFlow</span>
      <input
        bind:value={workflowName}
        class="border rounded px-2 py-1 text-xs outline-none {isDark ? 'bg-neutral-900 border-neutral-800 text-neutral-200 focus:border-neutral-600' : 'bg-neutral-100 border-neutral-300 text-neutral-900 focus:border-neutral-500'}"
      />
      <span class="text-xs text-neutral-500">{statusText}</span>
    </div>

    <div class="flex items-center gap-2">
      <button
        onclick={toggleTheme}
        class="p-1.5 rounded border cursor-pointer {isDark ? 'border-neutral-700 hover:bg-neutral-800 text-neutral-200' : 'border-neutral-300 hover:bg-neutral-100 text-neutral-700'}"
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
        class="flex items-center gap-1.5 px-3 py-1.5 text-xs border border-neutral-700 rounded hover:bg-neutral-800 cursor-pointer"
      >
        <Save size={14} /> Simpan
      </button>
      <button
        onclick={runWorkflow}
        class="flex items-center gap-1.5 px-3 py-1.5 text-xs bg-white text-black font-medium rounded hover:bg-neutral-200 cursor-pointer"
      >
        <Play size={14} /> Run
      </button>
    </div>
  </header>

  <div class="flex flex-1 overflow-hidden">
    <aside class="w-52 border-r p-3 flex flex-col gap-4 overflow-y-auto {isDark ? 'border-neutral-800 bg-[#0f0f0f]' : 'border-neutral-200 bg-white'}">
      <div class="flex flex-col gap-2">
        <div class="text-[11px] uppercase tracking-wider text-neutral-500">Tambah Node</div>
        <button
          onclick={() => addNode('trigger', 'Trigger')}
          class="flex items-center gap-2 px-2.5 py-2 text-xs border border-neutral-800 rounded hover:border-neutral-600 text-left cursor-pointer"
        >
          <Zap size={14} /> Trigger
        </button>
        <button
          onclick={() => addNode('http_request', 'HTTP Request')}
          class="flex items-center gap-2 px-2.5 py-2 text-xs border border-neutral-800 rounded hover:border-neutral-600 text-left cursor-pointer"
        >
          <Globe size={14} /> HTTP Request
        </button>
        <button
          onclick={() => addNode('shell', 'Shell')}
          class="flex items-center gap-2 px-2.5 py-2 text-xs border border-neutral-800 rounded hover:border-neutral-600 text-left cursor-pointer"
        >
          <Terminal size={14} /> Shell
        </button>
        <button
          onclick={() => addNode('condition', 'Condition')}
          class="flex items-center gap-2 px-2.5 py-2 text-xs border border-neutral-800 rounded hover:border-neutral-600 text-left cursor-pointer"
        >
          <GitBranch size={14} /> Condition
        </button>
      </div>

      <div class="border-t border-neutral-800 pt-3 flex flex-col gap-2">
        <div class="flex items-center justify-between">
          <span class="text-[11px] uppercase tracking-wider text-neutral-500">Tersimpan</span>
          <button
            onclick={newWorkflow}
            class="flex items-center gap-1 text-[11px] text-neutral-400 hover:text-white cursor-pointer"
          >
            <Plus size={12} /> Baru
          </button>
        </div>

        {#if workflows.length === 0}
          <p class="text-xs text-neutral-600">Belum ada workflow.</p>
        {:else}
          <div class="flex flex-col gap-1.5">
            {#each workflows as wf}
              <div
                role="button"
                tabindex="0"
                onclick={() => openWorkflow(wf)}
                onkeydown={(e) => e.key === 'Enter' && openWorkflow(wf)}
                class="flex items-center justify-between px-2.5 py-2 rounded border text-xs cursor-pointer transition-colors {savedId === wf.id ? 'border-white bg-neutral-900 text-white' : 'border-neutral-800 hover:border-neutral-600 text-neutral-300'}"
              >
                <span class="truncate pr-2">{wf.name}</span>
                <button
                  onclick={(e) => deleteWorkflow(wf.id, e)}
                  class="text-neutral-500 hover:text-red-400 shrink-0 cursor-pointer"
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

    <main class="flex-1 relative">
      <SvelteFlow
        bind:nodes
        bind:edges
        {nodeTypes}
        fitView
        colorMode={theme}
        proOptions={{ hideAttribution: true }}
        onnodeclick={({ node }) => (selectedId = node.id)}
      >
        <Background gap={20} size={1} />
        <Controls />
      </SvelteFlow>
    </main>

    <aside class="w-72 border-l p-3 flex flex-col gap-4 overflow-y-auto {isDark ? 'border-neutral-800 bg-[#0f0f0f]' : 'border-neutral-200 bg-white'}">
      <div>
        <div class="text-[11px] uppercase tracking-wider text-neutral-500 mb-2">Konfigurasi</div>
        {#if selectedNode}
          <div class="flex flex-col gap-2 text-xs">
            <label class="text-neutral-400">Label</label>
            <input
              value={selectedNode.data.label}
              oninput={(e) => updateField('label', e.currentTarget.value)}
              class="bg-neutral-900 border border-neutral-800 rounded px-2 py-1.5 outline-none"
            />

            {#if selectedNode.data.nodeType === 'trigger'}
              <label class="text-neutral-400 mt-1">Webhook URL (POST)</label>
              {#if webhookUrl}
                <div class="flex gap-1">
                  <input
                    readonly
                    value={webhookUrl}
                    class="flex-1 bg-neutral-900 border border-neutral-800 rounded px-2 py-1.5 font-mono text-[11px] outline-none"
                  />
                  <button
                    onclick={copyWebhook}
                    class="px-2 border border-neutral-800 rounded hover:border-neutral-600 cursor-pointer"
                    aria-label="Salin webhook"
                  >
                    {#if copied}
                      <Check size={13} />
                    {:else}
                      <Copy size={13} />
                    {/if}
                  </button>
                </div>
                <p class="text-[11px] text-neutral-500 mt-2 leading-relaxed">
                  Kirim POST ke URL di atas buat memicu workflow dari luar. Data JSON masuk ke node berikutnya lewat <code class="text-neutral-300">&#123;&#123;input&#125;&#125;</code>.
                </p>
                <div class="flex items-center justify-between mt-2">
                  <span class="text-[11px] text-neutral-400">Contoh tes di terminal</span>
                  <button
                    onclick={copyCurl}
                    class="flex items-center gap-1 text-[10px] text-neutral-400 hover:text-white cursor-pointer"
                  >
                    {#if copiedCurl}
                      <Check size={11} /> Tersalin
                    {:else}
                      <Copy size={11} /> Salin
                    {/if}
                  </button>
                </div>
                <pre class="bg-neutral-900 border border-neutral-800 rounded p-2 font-mono text-[10px] text-neutral-300 whitespace-pre-wrap break-all">{curlCmd}</pre>
              {:else}
                <p class="text-[11px] text-neutral-500">Klik Simpan dulu untuk membuat URL webhook.</p>
              {/if}
            {/if}

            {#if selectedNode.data.nodeType === 'http_request'}
              <label class="text-neutral-400 mt-1">Method</label>
              <select
                value={selectedNode.data.method}
                onchange={(e) => updateField('method', e.currentTarget.value)}
                class="bg-neutral-900 border border-neutral-800 rounded px-2 py-1.5 outline-none"
              >
                <option value="GET">GET</option>
                <option value="POST">POST</option>
              </select>

              <label class="text-neutral-400 mt-1">URL</label>
              <input
                value={selectedNode.data.url}
                oninput={(e) => updateField('url', e.currentTarget.value)}
                placeholder="https://api.example.com"
                class="bg-neutral-900 border border-neutral-800 rounded px-2 py-1.5 outline-none"
              />

              {#if selectedNode.data.method === 'POST'}
                <label class="text-neutral-400 mt-1">Body</label>
                <textarea
                  value={selectedNode.data.body}
                  oninput={(e) => updateField('body', e.currentTarget.value)}
                  rows="3"
                  class="bg-neutral-900 border border-neutral-800 rounded px-2 py-1.5 outline-none"
                ></textarea>
              {/if}
            {/if}

            {#if selectedNode.data.nodeType === 'condition'}
              <label class="text-neutral-400 mt-1">Operator</label>
              <select
                value={selectedNode.data.operator || 'contains'}
                onchange={(e) => updateField('operator', e.currentTarget.value)}
                class="bg-neutral-900 border border-neutral-800 rounded px-2 py-1.5 outline-none"
              >
                <option value="contains">Contains</option>
                <option value="equals">Equals</option>
                <option value="not_contains">Not Contains</option>
                <option value="not_empty">Not Empty</option>
              </select>

              {#if selectedNode.data.operator !== 'not_empty'}
                <label class="text-neutral-400 mt-1">Nilai</label>
                <input
                  value={selectedNode.data.value || ''}
                  oninput={(e) => updateField('value', e.currentTarget.value)}
                  placeholder="teks yang dicari"
                  class="bg-neutral-900 border border-neutral-800 rounded px-2 py-1.5 outline-none"
                />
              {/if}

              <p class="text-[11px] text-neutral-500 mt-1 leading-relaxed">
                Titik bawah kiri = <span class="text-neutral-300">True</span>, titik bawah kanan = <span class="text-neutral-300">False</span>.
              </p>
            {/if}

            {#if selectedNode.data.nodeType === 'shell'}
              <label class="text-neutral-400 mt-1">Command</label>
              <textarea
                value={selectedNode.data.command}
                oninput={(e) => updateField('command', e.currentTarget.value)}
                placeholder="echo halo dunia"
                rows="3"
                class="bg-neutral-900 border border-neutral-800 rounded px-2 py-1.5 font-mono outline-none"
              ></textarea>
            {/if}

            <button
              onclick={deleteSelected}
              class="mt-2 flex items-center justify-center gap-1.5 px-2.5 py-1.5 border border-neutral-800 text-neutral-400 rounded hover:border-red-900 hover:text-red-400 cursor-pointer"
            >
              <Trash2 size={13} /> Hapus Node
            </button>
          </div>
        {:else}
          <div class="text-xs text-neutral-400 flex flex-col gap-2 leading-relaxed">
            <p class="text-neutral-300 font-medium">Cara pakai:</p>
            <ol class="list-decimal list-inside flex flex-col gap-1.5 text-[11px] text-neutral-400">
              <li>Pilih node di sidebar kiri (Trigger, HTTP Request, Shell).</li>
              <li>Tarik garis dari titik bawah node ke titik atas node tujuan.</li>
              <li>Klik node untuk atur perintah atau URL webhook.</li>
              <li>Klik <span class="text-neutral-200">Simpan</span> untuk dapat ID workflow, lalu <span class="text-neutral-200">Run</span> untuk jalanin.</li>
            </ol>
          </div>
        {/if}
      </div>

      <div class="border-t border-neutral-800 pt-3">
        <div class="text-[11px] uppercase tracking-wider text-neutral-500 mb-2">Log Eksekusi</div>
        {#if logs.length === 0}
          <p class="text-xs text-neutral-600">Belum ada output.</p>
        {:else}
          <div class="flex flex-col gap-2">
            {#each logs as log}
              <div class="p-2 rounded border border-neutral-800 bg-neutral-900 text-xs">
                <div class="flex justify-between text-neutral-400 mb-1">
                  <span>{log.node_type}</span>
                  <span>{log.status}</span>
                </div>
                <pre class="whitespace-pre-wrap break-all font-mono text-[11px] text-neutral-200">{log.output}</pre>
              </div>
            {/each}
          </div>
        {/if}
      </div>
    </aside>
  </div>
</div>
