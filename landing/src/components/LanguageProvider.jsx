"use client";

import { createContext, useContext, useEffect, useState } from "react";
import { TEXT } from "@/lib/i18n";

const LanguageContext = createContext({
  lang: "id",
  setLang: () => {},
  t: TEXT.id,
});

export function LanguageProvider({ children }) {
  const [lang, setLangState] = useState("id");

  useEffect(() => {
    try {
      const saved = localStorage.getItem("noct-lang");
      if (saved && TEXT[saved]) {
        setLangState(saved);
        document.documentElement.lang = saved;
      }
    } catch {}
  }, []);

  function setLang(next) {
    if (!TEXT[next]) return;
    setLangState(next);
    document.documentElement.lang = next;
    try {
      localStorage.setItem("noct-lang", next);
    } catch {}
  }

  return (
    <LanguageContext.Provider value={{ lang, setLang, t: TEXT[lang] }}>
      {children}
    </LanguageContext.Provider>
  );
}

export function useLang() {
  return useContext(LanguageContext);
}
