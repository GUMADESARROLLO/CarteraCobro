import { useState, useEffect, useCallback, type ReactNode } from 'react';

interface SidebarProps {
  role: string;
  userName: string;
  currentPath: string;
}

type IconName = 'solicitudes' | 'recibos' | 'clientes' | 'usuarios';

const links: Record<string, { href: string; label: string; icon: IconName }[]> = {
  Cartera: [
    { href: '/cartera/solicitudes', label: 'Solicitudes', icon: 'solicitudes' },
    { href: '/cartera/recibos', label: 'Recibos', icon: 'recibos' },
    { href: '/cartera/clientes', label: 'Clientes', icon: 'clientes' },
  ],
  Admin: [
    { href: '/cartera/solicitudes', label: 'Solicitudes', icon: 'solicitudes' },
    { href: '/cartera/recibos', label: 'Recibos', icon: 'recibos' },
    { href: '/cartera/clientes', label: 'Clientes', icon: 'clientes' },
    { href: '/admin/users', label: 'Usuarios', icon: 'usuarios' },
  ],
};

const STORAGE_KEY = 'cc:sidebar-collapsed';

const icons: Record<IconName, ReactNode> = {
  // Documento con líneas: solicitudes
  solicitudes: (
    <>
      <path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z" />
      <path d="M14 3v5h5M9 13h6M9 17h4" />
    </>
  ),
  // Recibo con borde dentado
  recibos: (
    <>
      <path d="M6 3h12v18l-3-2-3 2-3-2-3 2z" />
      <path d="M9 8h6M9 12h6M9 16h3" />
    </>
  ),
  // Tienda (cliente: farmacia / botica)
  clientes: (
    <>
      <path d="M4 10v10h16V10" />
      <path d="M3 10l1.5-6h15L21 10a3 3 0 0 1-6 0 3 3 0 0 1-6 0 3 3 0 0 1-6 0z" />
      <path d="M10 20v-5h4v5" />
    </>
  ),
  // Grupo de personas
  usuarios: (
    <>
      <circle cx="9" cy="8" r="3.5" />
      <path d="M2.5 20a6.5 6.5 0 0 1 13 0" />
      <path d="M16 4.6a3.5 3.5 0 0 1 0 6.8M18 14.2a6.5 6.5 0 0 1 3.5 5.8" />
    </>
  ),
};

function Icon({ children, className = 'h-5 w-5' }: { children: ReactNode; className?: string }) {
  return (
    <svg
      className={`${className} shrink-0`}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.8}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      {children}
    </svg>
  );
}

