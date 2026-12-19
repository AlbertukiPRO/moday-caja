const DataSync = {
  openModal() {
    if (typeof AuthRoles !== 'undefined' && !AuthRoles.isAdmin()) {
      UI.toast('Solo un administrador puede exportar o importar datos');
      AuthRoles.openLoginModal();
      return;
    }
    const fileInput = document.getElementById('sync-import-file');
    if (fileInput) fileInput.value = '';
    document.getElementById('modal-data-sync')?.classList.add('open');
  },

  async exportAll() {
    try {
      const headers = typeof AuthRoles !== 'undefined' ? AuthRoles.getHeaders() : {};
      const res = await fetch('/api/sync/export', { headers });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'No se pudo exportar');

      const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const fecha = new Date().toISOString().slice(0, 10);
      const a = document.createElement('a');
      a.href = url;
      a.download = `respaldo-monday-caja-${fecha}.json`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);

      UI.toast('Respaldo descargado correctamente');
    } catch (err) {
      UI.toast(err.message || 'Error al exportar');
    }
  },

  async importFile() {
    const file = document.getElementById('sync-import-file')?.files?.[0];
    const mode = document.getElementById('sync-import-mode')?.value || 'merge';
    if (!file) {
      UI.toast('Selecciona un archivo .json primero');
      return;
    }

    if (mode === 'replace' && !confirm('Esto reemplazará los registros actuales por los del archivo. ¿Continuar?')) {
      return;
    }

    try {
      const text = await file.text();
      const payload = JSON.parse(text);
      const headers = {
        'Content-Type': 'application/json',
        ...(typeof AuthRoles !== 'undefined' ? AuthRoles.getHeaders() : {})
      };

      const res = await fetch('/api/sync/import', {
        method: 'POST',
        headers,
        body: JSON.stringify({ mode, payload })
      });
      const result = await res.json();
      if (!res.ok || !result.ok) throw new Error(result.error || 'Error al importar');

      const r = result.resumen;
      document.getElementById('modal-data-sync')?.classList.remove('open');
      UI.toast(`Importado: ${r.productos} prod., ${r.proveedores} prov., ${r.usuarios} usr.`);
      setTimeout(() => location.reload(), 900);
    } catch (err) {
      UI.toast(err.message || 'El archivo no es un JSON válido');
    }
  }
};