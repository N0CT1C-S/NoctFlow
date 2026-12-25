"use client";

import { useEffect, useState } from "react";
import { NoctLogo } from "./NoctLogo";

export function SplashLoader() {
  const [hidden, setHidden] = useState(false);
  const [removed, setRemoved] = useState(false);

  useEffect(() => {
    const t1 = setTimeout(() => setHidden(true), 420);
    const t2 = setTimeout(() => setRemoved(true), 680);
    return () => {
      clearTimeout(t1);
      clearTimeout(t2);
    };
  }, []);

  if (removed) return null;

  return (
    <div
      className={`noct-splash fixed inset-0 z-[100] flex flex-col items-center justify-center gap-5 ${
        hidden ? "noct-splash-done" : ""
      }`}
      style={{ background: "var(--bg)" }}
      aria-hidden={hidden}
    >
      <NoctLogo size="lg" animated />
      <div className="noct-loader-track">
        <div className="noct-loader-bar" />
      </div>
    </div>
  );
}
