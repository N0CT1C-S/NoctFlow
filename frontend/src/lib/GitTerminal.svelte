<script>
  let { open = $bindable(false), apiBase = "" } = $props();
  let cmd = $state("");
  let commitMsg = $state("");
  let busy = $state(false);
  let logs = $state([
    { type: "sys", text: "Git terminal siap. Hubungkan repo lalu commit & push." }
  ]);

  async function runCmd(command) {
    const clean = command.trim();
    if (!clean || busy) return;
    logs = [...logs, { type: "in", text: `$ ${clean}` }];
    cmd = "";
    busy = true;
    try {
      const res = await fetch(`${apiBase}/api/git/exec`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ cmd: clean })
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        logs = [...logs, { type: "err", text: data.error || `HTTP ${res.status}` }];
      } else {
        logs = [...logs, { type: "out", text: data.output || "OK" }];
      }
    } catch (e) {
      logs = [...logs, { type: "err", text: e.message || "Gagal terhubung ke backend" }];
    } finally {
      busy = false;
    }
  }

  async function quickPush() {
    const msg = commitMsg.trim() || "update workflow";
    commitMsg = "";
    await runCmd(`git add . && git commit -m "${msg}" && git push`);
  }

  function onSubmit(e) {
    e.preventDefault();
    runCmd(cmd);
  }
</script>

{#if open}
  <div class="git-drawer">
    <div class="git-bar">
      <span class="git-title">Git Terminal</span>
      <div class="git-actions">
        <input
          class="git-input"
          placeholder="pesan commit..."
          bind:value={commitMsg}
          onkeydown={(e) => e.key === "Enter" && quickPush()}
        />
        <button class="git-btn primary" disabled={busy} onclick={quickPush}>
          Commit & Push
        </button>
        <button class="git-btn" disabled={busy} onclick={() => runCmd("git status")}>
          Status
        </button>
        <button class="git-btn" onclick={() => (logs = [])}>
          Clear
        </button>
        <button class="git-btn" onclick={() => (open = false)}>
          Tutup
        </button>
      </div>
    </div>

    <div class="git-logs">
      {#each logs as line}
        <pre class="git-line {line.type}">{line.text}</pre>
      {/each}
    </div>

    <form class="git-prompt" onsubmit={onSubmit}>
      <span class="git-prefix">$</span>
      <input
        class="git-cmd"
        placeholder="git status / git remote -v / git push"
        bind:value={cmd}
        disabled={busy}
      />
    </form>
  </div>
{/if}

<style>
  .git-drawer {
    position: fixed;
    left: 0;
    right: 0;
    bottom: 0;
    height: 240px;
    background: var(--surface, #0c0d10);
    border-top: 1px solid var(--border, #23262d);
    display: flex;
    flex-direction: column;
    z-index: 10000;
    font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
  }
  .git-bar {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
    padding: 8px 12px;
    border-bottom: 1px solid var(--border, #23262d);
  }
  .git-title {
    font-size: 12px;
    font-weight: 600;
    color: var(--text, #e5e7eb);
  }
  .git-actions {
    display: flex;
    align-items: center;
    gap: 6px;
  }
  .git-input,
  .git-cmd {
    background: var(--surface-alt, #14161b);
    border: 1px solid var(--border, #23262d);
    color: var(--text, #e5e7eb);
    border-radius: 6px;
    padding: 4px 8px;
    font-size: 12px;
    outline: none;
  }
  .git-btn {
    background: var(--surface-alt, #14161b);
    border: 1px solid var(--border, #23262d);
    color: var(--text, #e5e7eb);
    border-radius: 6px;
    padding: 4px 10px;
    font-size: 11px;
    cursor: pointer;
  }
  .git-btn.primary {
    background: var(--accent, #ea580c);
    border-color: transparent;
    color: #fff;
  }
  .git-btn:disabled {
    opacity: 0.5;
    cursor: not-allowed;
  }
  .git-logs {
    flex: 1;
    overflow-y: auto;
    padding: 8px 12px;
    display: flex;
    flex-direction: column;
    gap: 4px;
  }
  .git-line {
    margin: 0;
    font-size: 12px;
    white-space: pre-wrap;
    color: var(--text-muted, #9ca3af);
  }
  .git-line.in {
    color: var(--text, #e5e7eb);
  }
  .git-line.err {
    color: #f87171;
  }
  .git-prompt {
    display: flex;
    align-items: center;
    gap: 8px;
    padding: 8px 12px;
    border-top: 1px solid var(--border, #23262d);
  }
  .git-prefix {
    color: var(--accent, #ea580c);
    font-size: 12px;
  }
  .git-cmd {
    flex: 1;
  }
</style>
