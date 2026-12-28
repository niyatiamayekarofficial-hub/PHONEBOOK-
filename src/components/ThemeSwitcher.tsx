import { useEffect, useRef, useState } from 'react';
import { Check, Moon, Palette, Sun } from 'lucide-react';
import { SEASON_THEMES, type SeasonTheme } from '../lib/theme.ts';

interface ThemeSwitcherProps {
  season: SeasonTheme;
  darkMode: boolean;
  onSeasonChange: (season: SeasonTheme) => void;
  onDarkModeChange: (dark: boolean) => void;
  align?: 'up' | 'down';
  compact?: boolean;
}

export function ThemeSwitcher({
  season,
  darkMode,
  onSeasonChange,
  onDarkModeChange,
  align = 'down',
  compact = false,
}: ThemeSwitcherProps) {
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!open) return;
    function onOutside(e: MouseEvent) {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    }
    function onEsc(e: KeyboardEvent) {
      if (e.key === 'Escape') setOpen(false);
    }
    window.addEventListener('mousedown', onOutside);
    window.addEventListener('keydown', onEsc);
    return () => {
      window.removeEventListener('mousedown', onOutside);
      window.removeEventListener('keydown', onEsc);
    };
  }, [open]);

  const active =
    SEASON_THEMES.find((s) => s.id === season) ?? SEASON_THEMES[0];

  return (
    <div ref={containerRef} className="relative flex items-center gap-1.5">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        aria-haspopup="menu"
        aria-label="Choose theme"
        className={`inline-flex items-center gap-2 border border-[var(--t-border)] bg-[var(--t-surface-muted)]/60 hover:bg-[var(--t-surface-muted)] text-[var(--t-ink)] rounded-[4px] whitespace-nowrap cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--t-accent)] ${
          compact ? 'px-2.5 py-1.5 text-xs font-mono' : 'px-3 py-2 text-xs font-mono w-full justify-between'
        }`}
      >
        <span className="inline-flex items-center gap-2 min-w-0">
          <span
            aria-hidden="true"
            className="w-3 h-3 rounded-full shrink-0 border border-white/15"
            style={{
              background: `linear-gradient(135deg, ${active.swatch}, ${active.secondarySwatch})`,
            }}
          />
          <span className="truncate">{active.label}</span>
        </span>
        {!compact && <Palette className="w-3.5 h-3.5 text-[var(--t-muted)] shrink-0" aria-hidden="true" />}
      </button>

      <button
        type="button"
        onClick={() => onDarkModeChange(!darkMode)}
        aria-label={darkMode ? 'Switch to light mode' : 'Switch to dark mode'}
        title={darkMode ? 'Light mode' : 'Dark mode'}
        className={`border border-[var(--t-border)] bg-[var(--t-surface-muted)]/60 hover:bg-[var(--t-surface-muted)] text-[var(--t-muted)] hover:text-[var(--t-accent)] rounded-[4px] shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--t-accent)] ${
          compact ? 'p-1.5' : 'p-2'
        }`}
      >
        {darkMode ? <Sun className="w-3.5 h-3.5" /> : <Moon className="w-3.5 h-3.5" />}
      </button>

      {open && (
        <div
          role="menu"
          aria-label="Seasonal themes"
          className={`absolute z-50 w-60 bg-[var(--t-surface)] border border-[var(--t-border-strong)] rounded-md shadow-2xl p-1.5 ${
            align === 'up' ? 'bottom-full mb-2 left-0' : 'top-full mt-2 right-0'
          }`}
        >
          <p className="px-2.5 pt-1.5 pb-1 text-[10px] font-mono uppercase tracking-[0.12em] text-[var(--t-muted)]">
            Theme & season
          </p>
          <div className="space-y-0.5">
            {SEASON_THEMES.map((item) => {
              const selected = item.id === season;
              return (
                <button
                  key={item.id}
                  type="button"
                  role="menuitemradio"
                  aria-checked={selected}
                  onClick={() => {
                    onSeasonChange(item.id);
                    setOpen(false);
                  }}
                  className={`w-full flex items-center justify-between gap-2.5 px-2.5 py-2 rounded-[4px] text-left cursor-pointer border ${
                    selected
                      ? 'bg-[var(--t-accent-soft)] border-[var(--t-accent-border)] text-[var(--t-ink)]'
                      : 'border-transparent text-[var(--t-ink)] hover:bg-[var(--t-surface-muted)]/70'
                  }`}
                >
                  <span className="flex items-center gap-2.5 min-w-0">
                    <span
                      aria-hidden="true"
                      className="w-4 h-4 rounded-full shrink-0 border border-white/15"
                      style={{
                        background: `linear-gradient(135deg, ${item.swatch}, ${item.secondarySwatch})`,
                      }}
                    />
                    <span className="min-w-0">
                      <span className="block text-sm font-medium leading-tight">
                        {item.label}
                      </span>
                      <span className="block text-[11px] font-mono text-[var(--t-muted)] leading-tight mt-0.5 truncate">
                        {item.description}
                      </span>
                    </span>
                  </span>
                  {selected && (
                    <Check className="w-3.5 h-3.5 shrink-0 text-[var(--t-accent)]" aria-hidden="true" />
                  )}
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
