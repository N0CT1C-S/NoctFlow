export function NoctLogo({ size = "sm", showText = true, animated = false }) {
  const boxClass =
    size === "lg"
      ? "w-10 h-10 rounded-xl"
      : size === "md"
        ? "w-8 h-8 rounded-lg"
        : "w-7 h-7 rounded-lg";
  const iconSize = size === "lg" ? 21 : size === "md" ? 17 : 15;
  const textClass =
    size === "lg" ? "text-lg" : size === "md" ? "text-base" : "text-sm";

  return (
    <span
      className="inline-flex items-center gap-2.5 select-none"
      style={{ color: "var(--text)" }}
    >
      <span
        className={`${boxClass} flex items-center justify-center border shrink-0`}
        style={{
          background: "var(--surface-alt)",
          borderColor: "var(--border-strong)",
          color: "var(--text)",
        }}
      >
        <svg
          width={iconSize}
          height={iconSize}
          viewBox="0 0 24 24"
          fill="none"
          aria-hidden="true"
        >
          <path
            d="M5 17V7l7 10V7"
            stroke="currentColor"
            strokeWidth="2.4"
            strokeLinecap="round"
            strokeLinejoin="round"
            className={animated ? "noct-stroke-draw" : ""}
          />
          <circle
            cx="18.5"
            cy="7.5"
            r="2.2"
            fill={animated ? "var(--accent)" : "currentColor"}
            className={animated ? "noct-node-pulse" : ""}
          />
          <path
            d="M18.5 10v7"
            stroke="currentColor"
            strokeWidth="2.2"
            strokeLinecap="round"
            className={animated ? "noct-stem-draw" : ""}
          />
        </svg>
      </span>
      {showText && (
        <span className={`font-display font-semibold ${textClass} tracking-tight`}>
          NoctFlow
        </span>
      )}
    </span>
  );
}
