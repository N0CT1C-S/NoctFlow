<script>
  let { open = $bindable(false) } = $props();
  let mode = $state("user");
  let host = $state("NoctFlow");
  let theme = $state("dark");
  let autoSave = $state(true);
  let cmd = $state("");
  let history = $state([]);
  let histIdx = $state(-1);
  let logs = $state([
    { type: "sys", text: "NoctFlow CLI v1.0. Ketik 'help' atau '?' untuk daftar perintah." }
  ]);

  let prompt = $derived(
    mode === "user" ? `${host}>` : mode === "priv" ? `${host}#` : `${host}(config)#`
  );

  function push(type, text) {
    logs = [...logs, { type, text }];
  }

  function runCmd(raw) {
    const line = raw.trim();
    if (!line) return;
    push("in", `${prompt} ${line}`);
    history = [...history, line];
    histIdx = -1;
    cmd = "";

    const parts = line.split(/\s+/);
    const c = parts[0].toLowerCase();
    const arg = parts.slice(1).join(" ").toLowerCase();

    if (c === "clear") {
      logs = [];
      return;
    }

    if (c === "help" || c === "?") {
      if (mode === "user") {
        push("out", "  enable              Masuk ke privileged EXEC\n  show version        Info versi NoctFlow\n  show status         Ringkasan status lokal\n  clear               Bersihkan layar\n  exit                Tutup terminal");
      } else if (mode === "priv") {
        push("out", "  configure terminal  Masuk ke global config\n  show running-config Tampilkan konfigurasi aktif\n  show nodes          Daftar tipe node bawaan\n  disable             Kembali ke user mode\n  clear               Bersihkan layar\n  exit                Kembali ke user mode");
      } else {
        push("out", "  hostname <nama>     Ubah prompt hostname\n  theme <dark|light>  Ubah status tema\n  auto-save <on|off>  Toggle auto-save\n  end                 Keluar ke privileged EXEC\n  exit                Keluar ke privileged EXEC");
      }
      return;
    }

    if (mode === "user") {
      if (c === "enable" || c === "en") {
        mode = "priv";
        return;
      }
      if (c === "show" && arg === "version") {
        push("out", "NoctFlow Frontend v1.0 (Svelte 5 + Vite)");
        return;
      }
      if (c === "show" && arg === "status") {
        push("out", `Host: ${host} | Tema: ${theme} | Auto-save: ${autoSave ? "on" : "off"}`);
        return;
      }
      if (c === "exit") {
        open = false;
        return;
      }
    } else if (mode === "priv") {
      if ((c === "configure" || c === "conf") && (arg === "terminal" || arg === "t" || !arg)) {
        mode = "config";
        push("sys", "Enter configuration commands, one per line. End with 'end'.");
        return;
      }
      if (c === "show" && (arg === "running-config" || arg === "run")) {
        push("out", `hostname ${host}\ntheme ${theme}\nauto-save ${autoSave ? "on" : "off"}\nend`);
        return;
      }
      if (c === "show" && arg === "nodes") {
        push("out", "trigger, webhook, http, notify, ai-agent, shell, condition, wait, set");
        return;
      }
      if (c === "disable" || c === "exit") {
        mode = "user";
        return;
      }
    } else if (mode === "config") {
      if (c === "hostname" && parts.slice(1).join(" ")) {
        host = parts.slice(1).join(" ");
        push("out", `Hostname diubah ke ${host}`);
        return;
      }
      if (c === "theme" && (arg === "dark" || arg === "light")) {
        theme = arg;
        push("out", `Tema diset ke ${theme}`);
        return;
      }
      if (c === "auto-save" && (arg === "on" || arg === "off")) {
        autoSave = arg === "on";
        push("out", `Auto-save ${arg}`);
        return;
      }
      if (c === "end" || c === "exit") {
        mode = "priv";
        return;
      }
    }

    push("err", `% Invalid input detected: '${line}'`);
  }

  function onSubmit(e) {
    e.preventDefault();
    runCmd(cmd);
  }

  function onKeydown(e) {
    if (e.key === "ArrowUp" && history.length > 0) {
      e.preventDefault();
      histIdx = histIdx === -1 ? history.length - 1 : Math.max(0, histIdx - 1);
      cmd = history[histIdx];
    } else if (e.key === "ArrowDown" && histIdx !== -1) {
      e.preventDefault();
      histIdx = histIdx < history.length - 1 ? histIdx + 1 : -1;
      cmd = histIdx === -1 ? "" : history[histIdx];
    }
  }
</script>

{#if open}
  <div class="cli-drawer">
    <div class="cli-bar">
      <span class="cli-title">{host} CLI</span>
      <div class="cli-actions">
        <span class="cli-badge">{mode.toUpperCase()}</span>
        <button class="cli-btn" onclick={() => (logs = [])}>Clear</button>
        <button class="cli-btn" onclick={() => (open = false)}>Tutup</button>
      </div>
    </div>

    <div class="cli-logs">
      {#each logs as line}
        <pre class="cli-line {line.type}">{line.text}</pre>
      {/each}
    </div>

    <form class="cli-prompt" onsubmit={onSubmit}>
      <span class="cli-prefix">{prompt}</span>
      <input
        class="cli-cmd"
        placeholder="ketik perintah..."
        bind:value={cmd}
        onkeydown={onKeydown}
      />
    </form>
  </div>
{/if}

<style>
  .cli-drawer {
    position: fixed;
    left: 0;
    right: 0;
    bottom: 0;
    height: 250px;
    background: var(--surface, #0c0d10);
    border-top: 1px solid var(--border, #23262d);
    display: flex;
    flex-direction: column;
    z-index: 10000;
    font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
  }
  .cli-bar {
    display: flex;
    align-items: center;
    justify-content: space-between;
    padding: 8px 12px;
    border-bottom: 1px solid var(--border, #23262d);
  }
  .cli-title {
    font-size: 12px;
    font-weight: 600;
    color: var(--text, #e5e7eb);
  }
  .cli-actions {
    display: flex;
    align-items: center;
    gap: 8px;
  }
  .cli-badge {
    font-size: 10px;
    padding: 2px 6px;
    border-radius: 4px;
    border: 1px solid #D95F2B;
    color: #D95F2B;
  }
  .cli-btn {
    background: var(--surface-alt, #14161b);
    border: 1px solid var(--border, #23262d);
    color: var(--text, #e5e7eb);
    border-radius: 6px;
    padding: 4px 10px;
    font-size: 11px;
    cursor: pointer;
  }
  .cli-logs {
    flex: 1;
    overflow-y: auto;
    padding: 8px 12px;
    display: flex;
    flex-direction: column;
    gap: 4px;
  }
  .cli-line {
    margin: 0;
    font-size: 12px;
    white-space: pre-wrap;
    color: var(--text-muted, #9ca3af);
  }
  .cli-line.in {
    color: var(--text, #e5e7eb);
  }
  .cli-line.err {
    color: #f87171;
  }
  .cli-line.sys {
    color: #D95F2B;
  }
  .cli-prompt {
    display: flex;
    align-items: center;
    gap: 8px;
    padding: 8px 12px;
    border-top: 1px solid var(--border, #23262d);
  }
  .cli-prefix {
    color: #D95F2B;
    font-size: 12px;
    white-space: nowrap;
  }
  .cli-cmd {
    flex: 1;
    background: transparent;
    border: none;
    color: var(--text, #e5e7eb);
    font-size: 12px;
    font-family: inherit;
    outline: none;
  }
</style>