export default function Sidebar({ role, userName, currentPath }: SidebarProps) {
  const [open, setOpen] = useState(false);
  const [collapsed, setCollapsed] = useState(false);
  const [ready, setReady] = useState(false);
  // En escritorio el menú siempre está a la vista; en móvil, cerrado, queda fuera de pantalla
  const [escritorio, setEscritorio] = useState(true);

  useEffect(() => {
    const mq = window.matchMedia('(min-width: 1024px)');
    const actualizar = () => setEscritorio(mq.matches);
    actualizar();
    mq.addEventListener('change', actualizar);
    return () => mq.removeEventListener('change', actualizar);
  }, []);

  // Restaurar la preferencia guardada al montar
  useEffect(() => {
    try {
      if (localStorage.getItem(STORAGE_KEY) === 'true') setCollapsed(true);
    } catch {
      /* almacenamiento no disponible */
    }
    setReady(true);
  }, []);

  // Reflejar el estado en <html> y persistirlo
  useEffect(() => {
    if (!ready) return;
    document.documentElement.dataset.sidebarCollapsed = collapsed ? 'true' : 'false';
    try {
      localStorage.setItem(STORAGE_KEY, collapsed ? 'true' : 'false');
    } catch {
      /* almacenamiento no disponible */
    }
  }, [collapsed, ready]);

  const toggleCollapsed = useCallback(() => setCollapsed((c) => !c), []);

  // Cerrar el panel móvil con Escape
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open]);

  const items = links[role] ?? links.Cartera;
  // En móvil el panel siempre va expandido; el modo compacto solo aplica en escritorio
  const hideWhenCollapsed = collapsed ? 'lg:hidden' : '';
  // Etiquetas: ocultas a la vista en modo compacto, pero legibles por lectores de pantalla
  const srWhenCollapsed = collapsed ? 'lg:sr-only' : '';
  const centerWhenCollapsed = collapsed ? 'lg:justify-center lg:px-0' : '';

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(!open)}
        className="btn btn-line btn-icon fixed left-3 top-3 z-30 min-h-11 w-11 shadow-md lg:hidden"
        aria-label={open ? 'Cerrar menú' : 'Abrir menú'}
        aria-expanded={open}
        aria-controls="app-sidebar"
      >
        <svg className="h-6 w-6 text-royal" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
          {open ? (
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
          ) : (
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 6h16M4 12h16M4 18h16" />
          )}
        </svg>
      </button>

      {open && (
        <div
          className="fixed inset-0 z-20 bg-[#1b2766]/60 dark:bg-[#03061a]/70 backdrop-blur-[2px] lg:hidden"
          onClick={() => setOpen(false)}
          aria-hidden="true"
        />
      )}

      <aside
        id="app-sidebar"
        aria-label="Navegación principal"
        // Cerrado en móvil: fuera del orden de tabulación y del lector de pantalla
        inert={!open && !escritorio}
        className={`app-sidebar band fixed inset-y-0 left-0 z-20 flex w-64 flex-col overflow-hidden shadow-xl transition-[width,transform] duration-300 ease-[var(--ease-fluid)] lg:shadow-none lg:w-64 [[data-sidebar-collapsed=true]_&]:lg:w-[76px] ${
          open ? 'translate-x-0' : '-translate-x-full lg:translate-x-0'
        }`}
      >
        {/* Cabecera con el logotipo */}
        <div className={`flex h-20 shrink-0 items-center px-4 ${centerWhenCollapsed}`}>
          <a
            href="/cartera/solicitudes"
            className={`flex h-14 w-full items-center justify-center px-1 ${hideWhenCollapsed}`}
            aria-label="Cartera de cobro, inicio"
          >
            <img src="/logo-20-white.png" alt="Unimark 20 años. Supliendo salud" width="640" height="176" className="h-auto w-full max-w-[208px] object-contain" />
          </a>
          {collapsed && (
            <a
              href="/cartera/solicitudes"
              className="hidden h-12 w-12 items-center justify-center lg:flex"
              aria-label="Cartera de cobro, inicio"
            >
              <img src="/logo-20-iso-white.png" alt="" width="128" height="128" className="h-12 w-12 object-contain" />
            </a>
          )}
        </div>

        {/* Usuario */}
        <div className={`mx-3 mb-2 flex items-center gap-3 rounded-xl px-3 py-2.5 ${centerWhenCollapsed}`}>
          <div
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-white font-display text-sm font-black text-[#2b3b9e] dark:bg-[#3d4fc4] dark:text-white"
            title={collapsed ? `${userName} · ${role}` : undefined}
            aria-hidden="true"
          >
            {userName.charAt(0).toUpperCase()}
          </div>
          <div className={`min-w-0 ${hideWhenCollapsed}`}>
            <p className="truncate text-sm font-semibold text-white">{userName}</p>
            <p className="truncate text-xs text-on-royal-soft">{role}</p>
          </div>
        </div>

        <p className={`eyebrow px-6 pb-2 pt-2 text-on-royal-soft/80 ${hideWhenCollapsed}`}>Menú</p>

        <nav className="flex-1 space-y-1 overflow-y-auto px-3">
          {items.map((item) => {
            const active = currentPath === item.href || currentPath.startsWith(`${item.href}/`);
            return (
              <a
                key={item.href}
                href={item.href}
                onClick={() => setOpen(false)}
                aria-current={active ? 'page' : undefined}
                title={collapsed ? item.label : undefined}
                className={`group relative flex min-h-11 items-center gap-3 rounded-xl px-3 text-sm font-semibold transition-colors duration-200 ${centerWhenCollapsed} ${
                  active
                    ? 'bg-white text-[#2b3b9e] shadow-[0_8px_20px_-12px_rgb(0_0_0/0.55)] dark:bg-white/10 dark:text-white dark:shadow-none dark:ring-1 dark:ring-inset dark:ring-white/10'
                    : 'text-on-royal-soft hover:bg-white/10 hover:text-white'
                }`}
              >
                {active && (
                  <span className="absolute -left-3 top-2 bottom-2 w-1 rounded-r-full bg-cyan" aria-hidden="true" />
                )}
                <Icon>{icons[item.icon]}</Icon>
                <span className={srWhenCollapsed}>{item.label}</span>
              </a>
            );
          })}
        </nav>

        {/* Pie: contraer, cerrar sesión y ondas de la marca */}
        <div className="shrink-0 space-y-1 border-t border-white/15 px-3 pt-3">
          <button
            type="button"
            onClick={toggleCollapsed}
            className={`hidden min-h-11 w-full items-center gap-3 rounded-xl px-3 text-sm font-semibold text-on-royal-soft transition-colors hover:bg-white/10 hover:text-white lg:flex ${centerWhenCollapsed}`}
            title={collapsed ? 'Expandir menú' : undefined}
          >
            <Icon className={`h-5 w-5 transition-transform duration-300 ease-[var(--ease-fluid)] ${collapsed ? 'rotate-180' : ''}`}>
              <path d="M15 18l-6-6 6-6" />
            </Icon>
            <span className={srWhenCollapsed}>{collapsed ? 'Expandir menú' : 'Contraer menú'}</span>
          </button>

          <form action="/api/auth/logout" method="POST">
            <button
              type="submit"
              className={`flex min-h-11 w-full items-center gap-3 rounded-xl px-3 text-sm font-semibold text-on-royal-soft transition-colors hover:bg-white hover:text-[#c42b3a] dark:hover:bg-danger-soft dark:hover:text-danger ${centerWhenCollapsed}`}
              title={collapsed ? 'Cerrar sesión' : undefined}
            >
              <Icon>
                <path d="M15 17l5-5-5-5M20 12H9M12 21H6a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h6" />
              </Icon>
              <span className={srWhenCollapsed}>Cerrar sesión</span>
            </button>
          </form>
        </div>

        <svg className="mt-3 block h-[18px] w-full shrink-0" viewBox="0 0 1440 40" preserveAspectRatio="none" aria-hidden="true">
          <path d="M0 34 C 400 30, 900 20, 1440 4" fill="none" stroke="#29b6e8" strokeWidth="3" vectorEffect="non-scaling-stroke" />
          <path d="M200 40 C 600 34, 1000 26, 1440 14" fill="none" stroke="#ffffff" strokeWidth="2" opacity="0.85" vectorEffect="non-scaling-stroke" />
        </svg>
      </aside>
    </>
  );
}
