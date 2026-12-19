/* ========================================================================
   AUTENTICACIÓN, TURNOS Y ROLES (admin / clasico)
   ======================================================================== */
const AuthRoles = {
  currentUser: JSON.parse(localStorage.getItem('monday_active_user') || 'null'),
  currentShift: JSON.parse(localStorage.getItem('monday_active_shift') || 'null'),

  init() {
    this.applyRoleUI();
  },

  isAdmin() {
    return this.currentUser?.rol === 'admin';
  },

  canDelete() {
    return this.isAdmin();
  },

  canEditPrice() {
    return this.isAdmin();
  },

  getHeaders() {
    return this.currentUser ? { 'x-user-id': this.currentUser.id } : {};
  },

  notify(msg) {
    if (typeof UI !== 'undefined' && typeof UI.toast === 'function') {
      UI.toast(msg);
    } else {
      alert(msg);
    }
  },

async openLoginModal() {
    const modal = document.getElementById('modal-auth-login');
    if (!modal) return;
    const pinInput = document.getElementById('auth-pin-input');
    if (pinInput) pinInput.value = '';
    modal.classList.add('open');
    await this.loadLoginUsers();
    setTimeout(() => pinInput?.focus(), 80);
  },

  async loadLoginUsers() {
    const select = document.getElementById('auth-user-input');
    if (!select) return;
    select.innerHTML = '<option value="">Cargando usuarios...</option>';

    try {
      const res = await fetch('/api/auth/users');
      const users = await res.json();
      if (!res.ok || !Array.isArray(users) || users.length === 0) {
        throw new Error('Sin usuarios');
      }
      select.innerHTML = users.map(u => {
        const rolLabel = u.rol === 'admin' ? 'Admin' : 'Encargado';
        const selected = this.currentUser?.usuario === u.usuario ? 'selected' : '';
        return `<option value="${u.usuario}" ${selected}>${u.nombre} (${rolLabel})</option>`;
      }).join('');
    } catch {
      select.innerHTML = `
        <option value="admin">Administrador (Admin)</option>
        <option value="caja1">Encargado Turno (Encargado)</option>
      `;
    }
  },

  async submitLoginForm(event) {
    event.preventDefault();
    const usuario = document.getElementById('auth-user-input')?.value.trim() || '';
    const pin = document.getElementById('auth-pin-input')?.value.trim() || '';
    if (!usuario || !pin) return;

    try {
      const data = await this.login(usuario, pin);
      document.getElementById('modal-auth-login')?.classList.remove('open');
      this.notify(`Turno iniciado: ${data.user.nombre} (${data.user.rol})`);
    } catch (err) {
      this.notify(err.message || 'Usuario o PIN incorrecto');
    }
  },

  async login(usuario, pin) {
    const res = await fetch('/api/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ usuario, pin })
    });
    const data = await res.json();
    if (!res.ok || !data.ok) {
      throw new Error(data.error || 'Usuario o PIN incorrecto');
    }

    this.currentUser = data.user;
    this.currentShift = data.turno;
    localStorage.setItem('monday_active_user', JSON.stringify(data.user));
    localStorage.setItem('monday_active_shift', JSON.stringify(data.turno));
    this.applyRoleUI();
    return data;
  },

  async openUsersModal() {
    if (!this.isAdmin()) {
      this.notify('Solo un administrador puede gestionar usuarios');
      this.openLoginModal();
      return;
    }
    const modal = document.getElementById('modal-users-admin');
    if (!modal) return;
    modal.classList.add('open');
    await this.loadUsersList();
  },

  async loadUsersList() {
    const container = document.getElementById('users-admin-list');
    if (!container) return;
    container.innerHTML = '<div style="font-size:0.85rem; color:#64748b;">Cargando usuarios...</div>';

    try {
      const res = await fetch('/api/usuarios', { headers: this.getHeaders() });
      const users = await res.json();
      if (!res.ok || !Array.isArray(users)) {
        throw new Error(users.error || 'No se pudieron cargar los usuarios');
      }

      if (users.length === 0) {
        container.innerHTML = '<div style="font-size:0.85rem; color:#64748b;">Sin usuarios registrados.</div>';
        return;
      }

      container.innerHTML = users.map(u => `
        <div style="display:flex; align-items:center; justify-content:space-between; gap:0.5rem; padding:0.65rem 0.85rem; background:#F8FAFC; border:1px solid #E2E8F0; border-radius:12px;">
          <div>
            <div style="font-weight:700; font-size:0.9rem; color:#0F172A;">${u.nombre}</div>
            <div style="font-size:0.78rem; color:#64748B;">@${u.usuario} • ${u.rol === 'admin' ? 'Administrador' : 'Clásico'}</div>
          </div>
          <button type="button" class="btn-pill btn-soft-red" style="padding:0.35rem 0.65rem; font-size:0.75rem;"
            onclick="AuthRoles.deleteUser('${u.id}')" title="Eliminar usuario">
            <i class="ph-bold ph-trash"></i>
          </button>
        </div>
      `).join('');
    } catch (err) {
      container.innerHTML = `<div style="font-size:0.85rem; color:#DC2626;">${err.message}</div>`;
    }
  },

  async createUser(event) {
    event.preventDefault();
    const nombre = document.getElementById('new-user-name')?.value.trim();
    const usuario = document.getElementById('new-user-username')?.value.trim();
    const pin = document.getElementById('new-user-pin')?.value.trim();
    const rol = document.getElementById('new-user-role')?.value || 'clasico';

    try {
      const res = await fetch('/api/usuarios', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...this.getHeaders() },
        body: JSON.stringify({ nombre, usuario, pin, rol })
      });
      const data = await res.json();
      if (!res.ok || !data.ok) throw new Error(data.error || 'Error al crear usuario');

      event.target.reset();
      this.notify(`Usuario ${data.user.nombre} creado`);
      await this.loadUsersList();
    } catch (err) {
      this.notify(err.message);
    }
  },

  async deleteUser(userId) {
    if (!confirm('¿Eliminar este usuario?')) return;
    try {
      const res = await fetch(`/api/usuarios/${encodeURIComponent(userId)}`, {
        method: 'DELETE',
        headers: this.getHeaders()
      });
      const data = await res.json();
      if (!res.ok || !data.ok) throw new Error(data.error || 'No se pudo eliminar');
      this.notify('Usuario eliminado');
      await this.loadUsersList();
    } catch (err) {
      this.notify(err.message);
    }
  },

  applyRoleUI() {
    const isAdmin = this.isAdmin();
    document.body.classList.toggle('role-admin', isAdmin);
    document.body.classList.toggle('role-clasico', !isAdmin);

    const nameEl = document.getElementById('active-user-name');
    const roleEl = document.getElementById('active-user-role');
    const initEl = document.getElementById('active-user-initials');

    if (this.currentUser) {
      if (nameEl) nameEl.textContent = this.currentUser.nombre;
      if (roleEl) roleEl.textContent = isAdmin ? 'Administrador • Turno Activo' : 'Encargado • Turno Activo';
      if (initEl) {
        const initials = this.currentUser.nombre
          .split(/\s+/)
          .map(p => p[0])
          .join('')
          .slice(0, 2)
          .toUpperCase();
        initEl.innerHTML = `${initials || 'MC'}<span class="avatar-status"></span>`;
      }
    }

    // Si es usuario clásico editando un producto existente, bloquear precio y costo
    const isEditing = !!document.getElementById('f-prod-id')?.value;
    const lockPrice = !isAdmin && isEditing;
    ['f-prod-price', 'f-prod-cost'].forEach((id) => {
      const el = document.getElementById(id);
      if (el) el.disabled = lockPrice;
    });
  }
};

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', () => AuthRoles.init());
} else {
  AuthRoles.init();
}