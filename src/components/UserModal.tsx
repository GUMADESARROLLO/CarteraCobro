import { useState, useEffect, useRef } from 'react';
import { addToast } from './Toast';

interface User {
  id: number;
  name: string;
  email: string;
  role: 'Admin' | 'Cartera';
  password?: string;
}

interface UserModalProps {
  user: User | null;
  onClose: () => void;
  onSaved: () => void;
}

export default function UserModal({ user, onClose, onSaved }: UserModalProps) {
  const isEdit = user !== null && user.id !== 0;

  const [name, setName] = useState(user?.name ?? '');
  const [email, setEmail] = useState(user?.email ?? '');
  const [password, setPassword] = useState('');
  const [role, setRole] = useState<'Admin' | 'Cartera'>(user?.role ?? 'Cartera');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (user) {
      setName(user.name);
      setEmail(user.email);
      setRole(user.role);
      setPassword('');
    } else {
      setName('');
      setEmail('');
      setRole('Cartera');
      setPassword('');
    }
  }, [user]);

  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  // Escape cierra; al cerrar, el foco vuelve al botón que abrió el modal
  useEffect(() => {
    const prevFocus = document.activeElement as HTMLElement | null;
    function handleKey(e: KeyboardEvent) {
      if (e.key === 'Escape') onCloseRef.current();
    }
    window.addEventListener('keydown', handleKey);
    return () => { window.removeEventListener('keydown', handleKey); prevFocus?.focus?.(); };
  }, []);

  async function handleSubmit(e: React.SyntheticEvent) {
    e.preventDefault();
    if (!name.trim() || !email.trim() || (!isEdit && !password)) {
      addToast('Complete todos los campos requeridos', 'error');
      return;
    }

    setSaving(true);
    try {
      const body: Record<string, string> = { name: name.trim(), email: email.trim(), role };
      if (password) body.password = password;

      const url = isEdit ? `/api/users/${user?.id}` : '/api/users';
      const method = isEdit ? 'PUT' : 'POST';

      const res = await fetch(url, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });

      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        throw new Error(data.error || 'No se pudo guardar el usuario');
      }

      addToast(isEdit ? 'Usuario actualizado' : 'Usuario creado', 'success');
      onSaved();
      onClose();
    } catch (err) {
      addToast(err instanceof Error && !(err instanceof TypeError) ? err.message : 'No se pudo guardar el usuario', 'error');
    } finally {
      setSaving(false);
    }
  }

  const titleId = 'user-modal-title';

  return (
    <div className="modal-backdrop flex items-end justify-center p-4 sm:items-center">
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        className="sheet w-full max-w-md p-6 pb-8 sm:p-7 sm:pb-9"
      >
        <div className="mb-5 flex items-start justify-between gap-4">
          <div>
            <p className="eyebrow">Usuarios</p>
            <h2 id={titleId} className="mt-1 font-display text-xl font-black tracking-tight text-royal">
              {isEdit ? 'Editar usuario' : 'Nuevo usuario'}
            </h2>
          </div>
          <button type="button" onClick={onClose} className="btn btn-ghost btn-icon -mr-2 -mt-1" aria-label="Cerrar">
            <svg className="h-5 w-5" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
            </svg>
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label htmlFor="user-name" className="field-label">Nombre</label>
            <input
              id="user-name"
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              required
              autoFocus
              autoComplete="name"
              className="input"
            />
          </div>

          <div>
            <label htmlFor="user-email" className="field-label">Correo electrónico</label>
            <input
              id="user-email"
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
              autoComplete="email"
              className="input"
            />
          </div>

          <div>
            <label htmlFor="user-password" className="field-label">
              Contraseña {isEdit && <span className="font-normal text-ink-soft">(déjala vacía para mantenerla)</span>}
            </label>
            <input
              id="user-password"
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required={!isEdit}
              autoComplete="new-password"
              className="input"
            />
          </div>

          <div>
            <label htmlFor="user-role" className="field-label">Rol</label>
            <select
              id="user-role"
              value={role}
              onChange={(e) => setRole(e.target.value as 'Admin' | 'Cartera')}
              className="input"
            >
              <option value="Admin">Admin</option>
              <option value="Cartera">Cartera</option>
            </select>
          </div>

          <div className="flex flex-col-reverse gap-3 pt-3 sm:flex-row sm:justify-end">
            <button type="button" onClick={onClose} className="btn btn-line">
              Cancelar
            </button>
            <button type="submit" disabled={saving} className="btn btn-primary">
              {saving && <span className="spinner h-4 w-4 border-2" aria-hidden="true" />}
              {saving ? 'Guardando…' : 'Guardar'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
