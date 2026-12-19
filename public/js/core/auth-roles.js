const AuthRoles = {
  currentUser: JSON.parse(localStorage.getItem('monday_active_user') || 'null'),
  currentShift: JSON.parse(localStorage.getItem('monday_active_shift') || 'null'),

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

  async login(usuario, pin) {
    const res = await fetch('/api/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ usuario, pin })
    });
    const data = await res.json();
    if (!res.ok || !data.ok) throw new Error(data.error || 'Acceso denegado');

    this.currentUser = data.user;
    this.currentShift = data.turno;
    localStorage.setItem('monday_active_user', JSON.stringify(data.user));
    localStorage.setItem('monday_active_shift', JSON.stringify(data.turno));
    this.applyRoleUI();
    return data;
  },

  applyRoleUI() {
    const isAdmin = this.isAdmin();
    document.body.classList.toggle('role-admin', isAdmin);
    document.body.classList.toggle('role-clasico', !isAdmin);

    // En formulario de edición de producto, bloquear precio/costo para usuario clásico
    const isEditing = !!document.getElementById('f-prod-id')?.value;
    const lockPrice = !isAdmin && isEditing;
    ['f-prod-price', 'f-prod-cost'].forEach((id) => {
      const el = document.getElementById(id);
      if (el) el.disabled = lockPrice;
    });
  }
};