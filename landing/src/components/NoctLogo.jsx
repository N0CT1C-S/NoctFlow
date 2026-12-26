"use client";

const SIZE_MAP = {
  sm: 18,
  md: 22,
  lg: 32,
};

export function NoctLogo({ className = "", showWordmark = true, size = "md" }) {
  const px = typeof size === "number" ? size : SIZE_MAP[size] || 22;

  return (
    <span
      className={`inline-flex select-none items-center font-bold leading-none tracking-[-0.04em] ${className}`}
      style={{
        fontSize: `${px}px`,
        color: "var(--text, currentColor)",
      }}
      aria-label="NoctFlow"
    >
      {showWordmark ? (
        <>
          <span>Noc</span>
          <span className="relative inline-block">
            t
            <span
              aria-hidden="true"
              style={{
                position: "absolute",
                left: "-1px",
                right: "-1px",
                top: "31%",
                height: "0.13em",
                borderRadius: "1px",
                backgroundColor: "#D95F2B",
              }}
            />
          </span>
          <span>Flow</span>
        </>
      ) : (
        <span className="relative inline-block font-extrabold">
          N
          <span
            aria-hidden="true"
            style={{
              position: "absolute",
              right: "-2px",
              bottom: "0.14em",
              width: "0.22em",
              height: "0.22em",
              borderRadius: "1px",
              backgroundColor: "#D95F2B",
            }}
          />
        </span>
      )}
    </span>
  );
}

export default NoctLogo;
