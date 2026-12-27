<script>
  import { DICT } from "./i18n.js";
  let { open = $bindable(false), onTour = () => {}, lang = "id" } = $props();
  const tx = (k) => DICT[lang]?.[k] ?? k;
  let host = $state("NoctFlow");
  let theme = $state("dark");
  let autoSave = $state(true);
  let cmd = $state("");
  let history = $state([]);
  let histIdx = $state(-1);
  let logs = $state([
    { type: "sys", text: tx("cliReady") }
  ]);

  function push(type, text) {
    logs = [...logs, { type, text }];
  }

  function runCmd(raw) {
    const line = raw.trim();
    if (!line) return;
    push("in", `${host}> ${line}`);
    history = [...history, line];
    histIdx = -1;
    cmd = "";

    const parts = line.split(/\s+/);
    const c = parts[0].toLowerCase();
    const sub = (parts[1] || "").toLowerCase();
    const val = parts.slice(2).join(" ");

    if (c === "clear") {
      logs = [];
      return;
    }

    if (c === "help" || c === "?") {
      push(
        "out",
        `  status                  ${tx("cliHelpStatus")}\n  config                  ${tx("cliHelpConfig")}\n  set host <nama>         ${tx("cliHelpHost")}\n  set theme <dark|light>  ${tx("cliHelpTheme")}\n  set autosave <on|off>   ${tx("cliHelpAutosave")}\n  nodes                   ${tx("cliHelpNodes")}\n  tour                    ${tx("cliHelpTour")}\n  clear                   ${tx("cliHelpClear")}\n  exit                    ${tx("cliHelpExit")}`
      );
      return;
    }

    if (c === "status") {
      push("out", `Host: ${host} | Tema: ${theme} | Auto-save: ${autoSave ? "on" : "off"}`);
      return;
    }

    if (c === "config") {
      push("out", `host     = ${host}\ntheme    = ${theme}\nautosave = ${autoSave ? "on" : "off"}`);
      return;
    }

    if (c === "nodes") {
      push("out", "trigger, webhook, http, notify, ai-agent, shell, condition, wait, set");
      return;
    }

    if (c === "set") {
      if (sub === "host" && val) {
        host = val;
        push("out", `Host diubah ke ${host}`);
        return;
      }
      if (sub === "theme" && (val === "dark" || val === "light")) {
        theme = val;
        push("out", `Tema diset ke ${theme}`);
        return;
      }
      if (sub === "autosave" && (val === "on" || val === "off")) {
        autoSave = val === "on";
        push("out", `Auto-save diset ke ${val}`);
        return;
      }
      push("err", "Penggunaan: set <host|theme|autosave> <nilai>");
      return;
    }

    if (c === "tour") {
      localStorage.removeItem("noct-tour-done");
      open = false;
      onTour();
      return;
    }

    if (c === "exit") {
      open = false;
      return;
    }

    push("err", `Perintah tidak dikenal: '${line}'. Ketik 'help'.`);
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
        <button class="cli-btn" onclick={() => runCmd("tour")}>{tx("cliTestTour")}</button>
        <button class="cli-btn" onclick={() => (logs = [])}>Clear</button>
        <button class="cli-btn" onclick={() => (open = false)}>{tx("cliClose")}</button>
      </div>
    </div>

    <div class="cli-logs">
      {#each logs as line}
        <pre class="cli-line {line.type}">{line.text}</pre>
      {/each}
    </div>

    <form class="cli-prompt" onsubmit={onSubmit}>
      <span class="cli-prefix">{host}&gt;</span>
      <input
        class="cli-cmd"
        placeholder={tx("cliPlaceholder")}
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
    height: 240px;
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
