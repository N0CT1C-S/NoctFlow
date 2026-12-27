<script>
  import { Handle, Position } from '@xyflow/svelte';
  import { Zap, Terminal, GitBranch, Send, Clock, Braces, Webhook, Bell, Cpu, AlertCircle } from 'lucide-svelte';

  let { data, selected } = $props();

  let service = $derived.by(() => {
    if (data.nodeType !== 'http_request') return '';
    const u = (data.url || '').toLowerCase();
    if (u.includes('wa.me') || u.includes('whatsapp') || u.includes('graph.facebook')) return 'whatsapp';
    if (u.includes('github.com')) return 'github';
    if (u.includes('t.me') || u.includes('telegram')) return 'telegram';
    if (u.includes('discord')) return 'discord';
    return '';
  });

  let faviconUrl = $derived.by(() => {
    if (data.nodeType !== 'http_request' || service) return '';
    try {
      const host = new URL(data.url).hostname;
      return host ? `https://www.google.com/s2/favicons?domain=${host}&sz=64` : '';
    } catch {
      return '';
    }
  });

  let iconError = $state(false);
  $effect(() => {
    faviconUrl;
    iconError = false;
  });

  let subtitle = $derived.by(() => {
    if (data.nodeType === 'http_request') return service || data.method || 'http';
    if (data.nodeType === 'condition') return data.operator || 'contains';
    if (data.nodeType === 'wait') return `${data.seconds || 1}s`;
    if (data.nodeType === 'set') return 'json';
    if (data.nodeType === 'webhook') return data.path ? `/hooks/${String(data.path).replace(/^\/+/, '')}` : 'webhook';
    if (data.nodeType === 'notify') return data.provider || 'discord';
    if (data.nodeType === 'ai_agent') return data.model || 'ai_agent';
    return data.nodeType;
  });

  let hasError = $derived(Boolean(data.hasError));
</script>

<div
  class="noct-node-card relative min-w-[184px] px-3.5 py-2.5 rounded-xl border flex items-center gap-2.5"
  style="background: var(--surface); color: var(--text); border-color: {hasError ? '#dc2626' : selected ? 'var(--accent)' : 'var(--border)'}; box-shadow: {hasError ? '0 0 0 1px #dc2626, 0 4px 12px rgba(220,38,38,0.12)' : selected ? '0 0 0 1px var(--accent), 0 6px 16px rgba(0,0,0,0.12)' : '0 2px 10px rgba(0,0,0,0.06)'}; transform: {selected ? 'scale(1.015)' : 'scale(1)'};"
