export function NoctFlowLogo({ className = "h-6" }: { className?: string }) {
  return (
    <span
      className={`inline-flex select-none items-center font-heading text-[22px] font-bold leading-none tracking-[-0.04em] text-[var(--fg)] ${className}`}
      aria-label="NoctFlow"
    >
      <span>Noc</span>
      <span className="relative inline-block">
        t
        <span
          aria-hidden="true"
          className="absolute left-[-1px] right-[-1px] top-[31%] h-[3px] rounded-[1px] bg-[#D95F2B]"
        />
      </span>
      <span>Flow</span>
    </span>
  );
}
