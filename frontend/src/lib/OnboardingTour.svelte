<script>
  let { active = $bindable(false) } = $props();

  const steps = [
    {
      selector: '[data-tour="toggle"]',
      title: "Status Workflow",
      desc: "Aktifkan toggle ini supaya workflow siap jalan otomatis lewat trigger atau jadwal.",
      pos: "bottom"
    },
    {
      selector: '[data-tour="name"]',
      title: "Nama Workflow",
      desc: "Klik untuk mengganti nama workflow agar mudah dicari saat sudah banyak.",
      pos: "bottom"
    },
    {
      selector: '[data-tour="nodes"]',
      title: "Daftar Node",
      desc: "Cari dan tarik node seperti Trigger, HTTP Request, Shell, atau Condition ke kanvas.",
      pos: "right"
    },
    {
      selector: '[data-tour="canvas"]',
      title: "Kanvas Editor",
      desc: "Hubungkan antar node di sini. Scroll untuk zoom dan drag area kosong untuk geser.",
      pos: "center"
    },
    {
      selector: '[data-tour="ai-build"]',
      title: "AI Build",
      desc: "Ceritakan alur yang kamu mau, biar AI langsung menyusun node dan koneksinya otomatis.",
      pos: "bottom"
    },
    {
      selector: '[data-tour="import"]',
      title: "Import Workflow",
      desc: "Masukkan file JSON workflow yang sudah ada tanpa perlu merangkai dari nol.",
      pos: "bottom"
    },
    {
      selector: '[data-tour="run"]',
      title: "Simpan & Jalankan",
      desc: "Klik Simpan untuk mengamankan perubahan dan Run untuk langsung mengetes alur.",
      pos: "bottom"
    },
    {
      selector: '[data-tour="config"]',
      title: "Konfigurasi & Log",
      desc: "Klik node mana saja untuk mengatur parameter, tes 1 node, dan lihat hasil eksekusi.",
      pos: "left"
    },
    {
      selector: '[data-tour="nav"]',
      title: "Menu Navigasi",
      desc: "Pindah ke Dashboard, Workflows, Templates, Executions, Credentials, atau Settings dari sini.",
      pos: "right"
    }
  ];

  let idx = $state(0);
  let rect = $state(null);
  let step = $derived(steps[idx]);

  $effect(() => {
    if (!active) return;
    const current = idx;
    let tries = 0;
    let timer;
    const run = () => {
      const el = document.querySelector(steps[current].selector);
      if (el) {
        const r = el.getBoundingClientRect();
        if (r.width > 0 && r.height > 0) {
          rect = {
            top: Math.max(0, r.top - 6),
            left: Math.max(0, r.left - 6),
            width: r.width + 12,
            height: r.height + 12
          };
          return;
        }
      }
      rect = null;
      if (tries < 15) {
        tries += 1;
        timer = setTimeout(run, 100);
      }
    };
    const onKey = (e) => {
      if (e.key === "Escape") finish();
      if (e.key === "ArrowRight") next();
      if (e.key === "ArrowLeft") prev();
    };
    timer = setTimeout(run, 50);
    window.addEventListener("resize", run);
    window.addEventListener("keydown", onKey);
    return () => {
      clearTimeout(timer);
      window.removeEventListener("resize", run);
      window.removeEventListener("keydown", onKey);
    };
  });

  function finish() {
    localStorage.setItem("noct-tour-done", "true");
    active = false;
    idx = 0;
  }

  function next() {
    if (idx < steps.length - 1) idx += 1;
    else finish();
  }

  function prev() {
    if (idx > 0) idx -= 1;
  }

  function cardStyle() {
    if (!rect || step.pos === "center") {
      return "top: 50%; left: 50%; transform: translate(-50%, -50%);";
    }
    if (step.pos === "bottom") {
      const left = Math.min(Math.max(16, rect.left), window.innerWidth - 316);
      const top = Math.min(rect.top + rect.height + 12, window.innerHeight - 190);
      return `top: ${top}px; left: ${left}px;`;
    }
    if (step.pos === "right") {
      const top = Math.min(Math.max(16, rect.top), window.innerHeight - 190);
      const left = Math.min(rect.left + rect.width + 12, window.innerWidth - 316);
      return `top: ${top}px; left: ${left}px;`;
    }
    const top = Math.min(Math.max(16, rect.top), window.innerHeight - 190);
    return `top: ${top}px; left: ${Math.max(16, rect.left - 312)}px;`;
  }
</script>

{#if active}
  <div class="fixed inset-0 z-[9999] pointer-events-none">
    {#if rect}
      <div
        class="fixed rounded-xl border border-[#D95F2B] transition-all duration-200 pointer-events-none"
        style="top: {rect.top}px; left: {rect.left}px; width: {rect.width}px; height: {rect.height}px; box-shadow: 0 0 0 9999px rgba(0, 0, 0, 0.65);"
      ></div>
    {:else}
      <div class="fixed inset-0 bg-black/65 pointer-events-auto"></div>
    {/if}

    <div
      class="fixed w-[300px] rounded-xl border p-4 pointer-events-auto shadow-2xl"
      style="{cardStyle()} background: var(--surface, #14161a); border-color: var(--border-strong, #2a2f3a); color: var(--text, #f4f4f5);"
    >
      <div class="flex items-center justify-between mb-1.5">
        <span class="text-[11px] font-semibold uppercase tracking-wider text-[#D95F2B]">
          Langkah {idx + 1} / {steps.length}
        </span>
        <button
          type="button"
          onclick={finish}
          class="text-[11px] cursor-pointer hover:underline"
          style="color: var(--text-dim, #8b949e);"
        >
          Lewati
        </button>
      </div>

      <h3 class="text-sm font-semibold mb-1">{step.title}</h3>
      <p class="text-xs leading-relaxed mb-4" style="color: var(--text-muted, #a1a1aa);">
        {step.desc}
      </p>

      <div class="flex items-center justify-between">
        <button
          type="button"
          onclick={prev}
          disabled={idx === 0}
          class="px-2.5 py-1.5 rounded-lg border text-xs cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
          style="border-color: var(--border, #262a33); color: var(--text-muted, #a1a1aa);"
        >
          Kembali
        </button>
        <button
          type="button"
          onclick={next}
          class="px-3 py-1.5 rounded-lg text-xs font-medium text-white cursor-pointer"
          style="background: #D95F2B;"
        >
          {idx === steps.length - 1 ? "Selesai" : "Lanjut"}
        </button>
      </div>
    </div>
  </div>
{/if}