>
  <Handle type="target" position={Position.Top} />

  {#if hasError}
    <div
      class="absolute -top-2.5 -right-2.5 px-1.5 py-0.5 rounded-full border flex items-center gap-1 text-[9px] font-semibold uppercase tracking-wide"
      style="background: #991b1b; color: #fef2f2; border-color: #dc2626;"
      title={data.errorMessage || 'Eksekusi node gagal'}
    >
      <AlertCircle size={10} />
      <span>Error</span>
    </div>
  {/if}

  <div
    class="w-8 h-8 rounded-lg border flex items-center justify-center shrink-0"
    style="background: var(--surface-alt); border-color: var(--border);"
  >
    {#if data.nodeType === 'trigger'}
      <Zap size={15} class="text-[#f59e0b]" />
    {:else if data.nodeType === 'shell'}
      <Terminal size={15} class="text-[#22c55e]" />
    {:else if data.nodeType === 'condition'}
      <GitBranch size={15} class="text-[#a855f7]" />
    {:else if data.nodeType === 'wait'}
      <Clock size={15} class="text-[#f97316]" />
    {:else if data.nodeType === 'set'}
      <Braces size={15} class="text-[#14b8a6]" />
    {:else if data.nodeType === 'webhook'}
      <Webhook size={15} class="text-[#0ea5e9]" />
    {:else if data.nodeType === 'notify' && (data.provider === 'whatsapp' || service === 'whatsapp')}
      <svg width="16" height="16" viewBox="0 0 24 24" fill="#25D366">
        <path d="M12.04 2C6.58 2 2.13 6.45 2.13 11.91c0 1.75.46 3.45 1.32 4.95L2.05 22l5.25-1.38c1.45.79 3.08 1.21 4.74 1.21 5.46 0 9.91-4.45 9.91-9.91S17.5 2 12.04 2zm5.79 14.07c-.24.68-1.41 1.3-1.94 1.38-.5.08-1.13.11-1.82-.11-.42-.13-.96-.31-1.65-.61-2.9-1.25-4.79-4.18-4.94-4.38-.14-.2-1.18-1.57-1.18-2.99 0-1.42.74-2.12 1.01-2.41.27-.29.58-.36.77-.36h.55c.18 0 .42-.07.66.5.24.58.82 2 .89 2.15.07.14.12.31.02.5-.1.2-.14.31-.29.48-.14.17-.3.38-.43.51-.14.14-.29.3-.12.59.17.29.75 1.24 1.61 2.01 1.11.99 2.04 1.29 2.33 1.44.29.14.46.12.63-.07.17-.2.72-.84.91-1.13.19-.29.39-.24.65-.14.27.1 1.69.8 1.98.94.29.14.48.22.55.34.07.12.07.7-.17 1.38z"/>
      </svg>
    {:else if data.nodeType === 'notify' && (data.provider === 'telegram' || service === 'telegram')}
      <svg width="16" height="16" viewBox="0 0 24 24" fill="#26A5E4">
        <path d="M11.944 0A12 12 0 0 0 0 12a12 12 0 0 0 12 12 12 12 0 0 0 12-12A12 12 0 0 0 12 0a12 12 0 0 0-.056 0zm4.962 7.224c.1-.002.321.023.465.14a.506.506 0 0 1 .171.325c.016.093.036.306.02.472-.18 1.898-.962 6.502-1.36 8.627-.168.9-.499 1.201-.82 1.23-.696.065-1.225-.46-1.9-.902-1.056-.693-1.653-1.124-2.678-1.8-1.185-.78-.417-1.21.258-1.91.177-.184 3.247-2.977 3.307-3.23.007-.032.014-.15-.056-.212s-.174-.041-.249-.024c-.106.024-1.793 1.14-5.061 3.345-.48.33-.913.49-1.302.48-.428-.008-1.252-.241-1.865-.44-.752-.245-1.349-.374-1.297-.789.027-.216.325-.437.893-.663 3.498-1.524 5.83-2.529 6.998-3.014 3.332-1.386 4.025-1.627 4.476-1.635z"/>
      </svg>
    {:else if data.nodeType === 'notify' && (data.provider === 'discord' || service === 'discord')}
      <svg width="16" height="16" viewBox="0 0 24 24" fill="#5865F2">
        <path d="M20.317 4.37a19.791 19.791 0 0 0-4.885-1.515.074.074 0 0 0-.079.037c-.21.375-.444.864-.608 1.25a18.27 18.27 0 0 0-5.487 0 12.64 12.64 0 0 0-.617-1.25.077.077 0 0 0-.079-.037A19.736 19.736 0 0 0 3.677 4.37a.07.07 0 0 0-.032.027C.533 9.046-.32 13.58.099 18.057a.082.082 0 0 0 .031.057 19.9 19.9 0 0 0 5.993 3.03.078.078 0 0 0 .084-.028c.462-.63.874-1.295 1.226-1.994a.076.076 0 0 0-.041-.106 13.107 13.107 0 0 1-1.872-.892.077.077 0 0 1-.008-.128 10.2 10.2 0 0 0 .372-.292.074.074 0 0 1 .077-.01c3.928 1.793 8.18 1.793 12.061 0a.074.074 0 0 1 .078.01c.12.098.246.198.373.292a.077.077 0 0 1-.006.127 12.299 12.299 0 0 1-1.873.892.077.077 0 0 0-.041.107c.36.698.772 1.362 1.225 1.993a.076.076 0 0 0 .084.028 19.839 19.839 0 0 0 6.002-3.03.077.077 0 0 0 .032-.054c.5-5.177-.838-9.674-3.549-13.66a.061.061 0 0 0-.031-.028zM8.02 15.33c-1.183 0-2.157-1.085-2.157-2.419 0-1.333.956-2.419 2.157-2.419 1.21 0 2.176 1.096 2.157 2.42 0 1.333-.956 2.418-2.157 2.418zm7.975 0c-1.183 0-2.157-1.085-2.157-2.419 0-1.333.955-2.419 2.157-2.419 1.21 0 2.176 1.096 2.157 2.42 0 1.333-.946 2.418-2.157 2.418z"/>
      </svg>
    {:else if data.nodeType === 'notify'}
      <Bell size={15} class="text-[#6366f1]" />
    {:else if data.nodeType === 'ai_agent'}
      {@const m = (data.model || "").toLowerCase()}
      {#if m.includes("gpt") || m.includes("openai") || m.startsWith("o1") || m.startsWith("o3") || m.startsWith("o4")}
        <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor">
          <path d="M22.282 9.821a5.985 5.985 0 0 0-.516-4.91 6.046 6.046 0 0 0-6.51-2.9A6.065 6.065 0 0 0 4.981 4.18a5.985 5.985 0 0 0-3.998 2.9 6.046 6.046 0 0 0 .743 7.097 5.98 5.98 0 0 0 .51 4.911 6.051 6.051 0 0 0 6.515 2.9A5.985 5.985 0 0 0 13.26 24a6.056 6.056 0 0 0 5.772-4.206 5.99 5.99 0 0 0 3.997-2.9 6.056 6.056 0 0 0-.747-7.073zM13.26 22.43a4.476 4.476 0 0 1-2.876-1.04l.141-.081 4.779-2.758a.795.795 0 0 0 .392-.681v-6.737l2.02 1.168a.071.071 0 0 1 .038.052v5.583a4.504 4.504 0 0 1-4.494 4.493zM3.6 18.304a4.47 4.47 0 0 1-.535-3.014l.142.085 4.783 2.759a.771.771 0 0 0 .78 0l5.843-3.369v2.332a.08.08 0 0 1-.033.062L9.74 19.95a4.5 4.5 0 0 1-6.14-1.646zM2.34 7.896a4.485 4.485 0 0 1 2.366-1.973V11.6a.766.766 0 0 0 .388.676l5.815 3.355-2.02 1.168a.076.076 0 0 1-.071 0l-4.83-2.786A4.504 4.504 0 0 1 2.34 7.896zm16.597 3.855l-5.833-3.387L15.119 7.2a.076.076 0 0 1 .071 0l4.83 2.791a4.494 4.494 0 0 1-.676 8.105v-5.678a.79.79 0 0 0-.407-.667zm2.01-3.023l-.141-.085-4.774-2.782a.776.776 0 0 0-.785 0L9.409 9.23V6.897a.066.066 0 0 1 .028-.061l4.83-2.787a4.5 4.5 0 0 1 6.68 4.66zm-12.64 4.135l-2.02-1.164a.08.08 0 0 1-.038-.057V6.075a4.5 4.5 0 0 1 7.375-3.453l-.142.08L8.704 5.46a.795.795 0 0 0-.393.681zm1.097-2.365l2.602-1.5 2.607 1.5v2.999l-2.597 1.5-2.607-1.5z"/>
        </svg>
      {:else if m.includes("claude") || m.includes("anthropic")}
        <svg width="16" height="16" viewBox="0 0 24 24" fill="#d97757">
          <path d="M12 2l1.6 5.5L18.5 4l-3.1 4.9L21 9.5l-5.3 2.1L20 15.8l-5.6-.9.8 5.6-3.2-4.6L8.8 20.5l.8-5.6-5.6.9 4.3-4.2L3 9.5l5.6-.6L5.5 4l4.9 3.5L12 2z"/>
        </svg>
      {:else if m.includes("gemini") || m.includes("gemma")}
        <svg width="16" height="16" viewBox="0 0 24 24" fill="#4285f4">
          <path d="M12 2c0 5.523 4.477 10 10 10-5.523 0-10 4.477-10 10 0-5.523-4.477-10-10-10 5.523 0 10-4.477 10-10z"/>
        </svg>
      {:else if m.includes("deepseek")}
        <svg width="16" height="16" viewBox="0 0 24 24" fill="#4d6bfe">
          <path d="M21.5 8.5c-1.8 0-3.2 1-4.1 2.2-.9-1.9-2.8-3.2-5.1-3.2-2.6 0-4.8 1.6-5.7 3.9-.3-.1-.7-.2-1.1-.2-1.9 0-3.5 1.6-3.5 3.5s1.6 3.5 3.5 3.5h12.8c2.9 0 5.2-2.3 5.2-5.2 0-2.5-1-4.5-2-4.5z"/>
        </svg>
      {:else if m.includes("llama") || m.includes("meta")}
        <svg width="16" height="16" viewBox="0 0 24 24" fill="#0668e1">
          <path d="M6.915 4.03c-1.968 0-3.683 1.28-4.871 3.113C.704 9.208 0 11.883 0 14.449c0 .706.07 1.369.21 1.973a6.624 6.624 0 0 0 .265.86 5.297 5.297 0 0 0 .371.761c.696 1.159 1.818 1.927 3.593 1.927 1.497 0 2.633-.671 3.965-2.444.76-1.012 1.144-1.626 2.663-4.32l.756-1.339.186-.325c.061.1.121.196.183.3l2.152 3.595c.724 1.21 1.665 2.556 2.47 3.314 1.046.987 1.992 1.22 3.06 1.22 1.075 0 1.876-.355 2.455-.843a3.743 3.743 0 0 0 .81-.973c.542-.939.861-2.127.861-3.745 0-2.72-.681-5.357-2.084-7.45-1.282-1.912-2.957-2.93-4.716-2.93-1.047 0-2.088.467-3.053 1.308-.652.57-1.257 1.29-1.82 2.05-.69-.875-1.335-1.547-1.958-2.056-1.182-.966-2.315-1.303-3.454-1.303zm10.16 2.053c1.147 0 2.188.758 2.992 1.999 1.132 1.748 1.647 4.195 1.647 6.4 0 1.548-.368 2.9-1.839 2.9-.58 0-1.027-.23-1.664-1.004-.496-.601-1.343-1.878-2.832-4.358l-.617-1.028a44.908 44.908 0 0 0-1.255-1.98c.07-.109.141-.224.211-.327 1.12-1.667 2.118-2.602 3.358-2.602zm-10.201.553c1.265 0 2.058.791 2.675 1.446.307.327.737.871 1.234 1.579l-1.02 1.566c-.757 1.163-1.882 3.017-2.837 4.338-1.191 1.649-1.81 1.817-2.486 1.817-.524 0-1.038-.237-1.383-.794-.263-.426-.464-1.13-.464-2.046 0-2.221.63-4.535 1.66-6.088.454-.687.964-1.226 1.533-1.533a2.264 2.264 0 0 1 1.088-.285z"/>
        </svg>
      {:else if m.includes("mistral")}
        <svg width="16" height="16" viewBox="0 0 24 24" fill="#fa520f">
          <path d="M2 4h4v4H2V4zm16 0h4v4h-4V4zM2 8h8v4H2V8zm12 0h8v4h-8V8zM2 12h20v4H2v-4zm0 4h4v4H2v-4zm8 0h4v4h-4v-4zm8 0h4v4h-4v-4z"/>
        </svg>
      {:else if m.includes("qwen")}
        <svg width="16" height="16" viewBox="0 0 24 24" fill="#615ced">
          <path d="M12 2L3 7v10l9 5 9-5V7l-9-5zm0 2.5L18.5 8 12 11.5 5.5 8 12 4.5zm-7 5.2l6 3.3v6.5l-6-3.3V9.7zm14 0v6.5l-6 3.3v-6.5l6-3.3z"/>
        </svg>
      {:else if m.includes("grok") || m.includes("xai")}
        <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor">
          <path d="M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm0 2.2c4.3 0 7.8 3.5 7.8 7.8 0 1.7-.55 3.28-1.48 4.56L7.44 5.68A7.75 7.75 0 0 1 12 4.2zm0 15.6c-4.3 0-7.8-3.5-7.8-7.8 0-1.7.55-3.28 1.48-4.56l10.88 10.88A7.75 7.75 0 0 1 12 19.8z"/>
        </svg>
      {:else if m.includes("groq")}
        <svg width="16" height="16" viewBox="0 0 24 24" fill="#f55036">
          <path d="M12 2a10 10 0 1 0 10 10A10 10 0 0 0 12 2zm1 14.5h-2a4.5 4.5 0 1 1 4.5-4.5v4.5h-2.5z"/>
        </svg>
      {:else}
        <Cpu size={15} class="text-[#64748b]" />
      {/if}
    {:else if service === 'whatsapp'}
      <svg width="16" height="16" viewBox="0 0 24 24" fill="#25D366">
        <path d="M12.04 2C6.58 2 2.13 6.45 2.13 11.91c0 1.75.46 3.45 1.32 4.95L2.05 22l5.25-1.38c1.45.79 3.08 1.21 4.74 1.21 5.46 0 9.91-4.45 9.91-9.91S17.5 2 12.04 2zm5.79 14.07c-.24.68-1.41 1.3-1.94 1.38-.5.08-1.13.11-1.82-.11-.42-.13-.96-.31-1.65-.61-2.9-1.25-4.79-4.18-4.94-4.38-.14-.2-1.18-1.57-1.18-2.99 0-1.42.74-2.12 1.01-2.41.27-.29.58-.36.77-.36h.55c.18 0 .42-.07.66.5.24.58.82 2 .89 2.15.07.14.12.31.02.5-.1.2-.14.31-.29.48-.14.17-.3.38-.43.51-.14.14-.29.3-.12.59.17.29.75 1.24 1.61 2.01 1.11.99 2.04 1.29 2.33 1.44.29.14.46.12.63-.07.17-.2.72-.84.91-1.13.19-.29.39-.24.65-.14.27.1 1.69.8 1.98.94.29.14.48.22.55.34.07.12.07.7-.17 1.38z"/>
      </svg>
    {:else if service === 'telegram'}
      <svg width="16" height="16" viewBox="0 0 24 24" fill="#26A5E4">
        <path d="M11.944 0A12 12 0 0 0 0 12a12 12 0 0 0 12 12 12 12 0 0 0 12-12A12 12 0 0 0 12 0a12 12 0 0 0-.056 0zm4.962 7.224c.1-.002.321.023.465.14a.506.506 0 0 1 .171.325c.016.093.036.306.02.472-.18 1.898-.962 6.502-1.36 8.627-.168.9-.499 1.201-.82 1.23-.696.065-1.225-.46-1.9-.902-1.056-.693-1.653-1.124-2.678-1.8-1.185-.78-.417-1.21.258-1.91.177-.184 3.247-2.977 3.307-3.23.007-.032.014-.15-.056-.212s-.174-.041-.249-.024c-.106.024-1.793 1.14-5.061 3.345-.48.33-.913.49-1.302.48-.428-.008-1.252-.241-1.865-.44-.752-.245-1.349-.374-1.297-.789.027-.216.325-.437.893-.663 3.498-1.524 5.83-2.529 6.998-3.014 3.332-1.386 4.025-1.627 4.476-1.635z"/>
      </svg>
    {:else if service === 'discord'}
      <svg width="16" height="16" viewBox="0 0 24 24" fill="#5865F2">
        <path d="M20.317 4.37a19.791 19.791 0 0 0-4.885-1.515.074.074 0 0 0-.079.037c-.21.375-.444.864-.608 1.25a18.27 18.27 0 0 0-5.487 0 12.64 12.64 0 0 0-.617-1.25.077.077 0 0 0-.079-.037A19.736 19.736 0 0 0 3.677 4.37a.07.07 0 0 0-.032.027C.533 9.046-.32 13.58.099 18.057a.082.082 0 0 0 .031.057 19.9 19.9 0 0 0 5.993 3.03.078.078 0 0 0 .084-.028c.462-.63.874-1.295 1.226-1.994a.076.076 0 0 0-.041-.106 13.107 13.107 0 0 1-1.872-.892.077.077 0 0 1-.008-.128 10.2 10.2 0 0 0 .372-.292.074.074 0 0 1 .077-.01c3.928 1.793 8.18 1.793 12.061 0a.074.074 0 0 1 .078.01c.12.098.246.198.373.292a.077.077 0 0 1-.006.127 12.299 12.299 0 0 1-1.873.892.077.077 0 0 0-.041.107c.36.698.772 1.362 1.225 1.993a.076.076 0 0 0 .084.028 19.839 19.839 0 0 0 6.002-3.03.077.077 0 0 0 .032-.054c.5-5.177-.838-9.674-3.549-13.66a.061.061 0 0 0-.031-.028zM8.02 15.33c-1.183 0-2.157-1.085-2.157-2.419 0-1.333.956-2.419 2.157-2.419 1.21 0 2.176 1.096 2.157 2.42 0 1.333-.956 2.418-2.157 2.418zm7.975 0c-1.183 0-2.157-1.085-2.157-2.419 0-1.333.955-2.419 2.157-2.419 1.21 0 2.176 1.096 2.157 2.42 0 1.333-.946 2.418-2.157 2.418z"/>
      </svg>
    {:else if service === 'github'}
      <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor">
        <path d="M12 2C6.477 2 2 6.484 2 12.017c0 4.425 2.865 8.18 6.839 9.504.5.092.682-.217.682-.483 0-.237-.008-.868-.013-1.703-2.782.605-3.369-1.343-3.369-1.343-.454-1.158-1.11-1.466-1.11-1.466-.908-.62.069-.608.069-.608 1.003.07 1.53 1.032 1.53 1.032.892 1.53 2.341 1.088 2.91.832.092-.647.35-1.088.636-1.338-2.22-.253-4.555-1.113-4.555-4.951 0-1.093.39-1.988 1.029-2.688-.103-.253-.446-1.272.098-2.65 0 0 .84-.27 2.75 1.026A9.564 9.564 0 0 1 12 6.844a9.59 9.59 0 0 1 2.504.337c1.909-1.296 2.747-1.027 2.747-1.027.546 1.379.202 2.398.1 2.651.64.7 1.028 1.595 1.028 2.688 0 3.848-2.339 4.695-4.566 4.943.359.309.678.92.678 1.855 0 1.338-.012 2.419-.012 2.747 0 .268.18.58.688.482A10.019 10.019 0 0 0 22 12.017C22 6.484 17.522 2 12 2z"/>
      </svg>
    {:else}
      <Send size={14} class="text-[#38bdf8]" />
    {/if}
  </div>

  <div class="flex flex-col min-w-0">
    <span class="text-xs font-semibold truncate">{data.label}</span>
    <span class="text-[10px] uppercase tracking-wider" style="color: var(--text-muted);">
      {subtitle}
    </span>
  </div>

  {#if data.nodeType === 'condition'}
    <span class="absolute -bottom-5 text-[9px] font-semibold text-emerald-500" style="left: 26%;">T</span>
    <span class="absolute -bottom-5 text-[9px] font-semibold text-rose-500" style="left: 68%;">F</span>
    <Handle id="true" type="source" position={Position.Bottom} style="left: 30%;" />
    <Handle id="false" type="source" position={Position.Bottom} style="left: 70%;" />
  {:else if data.nodeType === 'trigger' || data.nodeType === 'webhook'}
    <Handle type="source" position={Position.Bottom} />
  {:else}
    <Handle type="source" position={Position.Bottom} />
    {#if data?.continue_on_fail}
      <span
        class="absolute -right-7 text-[8px] font-mono uppercase tracking-wider select-none"
        style="top: calc(50% - 6px); color: #dc2626;"
      >
        err
      </span>
      <Handle
        id="error"
        type="source"
        position={Position.Right}
        style="border-color: #dc2626 !important;"
      />
    {/if}
  {/if}
</div>
