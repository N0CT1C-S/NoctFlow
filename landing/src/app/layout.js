import "./globals.css";
import { ThemeProvider } from "@/components/ThemeProvider";
import { LanguageProvider } from "@/components/LanguageProvider";
import { SplashLoader } from "@/components/SplashLoader";

export const metadata = {
  title: "NoctFlow — Automasi Workflow Visual Self-Hosted",
  description:
    "Platform automasi workflow visual node-based yang cepat, ringan, self-hosted, dan aman dengan penyimpanan SQLite lokal serta BYOK AI.",
};

const themeScript = `(function(){try{var t=localStorage.getItem('noct-theme');if(t!=='light'&&t!=='dark'){t=window.matchMedia('(prefers-color-scheme: light)').matches?'light':'dark';}document.documentElement.setAttribute('data-theme',t);var l=localStorage.getItem('noct-lang');if(l==='id'||l==='en'||l==='zh'||l==='ja'){document.documentElement.lang=l;}}catch(e){document.documentElement.setAttribute('data-theme','dark');}})();`;

export default function RootLayout({ children }) {
  return (
    <html
      lang="id"
      data-theme="dark"
      suppressHydrationWarning
      style={{
        "--font-space-grotesk": "'Space Grotesk'",
        "--font-inter": "'Inter'",
        "--font-jetbrains-mono": "'JetBrains Mono'",
      }}
    >
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        <link
          href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600&family=JetBrains+Mono:wght@400;500;600&family=Space+Grotesk:wght@500;600;700&display=swap"
          rel="stylesheet"
        />
        <script dangerouslySetInnerHTML={{ __html: themeScript }} />
      </head>
      <body>
        <ThemeProvider>
          <LanguageProvider>
            <SplashLoader />
            {children}
          </LanguageProvider>
        </ThemeProvider>
      </body>
    </html>
  );
}
