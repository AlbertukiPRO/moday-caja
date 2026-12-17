/* ========================================================================
   MÓDULO 5: INSPECTOR JSON EN VIVO & CONFIGURACIÓN API (:4001)
   ======================================================================== */
const BackendDocs = {
  activeTab: 'catalogo_products.json',

  init() {
    const field = document.getElementById('api-endpoint-field');
    if (field) field.value = StorageAPI.baseUrl;
    this.render();
  },

  selectTab(tab, btn) {
    this.activeTab = tab;
    document.querySelectorAll('.json-pill-tab').forEach(b => {
      if (!b.classList.contains('btn-mint')) {
        b.className = 'btn-pill btn-white json-pill-tab';
      }
    });
    if (btn && !btn.classList.contains('btn-mint')) {
      btn.className = 'btn-pill btn-black json-pill-tab';
    }
    this.render();
  },

  render() {
    const pre = document.getElementById('backend-code-display');
    if (!pre) return;

    if (this.activeTab === 'RHEL_GUIDE') {
      pre.textContent = this.getRhelGuideCode();
      return;
    }

    const files = {
      'catalogo_products.json': Store.productos,
      'diccionario_productos.json': Store.diccionario,
      'provedores.json': Store.proveedores,
      'ventas.json': Store.ventas,
      'cortes.json': Store.cortes
    };
    pre.textContent = JSON.stringify(files[this.activeTab] || [], null, 2);
  },

  downloadActiveJson() {
    if (this.activeTab === 'RHEL_GUIDE') {
      UI.toast('Selecciona una pestaña .json para descargar el archivo');
      return;
    }
    const blob = new Blob([document.getElementById('backend-code-display').textContent], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = this.activeTab;
    a.click();
    URL.revokeObjectURL(url);
    UI.toast(`Archivo ${this.activeTab} descargado`);
  },

  async copyActiveContent() {
    const txt = document.getElementById('backend-code-display').textContent;
    try {
      await navigator.clipboard.writeText(txt);
    } catch {
      const ta = document.createElement('textarea');
      ta.value = txt;
      document.body.appendChild(ta);
      ta.select();
      document.execCommand('copy');
      ta.remove();
    }
    UI.toast('Contenido copiado al portapapeles');
  },

  async saveEndpoint() {
    const raw = document.getElementById('api-endpoint-field').value.trim() || '/api';
    const clean = raw.replace(/\/+$/, '');
    StorageAPI.baseUrl = clean;
    localStorage.setItem('monday_api_endpoint', clean);
    const health = await StorageAPI.checkHealth();
    await App.reloadFromServer();
    this.render();
    POS.renderAll();
    Inventory.render();
    Suppliers.render();
    Corte.render();
    App.renderKpiStrip();
    UI.toast(health ? `Conectado a API (${health.productos} productos)` : `No se pudo contactar ${clean}`);
  },

  async resetDemo() {
    await App.reloadFromServer();
    this.render();
    POS.renderAll();
    Inventory.render();
    Suppliers.render();
    Corte.render();
    App.renderKpiStrip();
    UI.toast('Datos recargados desde el servidor Node.js (:4001)');
  },

  getRhelGuideCode() {
    return `# Nginx Reverse Proxy (/etc/nginx/conf.d/monday-caja.conf) -> Node.js Puerto 4001
location /api/ {
    proxy_pass http://127.0.0.1:4001/api/;
    proxy_http_version 1.1;
    proxy_set_header Host $host;
    proxy_set_header X-Real-IP $remote_addr;
    proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
    proxy_set_header X-Forwarded-Proto $scheme;
}

# Verificar servicio en Red Hat:
# sudo systemctl restart monday-caja-api
# curl -s http://127.0.0.1:4001/api/health`;
  }
};