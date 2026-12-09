import { useEffect, useState } from 'react';

type Tema = 'light' | 'dark';

const STORAGE_KEY = 'cc:theme';
const THEME_COLOR: Record<Tema, string> = { light: '#2b3b9e', dark: '#0b1029' };

function aplicarTema(tema: Tema) {
  document.documentElement.dataset.theme = tema;
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', THEME_COLOR[tema]);
}

/**
 * Alterna entre modo claro y oscuro. El tema inicial lo aplica el script de Head.astro
 * antes del primer pintado (preferencia guardada o, si no hay, la del sistema).
 */
export default function ThemeToggle({ className = '' }: { className?: string }) {
  const [tema, setTema] = useState<Tema | null>(null);

  useEffect(() => {
    setTema(document.documentElement.dataset.theme === 'dark' ? 'dark' : 'light');

    // Sin preferencia guardada, sigue los cambios del sistema
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    const onChange = (e: MediaQueryListEvent) => {
      let guardado: string | null = null;
      try { guardado = localStorage.getItem(STORAGE_KEY); } catch {}
      if (guardado) return;
      const nuevo: Tema = e.matches ? 'dark' : 'light';
      aplicarTema(nuevo);
      setTema(nuevo);
    };
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);

  function alternar() {
    const nuevo: Tema = tema === 'dark' ? 'light' : 'dark';
    aplicarTema(nuevo);
    try { localStorage.setItem(STORAGE_KEY, nuevo); } catch {}
    setTema(nuevo);
  }

  const etiqueta = tema === 'dark' ? 'Cambiar a modo claro' : 'Cambiar a modo oscuro';

  return (
    <button
      type="button"
      onClick={alternar}
      aria-label={etiqueta}
      title={etiqueta}
      className={`btn btn-ghost btn-icon rounded-full ${className}`}
    >
      {/* Los iconos se eligen por CSS (dark:) para no depender del estado al hidratar */}
      <svg className="h-5 w-5 dark:hidden" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
        <path d="M20.5 14.5A8.5 8.5 0 0 1 9.5 3.5a8.5 8.5 0 1 0 11 11Z" strokeLinejoin="round" />
      </svg>
      <svg className="hidden h-5 w-5 dark:block" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
        <circle cx="12" cy="12" r="4.5" />
        <path d="M12 2v2M12 20v2M2 12h2M20 12h2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" strokeLinecap="round" />
      </svg>
    </button>
  );
}
