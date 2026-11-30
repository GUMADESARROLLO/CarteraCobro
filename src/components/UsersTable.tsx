import { useState, useEffect, useCallback } from 'react';
import SkeletonTable from './SkeletonTable';
import UserModal from './UserModal';
import ToastContainer, { addToast } from './Toast';

interface User {
  id: number;
  name: string;
  email: string;
  role: 'Admin' | 'Cartera';
  created_at: string;
}

export default function UsersTable() {
  const [users, setUsers] = useState<User[]>([]);
  const [loading, setLoading] = useState(true);
  const [modalUser, setModalUser] = useState<User | null>(null);
  const [showModal, setShowModal] = useState(false);
  const [deleteConfirm, setDeleteConfirm] = useState<number | null>(null);

  const fetchUsers = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch('/api/users');
      if (!res.ok) throw new Error('Error al cargar usuarios');
      const data = await res.json();
      setUsers(data.users || []);
    } catch {
      addToast('Error al cargar usuarios', 'error');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { fetchUsers(); }, [fetchUsers]);

  function openCreate() {
    setModalUser({ id: 0, name: '', email: '', role: 'Cartera', created_at: '' });
    setShowModal(true);
  }

  function openEdit(user: User) {
    setModalUser(user);
    setShowModal(true);
  }

  async function handleDelete(id: number) {
    try {
      const res = await fetch(`/api/users/${id}`, { method: 'DELETE' });
      if (!res.ok) {
        const data = await res.json();
        throw new Error(data.error || 'Error al eliminar');
      }
      addToast('Usuario eliminado', 'success');
      setDeleteConfirm(null);
      fetchUsers();
    } catch (err) {
      addToast(err instanceof Error ? err.message : 'Error al eliminar', 'error');
    }
  }

  if (loading) return <SkeletonTable columns={5} />;

  return (
    <div>
      <ToastContainer />

      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-ink-soft">
          <span className="num text-lg font-semibold text-ink">{users.length}</span> usuario(s)
        </p>
        <button type="button" onClick={openCreate} className="btn btn-primary">
          <svg className="h-4 w-4" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M12 5v14m7-7H5" />
          </svg>
          Nuevo usuario
        </button>
      </div>

      <div className="card overflow-hidden">
        <div className="overflow-x-auto">
          <table className="data-table">
            <thead>
              <tr>
                <th scope="col">Nombre</th>
                <th scope="col">Correo</th>
                <th scope="col">Rol</th>
                <th scope="col">Creado</th>
                <th scope="col" className="text-right">Acciones</th>
              </tr>
            </thead>
            <tbody>
              {users.length === 0 ? (
                <tr>
                  <td colSpan={5} className="py-12 text-center text-sm text-ink-soft">
                    No hay usuarios registrados
                  </td>
                </tr>
              ) : (
                users.map((u) => (
                  <tr key={u.id}>
                    <td className="whitespace-nowrap font-semibold">{u.name}</td>
                    <td className="whitespace-nowrap text-ink-soft">{u.email}</td>
                    <td className="whitespace-nowrap">
                      <span className={`badge ${u.role === 'Admin' ? 'badge-royal' : 'badge-info'}`}>{u.role}</span>
                    </td>
                    <td className="num whitespace-nowrap text-ink-soft">
                      {new Date(u.created_at).toLocaleDateString('es-PE')}
                    </td>
                    <td className="whitespace-nowrap text-right">
                      {deleteConfirm === u.id ? (
                        <div className="flex items-center justify-end gap-2">
                          <span className="text-xs font-semibold text-danger">¿Eliminar?</span>
                          <button
                            type="button"
                            onClick={() => handleDelete(u.id)}
                            className="btn btn-danger btn-sm"
                            aria-label={`Confirmar eliminación de ${u.name}`}
                          >
                            Sí
                          </button>
                          <button
                            type="button"
                            onClick={() => setDeleteConfirm(null)}
                            className="btn btn-line btn-sm"
                            aria-label="Cancelar eliminación"
                          >
                            No
                          </button>
                        </div>
                      ) : (
                        <div className="flex items-center justify-end gap-1">
                          <button
                            type="button"
                            onClick={() => openEdit(u)}
                            className="btn btn-ghost btn-icon hover:text-royal"
                            title="Editar"
                            aria-label={`Editar a ${u.name}`}
                          >
                            <svg className="h-[18px] w-[18px]" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
                              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z" />
                            </svg>
                          </button>
                          <button
                            type="button"
                            onClick={() => setDeleteConfirm(u.id)}
                            className="btn btn-ghost btn-icon hover:bg-danger-soft hover:text-danger"
                            title="Eliminar"
                            aria-label={`Eliminar a ${u.name}`}
                          >
                            <svg className="h-[18px] w-[18px]" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
                              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
                            </svg>
                          </button>
                        </div>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {showModal && (
        <UserModal
          user={modalUser}
          onClose={() => { setShowModal(false); setModalUser(null); }}
          onSaved={fetchUsers}
        />
      )}
    </div>
  );
}
