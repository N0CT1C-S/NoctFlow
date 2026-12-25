"use client";

import { useEffect, useRef, useState } from "react";
import { Activity, Cpu, HardDrive, Timer, Zap } from "lucide-react";

const LOAD_LABELS = ["Idle", "25 rps", "75 rps", "150 rps", "300 rps"];

const METRICS = [
  {
    id: "latency",
    label: "Latency",
    icon: Timer,
    unit: "ms",
    direction: "Lebih rendah lebih baik",
    summary: "P95 response time pada alur webhook ke filter kondisi dan SQLite write.",
    badge: "9.4x lebih rendah",
    rustLabel: "2.1 ms",
    nodeLabel: "19.8 ms",
    rustBar: 11,
    nodeBar: 86,
    maxY: 60,
    rustSeries: [0.8, 1.2, 1.6, 2.1, 3.4],
    nodeSeries: [6.5, 11.4, 15.8, 19.8, 49.0],
  },
  {
    id: "memory",
    label: "Memori/RAM",
    icon: HardDrive,
    unit: "MB",
    direction: "Lebih rendah lebih baik",
    summary: "Pemakaian resident memory (RSS) dari idle sampai 300 permintaan per detik.",
    badge: "11.6x lebih hemat",
    rustLabel: "~12 MB",
    nodeLabel: "~140–280 MB",
    rustBar: 9,
    nodeBar: 88,
    maxY: 320,
    rustSeries: [12, 14, 16, 19, 24],
    nodeSeries: [140, 168, 198, 236, 280],
  },
  {
    id: "throughput",
    label: "Throughput",
    icon: Activity,
    unit: "req/s",
    direction: "Lebih tinggi lebih baik",
    summary: "Kapasitas eksekusi paralel pada single instance 1 vCPU dengan runtime Tokio.",
    badge: "3.8x lebih tinggi",
    rustLabel: "14.2k req/s",
    nodeLabel: "3.7k req/s",
    rustBar: 92,
    nodeBar: 26,
    maxY: 16,
    rustSeries: [2.4, 5.8, 9.4, 12.6, 14.2],
    nodeSeries: [1.1, 2.1, 2.9, 3.4, 3.7],
    seriesUnit: "k",
  },
  {
    id: "coldstart",
    label: "Cold Start",
    icon: Zap,
    unit: "ms",
    direction: "Lebih rendah lebih baik",
    summary: "Waktu inisialisasi binary sampai HTTP server siap menerima webhook pertama.",
    badge: "26x lebih cepat",
    rustLabel: "< 50 ms",
    nodeLabel: "~900–1800 ms",
    rustBar: 6,
    nodeBar: 84,
    maxY: 1900,
    rustSeries: [32, 36, 40, 44, 48],
    nodeSeries: [900, 1080, 1290, 1540, 1800],
  },
];

const RUST_ADVANTAGES = [
  {
    id: "memory",
    title: "Efisiensi Memori",
    percent: 32,
    color: "var(--seg-1)",
    stat: "~12 MB idle",
    detail: "Tanpa overhead VM atau runtime JavaScript besar. Cocok untuk VPS kecil dan self-hosted jangka panjang.",
  },
  {
    id: "speed",
    title: "Kecepatan Eksekusi",
    percent: 28,
    color: "var(--seg-2)",
    stat: "Tokio async",
    detail: "Kompilasi native ke machine code dengan scheduler non-blocking untuk routing HTTP dan eksekusi node paralel.",
  },
  {
    id: "gc",
    title: "Stabilitas Tanpa GC",
    percent: 22,
    color: "var(--seg-3)",
    stat: "0 GC pause",
    detail: "Ownership model Rust menjaga latency tetap konsisten tanpa lonjakan pause akibat garbage collector.",
  },
  {
    id: "binary",
    title: "Ukuran Binary Ringan",
    percent: 18,
    color: "var(--seg-4)",
    stat: "Single binary",
    detail: "Distribusi dan restart lebih cepat tanpa ratusan folder node_modules maupun dependensi runtime eksternal.",
  },
];

