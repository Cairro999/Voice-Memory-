"use client";

import { useEffect, useState } from "react";

export function ThemeToggle() {
  const [isDark, setIsDark] = useState(() => {
    try {
      return document.documentElement.classList.contains("dark");
    } catch {
      return false;
    }
  });

  useEffect(() => {
    try {
      const stored = localStorage.getItem("vm-theme");
      const prefersDark = matchMedia("(prefers-color-scheme: dark)").matches;
      const theme = stored === "dark" || (stored !== "light" && prefersDark);
      document.documentElement.classList.toggle("dark", theme);
      document.documentElement.setAttribute("data-theme", theme ? "dark" : "light");
    } catch {
      // ignore
    }
  }, []);

  const toggle = () => {
    const next = !isDark;
    document.documentElement.classList.toggle("dark", next);
    document.documentElement.setAttribute("data-theme", next ? "dark" : "light");
    localStorage.setItem("vm-theme", next ? "dark" : "light");
    setIsDark(next);
  };

  return (
    <button
      type="button"
      aria-label={isDark ? "Pindah ke tema terang" : "Pindah ke tema gelap"}
      onClick={toggle}
      className={`rounded-[var(--radius)] border border-border bg-card px-3 py-1.5 text-sm hover:bg-muted transition-colors ${
        isDark ? "text-foreground" : "text-muted-foreground"
      }`}
    >
      {isDark ? (
        <svg
          width={18}
          height={18}
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
          className="mx-auto block"
        >
          <path d="M12 3a6 6 0 0 0 9 9 9 9 0 1 1-9-9Z" />
        </svg>
      ) : (
        <svg
          width={18}
          height={18}
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
          className="mx-auto block"
        >
          <circle cx="12" cy="12" r="4" />
          <path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M6.34 17.66l-1.41 1.41M19.07 4.93l-1.41 1.41" />
        </svg>
      )}
    </button>
  );
}