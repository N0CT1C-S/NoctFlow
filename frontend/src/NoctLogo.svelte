<script>
  let { size = 'sm', showText = true, animated = false } = $props();

  let boxClass = $derived(size === 'lg' ? 'w-10 h-10 rounded-xl' : size === 'md' ? 'w-8 h-8 rounded-lg' : 'w-7 h-7 rounded-lg');
  let iconSize = $derived(size === 'lg' ? 21 : size === 'md' ? 17 : 15);
  let textClass = $derived(size === 'lg' ? 'text-lg' : size === 'md' ? 'text-base' : 'text-sm');
</script>

<span class="inline-flex items-center gap-2.5 select-none" style="color: var(--text);">
  <span
    class="{boxClass} flex items-center justify-center border shrink-0 {animated ? 'noct-logo-box-anim' : ''}"
    style="background: var(--surface-alt); border-color: var(--border-strong); color: var(--text);"
  >
    <svg width={iconSize} height={iconSize} viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path
        d="M5 17V7l7 10V7"
        stroke="currentColor"
        stroke-width="2.4"
        stroke-linecap="round"
        stroke-linejoin="round"
        class={animated ? 'noct-stroke-draw' : ''}
      />
      <circle
        cx="18.5"
        cy="7.5"
        r="2.2"
        fill={animated ? 'var(--accent)' : 'currentColor'}
        class={animated ? 'noct-node-pulse' : ''}
      />
      <path
        d="M18.5 10v7"
        stroke="currentColor"
        stroke-width="2.2"
        stroke-linecap="round"
        class={animated ? 'noct-stem-draw' : ''}
      />
    </svg>
  </span>
  {#if showText}
    <span class="font-semibold {textClass} tracking-tight">NoctFlow</span>
  {/if}
</span>