function buildChartGeometry(values, maxY, width, height, pad) {
  const innerW = width - pad.left - pad.right;
  const innerH = height - pad.top - pad.bottom;
  const points = values.map((val, idx) => {
    const x = pad.left + (innerW / (values.length - 1)) * idx;
    const clamped = Math.max(0, Math.min(val, maxY));
    const y = pad.top + innerH - (clamped / maxY) * innerH;
    return { x, y, val };
  });

  const linePath = points
    .map((pt, i) => `${i === 0 ? "M" : "L"} ${pt.x.toFixed(1)} ${pt.y.toFixed(1)}`)
    .join(" ");

  const baselineY = pad.top + innerH;
  const areaPath = `${linePath} L ${points[points.length - 1].x.toFixed(1)} ${baselineY.toFixed(1)} L ${points[0].x.toFixed(1)} ${baselineY.toFixed(1)} Z`;

  return { points, linePath, areaPath, baselineY };
}

export function BenchmarkDashboard() {
  const sectionRef = useRef(null);
  const [inView, setInView] = useState(false);
  const [metricId, setMetricId] = useState("latency");
  const [activeSegId, setActiveSegId] = useState("memory");
  const [chartSeed, setChartSeed] = useState(0);

  const metric = METRICS.find((m) => m.id === metricId) || METRICS[0];
  const activeSeg =
    RUST_ADVANTAGES.find((s) => s.id === activeSegId) || RUST_ADVANTAGES[0];

  useEffect(() => {
    const el = sectionRef.current;
    if (!el) return;

    if (
      typeof window !== "undefined" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches
    ) {
      setInView(true);
      return;
    }

    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            setInView(true);
            observer.unobserve(entry.target);
          }
        });
      },
      { threshold: 0.18 }
    );

    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  function handleSelectMetric(id) {
    if (id === metricId) return;
    setMetricId(id);
    setChartSeed((prev) => prev + 1);
  }

  const svgW = 480;
  const svgH = 196;
  const pad = { top: 18, right: 18, bottom: 28, left: 42 };
  const rustGeo = buildChartGeometry(metric.rustSeries, metric.maxY, svgW, svgH, pad);
  const nodeGeo = buildChartGeometry(metric.nodeSeries, metric.maxY, svgW, svgH, pad);
  const yTicks = [0, 0.5, 1].map((ratio) => ({
    y: pad.top + (svgH - pad.top - pad.bottom) * (1 - ratio),
    label: metric.seriesUnit
      ? `${Math.round(metric.maxY * ratio)}${metric.seriesUnit}`
      : `${Math.round(metric.maxY * ratio)}`,
  }));

  const radius = 70;
  const circumference = 2 * Math.PI * radius;
  let runningOffset = 0;
  const donutSegments = RUST_ADVANTAGES.map((seg) => {
    const len = (seg.percent / 100) * circumference;
    const gap = 3;
    const visibleLen = Math.max(0, len - gap);
    const dashOffset = -runningOffset;
    runningOffset += len;
    return {
      ...seg,
      visibleLen,
      dashOffset,
    };
  });

  return (
    <div ref={sectionRef} className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
      <div
        className="lg:col-span-7 rounded-2xl border p-5 sm:p-7 flex flex-col gap-5"
        style={{
          background: "var(--surface)",
          borderColor: "var(--border)",
        }}
      >
        <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
          <div className="flex flex-col gap-1.5">
            <span
              className="text-[11px] font-mono uppercase tracking-widest"
              style={{ color: "var(--accent)" }}
            >
              Analisis Performa
            </span>
            <h2 className="text-xl sm:text-2xl font-semibold">
              NoctFlow (Rust Axum) vs Node.js
            </h2>
            <p className="text-xs sm:text-sm" style={{ color: "var(--text-muted)" }}>
              {metric.summary}
            </p>
          </div>
          <span
            className="self-start inline-flex items-center px-2.5 py-1 rounded-full border text-[11px] font-mono shrink-0"
            style={{
              background: "var(--accent-soft)",
              borderColor: "var(--accent)",
              color: "var(--accent)",
            }}
          >
            {metric.badge}
          </span>
        </div>

        <div
          className="inline-flex flex-wrap gap-1.5 p-1 rounded-xl border self-start"
          style={{
            background: "var(--surface-alt)",
            borderColor: "var(--border)",
          }}
          role="tablist"
          aria-label="Pilih metrik benchmark"
        >
          {METRICS.map((item) => {
            const Icon = item.icon;
            const active = item.id === metricId;
            return (
              <button
                key={item.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => handleSelectMetric(item.id)}
                className="noct-tab inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-xs font-medium cursor-pointer"
                style={{
                  background: active ? "var(--surface)" : "transparent",
                  borderColor: active ? "var(--border-strong)" : "transparent",
                  color: active ? "var(--text)" : "var(--text-dim)",
                }}
              >
                <Icon
                  size={13}
                  style={{ color: active ? "var(--accent)" : "currentColor" }}
                />
                <span>{item.label}</span>
              </button>
            );
          })}
        </div>

        <div
          key={`bar-${metricId}`}
          className="noct-panel-swap rounded-xl border p-4 flex flex-col gap-3"
          style={{
            background: "var(--surface-alt)",
            borderColor: "var(--border)",
          }}
        >
          <div className="flex items-center justify-between text-[11px] font-mono">
            <span style={{ color: "var(--text-dim)" }}>{metric.direction}</span>
            <span style={{ color: "var(--text-muted)" }}>satuan: {metric.unit}</span>
          </div>

          <div className="flex flex-col gap-2.5 font-mono text-[11px]">
            <div className="flex items-center gap-3">
              <span className="w-20 shrink-0" style={{ color: "var(--text)" }}>
                NoctFlow
              </span>
              <div className="flex-1 h-2.5 rounded-full overflow-hidden" style={{ background: "var(--surface)" }}>
                <svg className="w-full h-full block" viewBox="0 0 100 10" preserveAspectRatio="none">
                  <rect
                    x="0"
                    y="0"
                    rx="5"
                    ry="5"
                    height="10"
                    width={inView ? metric.rustBar : 0}
                    fill="var(--accent)"
                    className="noct-bar-rect"
                  />
                </svg>
              </div>
              <span className="w-28 text-right shrink-0 font-semibold" style={{ color: "var(--text)" }}>
                {metric.rustLabel}
              </span>
            </div>

            <div className="flex items-center gap-3">
              <span className="w-20 shrink-0" style={{ color: "var(--text-dim)" }}>
                Node.js
              </span>
              <div className="flex-1 h-2.5 rounded-full overflow-hidden" style={{ background: "var(--surface)" }}>
                <svg className="w-full h-full block" viewBox="0 0 100 10" preserveAspectRatio="none">
                  <rect
                    x="0"
                    y="0"
                    rx="5"
                    ry="5"
                    height="10"
                    width={inView ? metric.nodeBar : 0}
                    fill="var(--chart-node)"
                    className="noct-bar-rect"
                    style={{ opacity: 0.72 }}
                  />
                </svg>
              </div>
              <span className="w-28 text-right shrink-0" style={{ color: "var(--text-dim)" }}>
                {metric.nodeLabel}
              </span>
            </div>
          </div>
        </div>

        <div
          className="rounded-xl border p-4 flex flex-col gap-2"
          style={{
            background: "var(--surface-alt)",
            borderColor: "var(--border)",
          }}
        >
          <div className="flex items-center justify-between gap-2 flex-wrap text-[11px] font-mono">
            <span style={{ color: "var(--text-muted)" }}>
              Kurva beban ({metric.label})
            </span>
            <div className="flex items-center gap-4">
              <span className="inline-flex items-center gap-1.5" style={{ color: "var(--text)" }}>
                <span className="w-2.5 h-0.5 rounded-full" style={{ background: "var(--accent)" }} />
                Rust Axum
              </span>
              <span className="inline-flex items-center gap-1.5" style={{ color: "var(--text-dim)" }}>
                <span className="w-2.5 h-0.5 rounded-full" style={{ background: "var(--chart-node)" }} />
                Node.js
              </span>
            </div>
          </div>

          <div className="w-full overflow-hidden">
            <svg
              key={`area-${metricId}-${chartSeed}`}
              viewBox={`0 0 ${svgW} ${svgH}`}
              className="w-full h-auto block"
              role="img"
              aria-label={`Grafik area perbandingan ${metric.label} NoctFlow vs Node.js`}
            >
              <defs>
                <linearGradient id={`noctRustGrad-${chartSeed}`} x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="var(--accent)" stopOpacity="0.28" />
                  <stop offset="100%" stopColor="var(--accent)" stopOpacity="0.02" />
                </linearGradient>
                <linearGradient id={`noctNodeGrad-${chartSeed}`} x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="var(--chart-node)" stopOpacity="0.18" />
                  <stop offset="100%" stopColor="var(--chart-node)" stopOpacity="0.01" />
                </linearGradient>
              </defs>

              {yTicks.map((tick) => (
                <g key={tick.y}>
                  <line
                    x1={pad.left}
                    y1={tick.y}
                    x2={svgW - pad.right}
                    y2={tick.y}
                    stroke="var(--chart-grid)"
                    strokeWidth="1"
                    strokeDasharray="3 3"
                  />
                  <text
                    x={pad.left - 8}
                    y={tick.y + 3.5}
                    textAnchor="end"
                    fill="var(--text-dim)"
                    fontSize="10"
                    fontFamily="var(--font-jetbrains-mono), monospace"
                  >
                    {tick.label}
                  </text>
                </g>
              ))}

              <path
                d={nodeGeo.areaPath}
                fill={`url(#noctNodeGrad-${chartSeed})`}
                className="noct-area-fill"
                style={{ opacity: inView ? 1 : 0 }}
              />
              <path
                d={nodeGeo.linePath}
                fill="none"
                stroke="var(--chart-node)"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
                pathLength="100"
                strokeDasharray="100"
                strokeDashoffset={inView ? 0 : 100}
                className="noct-area-line"
                style={{ opacity: inView ? 0.85 : 0 }}
              />

              <path
                d={rustGeo.areaPath}
                fill={`url(#noctRustGrad-${chartSeed})`}
                className="noct-area-fill"
                style={{ opacity: inView ? 1 : 0 }}
              />
              <path
                d={rustGeo.linePath}
                fill="none"
                stroke="var(--accent)"
                strokeWidth="2.4"
                strokeLinecap="round"
                strokeLinejoin="round"
                pathLength="100"
                strokeDasharray="100"
                strokeDashoffset={inView ? 0 : 100}
                className="noct-area-line"
              />

              {nodeGeo.points.map((pt, idx) => (
                <circle
                  key={`n-${idx}`}
                  cx={pt.x}
                  cy={pt.y}
                  r="3"
                  fill="var(--surface)"
                  stroke="var(--chart-node)"
                  strokeWidth="1.5"
                  style={{ opacity: inView ? 0.9 : 0, transition: "opacity 360ms ease 260ms" }}
                />
              ))}

              {rustGeo.points.map((pt, idx) => (
                <circle
                  key={`r-${idx}`}
                  cx={pt.x}
                  cy={pt.y}
                  r="3.5"
                  fill="var(--surface)"
                  stroke="var(--accent)"
                  strokeWidth="2"
                  style={{ opacity: inView ? 1 : 0, transition: "opacity 360ms ease 220ms" }}
                />
              ))}

              {LOAD_LABELS.map((lbl, idx) => {
                const pt = rustGeo.points[idx];
                return (
                  <text
                    key={lbl}
                    x={pt.x}
                    y={svgH - 8}
                    textAnchor={idx === 0 ? "start" : idx === LOAD_LABELS.length - 1 ? "end" : "middle"}
                    fill="var(--text-dim)"
                    fontSize="10"
                    fontFamily="var(--font-jetbrains-mono), monospace"
                  >
                    {lbl}
                  </text>
                );
              })}
            </svg>
          </div>
        </div>
      </div>

      <div
        className="lg:col-span-5 rounded-2xl border p-5 sm:p-7 flex flex-col justify-between gap-5"
        style={{
          background: "var(--surface)",
          borderColor: "var(--border)",
        }}
      >
        <div className="flex flex-col gap-1.5">
          <span
            className="text-[11px] font-mono uppercase tracking-widest"
            style={{ color: "var(--accent)" }}
          >
            Komposisi Engine
          </span>
          <h3 className="text-lg sm:text-xl font-semibold">
            Keunggulan Arsitektur Rust
          </h3>
          <p className="text-xs sm:text-sm" style={{ color: "var(--text-muted)" }}>
            Arahkan kursor atau klik segmen untuk melihat kontribusi tiap pilar performa NoctFlow.
          </p>
        </div>

        <div className="flex flex-col items-center gap-5">
          <div className="relative w-[192px] h-[192px] flex items-center justify-center">
            <svg
              viewBox="0 0 192 192"
              className="w-full h-full -rotate-90"
              role="img"
              aria-label="Donut chart keunggulan engine Rust NoctFlow"
            >
              <circle
                cx="96"
                cy="96"
                r={radius}
                fill="none"
                stroke="var(--surface-alt)"
                strokeWidth="18"
              />
              {donutSegments.map((seg) => {
                const isSelected = seg.id === activeSegId;
                return (
                  <circle
                    key={seg.id}
                    cx="96"
                    cy="96"
                    r={radius}
                    fill="none"
                    stroke={seg.color}
                    strokeWidth={isSelected ? 22 : 16}
                    strokeLinecap="butt"
                    strokeDasharray={`${seg.visibleLen} ${circumference}`}
                    strokeDashoffset={inView ? seg.dashOffset : circumference}
                    className="noct-donut-seg cursor-pointer"
                    style={{
                      opacity: activeSegId && !isSelected ? 0.58 : 1,
                    }}
                    onMouseEnter={() => setActiveSegId(seg.id)}
                    onClick={() => setActiveSegId(seg.id)}
                  />
                );
              })}
            </svg>

            <div className="absolute inset-0 flex flex-col items-center justify-center text-center px-6 pointer-events-none">
              <span
                className="text-2xl font-bold font-mono leading-none"
                style={{ color: "var(--text)" }}
              >
                {activeSeg.percent}%
              </span>
              <span
                className="text-[11px] font-medium mt-1.5 leading-tight"
                style={{ color: "var(--text-muted)" }}
              >
                {activeSeg.title}
              </span>
              <span
                className="text-[10px] font-mono mt-1"
                style={{ color: "var(--accent)" }}
              >
                {activeSeg.stat}
              </span>
            </div>
          </div>

          <div
            key={activeSeg.id}
            className="noct-panel-swap w-full rounded-xl border p-3.5 flex items-start gap-2.5"
            style={{
              background: "var(--surface-alt)",
              borderColor: "var(--border)",
            }}
          >
            <span
              className="w-7 h-7 rounded-lg border flex items-center justify-center shrink-0 mt-0.5"
              style={{
                background: "var(--surface)",
                borderColor: "var(--border)",
                color: "var(--accent)",
              }}
            >
              <Cpu size={14} />
            </span>
            <div className="flex flex-col gap-0.5 min-w-0">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold">{activeSeg.title}</span>
                <span className="text-[11px] font-mono" style={{ color: "var(--accent)" }}>
                  {activeSeg.percent}%
                </span>
              </div>
              <p className="text-xs leading-relaxed" style={{ color: "var(--text-muted)" }}>
                {activeSeg.detail}
              </p>
            </div>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-2">
          {RUST_ADVANTAGES.map((seg) => {
            const isSelected = seg.id === activeSegId;
            return (
              <button
                key={seg.id}
                type="button"
                onMouseEnter={() => setActiveSegId(seg.id)}
                onClick={() => setActiveSegId(seg.id)}
                className="noct-tab rounded-lg border px-2.5 py-2 flex items-center justify-between gap-2 text-left cursor-pointer"
                style={{
                  background: isSelected ? "var(--surface-hover)" : "var(--surface-alt)",
                  borderColor: isSelected ? "var(--accent)" : "var(--border)",
                }}
              >
                <span className="flex items-center gap-2 min-w-0">
                  <span
                    className="w-2.5 h-2.5 rounded-sm shrink-0"
                    style={{ background: seg.color }}
                  />
                  <span
                    className="text-[11px] truncate"
                    style={{ color: isSelected ? "var(--text)" : "var(--text-muted)" }}
                  >
                    {seg.title}
                  </span>
                </span>
                <span
                  className="text-[11px] font-mono shrink-0"
                  style={{ color: isSelected ? "var(--text)" : "var(--text-dim)" }}
                >
                  {seg.percent}%
                </span>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}
