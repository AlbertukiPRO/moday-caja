/* ========================================================================
   CAPA DE PERSISTENCIA JSON & CONECTOR API REST (`StorageAPI`)
   ======================================================================== */
const StorageAPI = {
  baseUrl: localStorage.getItem('monday_api_endpoint') || '/api',
  keys: {
    productos: 'monday_v3_catalogo_products.json',
    diccionario: 'monday_v3_diccionario_productos.json',
    proveedores: 'monday_v3_provedores.json',
    ventas: 'monday_v3_ventas.json',
    cortes: 'monday_v3_cortes.json'
  },

  initSeeds() {
    if (!localStorage.getItem(this.keys.productos)) {
      localStorage.setItem(this.keys.productos, JSON.stringify(SEED_DB.catalogo_products));
    }
    if (!localStorage.getItem(this.keys.diccionario)) {
      localStorage.setItem(this.keys.diccionario, JSON.stringify(SEED_DB.diccionario_productos));
    }
    if (!localStorage.getItem(this.keys.proveedores)) {
      localStorage.setItem(this.keys.proveedores, JSON.stringify(SEED_DB.provedores));
    }
    if (!localStorage.getItem(this.keys.ventas)) {
      localStorage.setItem(this.keys.ventas, JSON.stringify(SEED_DB.ventas));
    }
    if (!localStorage.getItem(this.keys.cortes)) {
      localStorage.setItem(this.keys.cortes, JSON.stringify(SEED_DB.cortes));
    }
  },

  async sync(resource, method = 'GET', data = null) {
    const lsKey = this.keys[resource];
    // Intento silencioso hacia el backend Node.js cuando esté activo en EC2
    try {
      const ctrl = new AbortController();
      const t = setTimeout(() => ctrl.abort(), 1100);
      const opts = { method: method === 'PUT_ALL' ? 'PUT' : method, headers: { 'Content-Type': 'application/json' }, signal: ctrl.signal };
      if (data) opts.body = JSON.stringify(data);
      const res = await fetch(`${this.baseUrl}/${resource}`, opts);
      clearTimeout(t);
      if (res.ok) {
        const json = await res.json();
        document.getElementById('srv-status-label').textContent = 'moday-caja.com.mx • Node API Online';
        if (method === 'GET' && Array.isArray(json)) localStorage.setItem(lsKey, JSON.stringify(json));
        return json;
      }
    } catch (e) {
      document.getElementById('srv-status-label').textContent = 'moday-caja.com.mx • JSON Local';
    }

    const current = JSON.parse(localStorage.getItem(lsKey) || '[]');
    if (method === 'GET') return current;
    if (method === 'PUT_ALL' && Array.isArray(data)) {
      localStorage.setItem(lsKey, JSON.stringify(data));
      return data;
    }
    if (method === 'POST' && data) {
      current.push(data);
      localStorage.setItem(lsKey, JSON.stringify(current));
      return data;
    }
    return current;
  }
};
