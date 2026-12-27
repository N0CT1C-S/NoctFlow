<script>
  let { size = "sm", showText = true, animated = false } = $props();

  const SIZE_MAP = {
    sm: 18,
    md: 22,
    lg: 32,
  };

  let px = $derived(typeof size === "number" ? size : SIZE_MAP[size] || 22);
</script>

<span
  class="inline-flex select-none items-center font-bold leading-none tracking-[-0.04em] {animated ? 'noct-logo-box-anim' : ''}"
  style="font-size: {px}px; color: var(--text, currentColor);"
  aria-label="NoctFlow"
>
  {#if showText}
    <span>Noc</span>
    <span class="relative inline-block">
      t
      <span
        aria-hidden="true"
        style="position: absolute; left: -1px; right: -1px; top: 31%; height: 0.13em; border-radius: 1px; background-color: #D95F2B;"
      ></span>
    </span>
    <span>Flow</span>
  {:else}
    <span class="relative inline-block font-extrabold">
      N
      <span
        aria-hidden="true"
        style="position: absolute; right: -2px; bottom: 0.14em; width: 0.22em; height: 0.22em; border-radius: 1px; background-color: #D95F2B;"
      ></span>
    </span>
  {/if}
</span>
