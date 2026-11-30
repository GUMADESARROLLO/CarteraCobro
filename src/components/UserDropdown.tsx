import { useState, useRef, useEffect } from 'react';

interface Props {
  name: string;
  role: string;
}

export default function UserDropdown({ name, role }: Props) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    const handler = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener('mousedown', handler);
    return () => document.removeEventListener('mousedown', handler);
  }, []);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setOpen(false);
        triggerRef.current?.focus();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open]);

  return (
    <div ref={ref} className="relative shrink-0">
      <button
        ref={triggerRef}
        type="button"
        onClick={() => setOpen(!open)}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls="user-menu"
        aria-label={`Menú de usuario: ${name}`}
        className="flex min-h-11 items-center gap-2 rounded-full py-1 pl-1 pr-2 text-sm font-semibold text-ink transition-colors hover:bg-mist sm:pr-3"
      >
        <span className="flex h-9 w-9 items-center justify-center rounded-full bg-royal font-display text-sm font-black text-white" aria-hidden="true">
          {name.charAt(0).toUpperCase()}
        </span>
        <span className="hidden max-w-[160px] truncate sm:inline">{name}</span>
        <svg
          className={`h-3.5 w-3.5 text-ink-soft transition-transform duration-200 ease-[var(--ease-fluid)] ${open ? 'rotate-180' : ''}`}
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2.5"
          aria-hidden="true"
        >
          <path d="M6 9l6 6 6-6" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </button>
      {open && (
        <div
          id="user-menu"
          role="menu"
          className="absolute right-0 z-50 mt-2 w-60 popover popover-right overflow-hidden rounded-2xl border border-line bg-paper py-1 shadow-[0_24px_48px_-24px_rgb(9_16_56/0.45)]"
        >
          <div className="border-b border-line px-4 py-3">
            <p className="truncate text-sm font-semibold text-ink">{name}</p>
            <span className="badge badge-royal mt-1.5">{role}</span>
          </div>
          <form action="/api/auth/logout" method="POST" className="p-1">
            <button
              type="submit"
              role="menuitem"
              className="flex min-h-11 w-full items-center gap-2 rounded-xl px-3 text-sm font-semibold text-danger transition-colors hover:bg-danger-soft"
            >
              <svg className="h-4 w-4" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 17l5-5-5-5M20 12H9M12 21H6a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h6" />
              </svg>
              Cerrar sesión
            </button>
          </form>
        </div>
      )}
    </div>
  );
}
