"use client";

import React, { useEffect, useState } from "react";

const STORAGE_KEY = "makmur_text_scale";

export function TextSizeSlider() {
  const [scale, setScale] = useState<number>(100);

  useEffect(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      if (saved) {
        const num = Number(saved);
        if (num >= 85 && num <= 150) {
          setScale(num);
          document.documentElement.style.fontSize = `${(16 * num) / 100}px`;
        }
      }
    } catch {
      // ignore storage errors
    }
  }, []);

  const applyScale = (next: number) => {
    const clamped = Math.min(150, Math.max(85, next));
    setScale(clamped);
    document.documentElement.style.fontSize = `${(16 * clamped) / 100}px`;
    try {
      localStorage.setItem(STORAGE_KEY, String(clamped));
    } catch {
      // ignore storage errors
    }
  };

  return (
    <div
      className="inline-flex items-center gap-2 rounded-xl border border-line-subtle bg-surface px-3 py-1.5 shadow-[var(--shadow-flat)]"
      aria-label="Pengaturan ukuran teks"
    >
      <span className="hidden sm:inline text-xs font-semibold text-ink-secondary whitespace-nowrap">
        Ukuran Teks
      </span>
      <span className="text-[11px] font-bold text-ink-secondary" aria-hidden="true">
        A
      </span>
      <input
        type="range"
        min={85}
        max={150}
        step={5}
        value={scale}
        onChange={(e) => applyScale(Number(e.target.value))}
        aria-label="Ukuran teks dalam persen"
        className="h-1.5 w-20 sm:w-24 cursor-pointer accent-brand"
      />
      <span className="text-sm font-extrabold text-ink" aria-hidden="true">
        A
      </span>
      <span className="rounded-md bg-brand px-2 py-0.5 text-[11px] font-bold text-surface tabular-nums">
        {scale}%
      </span>
      <button
        type="button"
        onClick={() => applyScale(100)}
        className="rounded-md border border-line-input bg-surface px-2 py-0.5 text-[11px] font-semibold text-ink-secondary hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand"
      >
        Reset
      </button>
    </div>
  );
}
