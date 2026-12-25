<script>
  let { size = 'sm', showText = true } = $props();

  let boxClass = $derived(size === 'lg' ? 'w-9 h-9 rounded-xl' : size === 'md' ? 'w-8 h-8 rounded-lg' : 'w-7 h-7 rounded-lg');
  let iconSize = $derived(size === 'lg' ? 19 : size === 'md' ? 17 : 15);
  let textClass = $derived(size === 'lg' ? 'text-lg' : size === 'md' ? 'text-base' : 'text-sm');
</script>

<span class="inline-flex items-center gap-2 select-none" style="color: var(--text);">
  <span
    class="{boxClass} flex items-center justify-center border shrink-0"
    style="background: var(--surface-alt); border-color: var(--border-strong); color: var(--text);"
  >
    <svg width={iconSize} height={iconSize} viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path d="M5 17V7l7 10V7" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" />
      <circle cx="18.5" cy="7.5" r="2.2" fill="currentColor" />
      <path d="M18.5 10v7" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" />
    </svg>
  </span>
  {#if showText}
    <span class="font-semibold {textClass} tracking-tight">NoctFlow</span>
  {/if}
</span>
