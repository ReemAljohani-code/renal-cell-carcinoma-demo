import { useEffect, useRef, useState } from 'react';
import { Moon, Sun } from 'lucide-react';
import { applyTheme, saveTheme, storedTheme, systemTheme, THEME_STORAGE_KEY } from './themePreference';
import type { Theme } from './themePreference';
import './ThemeToggle.css';

export function ThemeToggle() {
  const preference = useRef<Theme | null>(storedTheme());
  const [theme, setTheme] = useState<Theme>(() => storedTheme() ?? systemTheme());

  useEffect(() => {
    const media = window.matchMedia('(prefers-color-scheme: dark)');
    const update = (next: Theme) => { applyTheme(next); setTheme(next); };
    const followSystem = () => { if (!preference.current) update(media.matches ? 'dark' : 'light'); };
    const syncStorage = (event: StorageEvent) => {
      if (event.key !== THEME_STORAGE_KEY && event.key !== null) return;
      preference.current = storedTheme();
      update(preference.current ?? (media.matches ? 'dark' : 'light'));
    };
    update(preference.current ?? (media.matches ? 'dark' : 'light'));
    media.addEventListener('change', followSystem);
    window.addEventListener('storage', syncStorage);
    return () => { media.removeEventListener('change', followSystem); window.removeEventListener('storage', syncStorage); };
  }, []);

  const label = theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode';
  function toggleTheme() {
    const next = theme === 'dark' ? 'light' : 'dark';
    preference.current = next;
    saveTheme(next);
    setTheme(next);
  }
  return <button type="button" className="theme-toggle" aria-label={label} title={label} onClick={toggleTheme}>
    {theme === 'dark' ? <Sun size={19} aria-hidden="true" /> : <Moon size={19} aria-hidden="true" />}
  </button>;
}
