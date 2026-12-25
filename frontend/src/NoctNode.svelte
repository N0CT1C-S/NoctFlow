<script>
  import { Handle, Position } from '@xyflow/svelte';
  import { Zap, Terminal, Globe, GitBranch } from 'lucide-svelte';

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
</script>

<div class="min-w-[160px] px-3 py-2.5 rounded-lg bg-[#141414] border {selected ? 'border-white' : 'border-neutral-800'} text-neutral-100 flex items-center gap-2.5 shadow-sm">
  <Handle type="target" position={Position.Top} />

  <div class="w-7 h-7 rounded-md bg-neutral-900 border border-neutral-800 flex items-center justify-center shrink-0">
    {#if data.nodeType === 'trigger'}
      <Zap size={14} class="text-neutral-200" />
    {:else if data.nodeType === 'shell'}
      <Terminal size={14} class="text-neutral-200" />
    {:else if data.nodeType === 'condition'}
      <GitBranch size={14} class="text-neutral-200" />
    {:else if service === 'whatsapp'}
      <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" class="text-neutral-100">
        <path d="M21 11.5a8.38 8.38 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.38 8.38 0 0 1-3.8-.9L3 21l1.9-5.7a8.38 8.38 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.38 8.38 0 0 1 3.8-.9h.5a8.48 8.48 0 0 1 8 8v.5z"/>
      </svg>
    {:else if service === 'github'}
      <svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor" class="text-neutral-100">
        <path d="M12 2C6.477 2 2 6.484 2 12.017c0 4.425 2.865 8.18 6.839 9.504.5.092.682-.217.682-.483 0-.237-.008-.868-.013-1.703-2.782.605-3.369-1.343-3.369-1.343-.454-1.158-1.11-1.466-1.11-1.466-.908-.62.069-.608.069-.608 1.003.07 1.53 1.032 1.53 1.032.892 1.53 2.341 1.088 2.91.832.092-.647.35-1.088.636-1.338-2.22-.253-4.555-1.113-4.555-4.951 0-1.093.39-1.988 1.029-2.688-.103-.253-.446-1.272.098-2.65 0 0 .84-.27 2.75 1.026A9.564 9.564 0 0 1 12 6.844a9.59 9.59 0 0 1 2.504.337c1.909-1.296 2.747-1.027 2.747-1.027.546 1.379.202 2.398.1 2.651.64.7 1.028 1.595 1.028 2.688 0 3.848-2.339 4.695-4.566 4.943.359.309.678.92.678 1.855 0 1.338-.012 2.419-.012 2.747 0 .268.18.58.688.482A10.019 10.019 0 0 0 22 12.017C22 6.484 17.522 2 12 2z"/>
      </svg>
    {:else if service === 'telegram'}
      <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" class="text-neutral-100">
        <path d="M22 2L11 13"/><path d="M22 2l-7 20-4-9-9-4 20-7z"/>
      </svg>
    {:else if service === 'discord'}
      <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" class="text-neutral-100">
        <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/>
      </svg>
    {:else}
      <Globe size={14} class="text-neutral-200" />
    {/if}
  </div>

  <div class="flex flex-col min-w-0">
    <span class="text-xs font-medium truncate">{data.label}</span>
    <span class="text-[10px] text-neutral-500 uppercase tracking-wide">
      {service || data.nodeType}
    </span>
  </div>

  {#if data.nodeType === 'condition'}
    <Handle id="true" type="source" position={Position.Bottom} style="left: 30%;" />
    <Handle id="false" type="source" position={Position.Bottom} style="left: 70%;" />
  {:else}
    <Handle type="source" position={Position.Bottom} />
  {/if}
</div>
