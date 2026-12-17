/* ========================================================================
   CAPA DE COMUNICACIÓN API REST NODE.JS (PUERTO 4001 VÍA NGINX /api)
   ======================================================================== */
const StorageAPI = {
  baseUrl: (function resolveInitialBaseUrl() {
    const saved = localStorage.getItem('monday_api_endpoint');
    // Migrar automáticamente si tenía guardado el dominio viejo con typo "moday-caja"
    if (!saved || saved.includes('moday-caja.com.mx')) {
      localStorage.setItem('monday_api_endpoint', '/api');
      return '/api';
    }
    return saved.replace(/\/+$/, '');
  })(),

  online: false,

  keys: {
    productos: 'monday_cache_catalogo_products.json',
    diccionario: 'monday_cache_diccionario_productos.json',
    proveedores: 'monday_cache_provedores.json',
    ventas: 'monday_cache_ventas.json',
    cortes: 'monday_cache_cortes.json'
  },

  setServerIndicator(isOnline, detail = '') {
    this.online = isOnline;
    const dot = document.getElementById('srv-status-dot');
    const lbl = document.getElementById('srv-status-label');
    if (dot) {
      dot.style.background = isOnline ? '#10B981' : '#EF4444';
      dot.style.boxShadow = isOnline
        ? '0 0 0 4px rgba(16, 185, 129, 0.18)'
        : '0 0 0 4px rgba(239, 68, 68, 0.18)';
    }
    if (lbl) {
      lbl.textContent = isOnline
        ? `monday-caja.com.mx • ${detail || 'API Conectada'}`
        : `monday-caja.com.mx • Sin conexión API`;
    }
  },

  async checkHealth() {
    try {
      const res = await fetch(`${this.baseUrl}/health`, { signal: AbortSignal.timeout(3000) });
      if (!res.ok) throw new Error('HTTP ' + res.status);
      const info = await res.json();
      this.setServerIndicator(true, `API :${info.port || 4001} Online`);
      return info;
    } catch (err) {
      this.setServerIndicator(false);
      return null;
    }
  },

  async sync(resource, method = 'GET', data = null) {
    const cacheKey = this.keys[resource];
    const httpMethod = method === 'PUT_ALL' ? 'PUT' : method;

    try {
      const opts = {
        method: httpMethod,
        headers: { 'Content-Type': 'application/json' },
        signal: AbortSignal.timeout(5000)
      };
      if (data !== null) opts.body = JSON.stringify(data);

      const res = await fetch(`${this.baseUrl}/${resource}`, opts);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);

      const json = await res.json();
      this.setServerIndicator(true, 'API :4001 Online');

      if (httpMethod === 'GET' && Array.isArray(json) && cacheKey) {
        localStorage.setItem(cacheKey, JSON.stringify(json));
      } else if (httpMethod === 'PUT' && Array.isArray(data) && cacheKey) {
        localStorage.setItem(cacheKey, JSON.stringify(data));
      }
      return json;
    } catch (err) {
      console.warn(`[StorageAPI] Error en ${httpMethod} /${resource}:`, err.message);
      this.setServerIndicator(false);

      // Respaldo de solo emergencia en caché del navegador si se cae el internet
      const cached = JSON.parse(localStorage.getItem(cacheKey) || '[]');
      if (httpMethod === 'GET') return cached;
      if (method === 'PUT_ALL' && Array.isArray(data)) {
        localStorage.setItem(cacheKey, JSON.stringify(data));
        return data;
      }
      if (httpMethod === 'POST' && data) {
        cached.push(data);
        localStorage.setItem(cacheKey, JSON.stringify(cached));
        return data;
      }
      return cached;
    }
  },

  async deleteProduct(idOrCode) {
    const res = await fetch(`${this.baseUrl}/productos/${encodeURIComponent(idOrCode)}`, {
      method: 'DELETE',
      signal: AbortSignal.timeout(4000)
    });
    if (!res.ok) throw new Error('No se pudo eliminar en el servidor');
    const updated = await res.json();
    localStorage.setItem(this.keys.productos, JSON.stringify(updated));
    return updated;
  },

  /** Consulta código de barras en RAM del servidor -> Precios MXN -> Open Food Facts */
  async lookupBarcode(codigo) {
    const clean = String(codigo || '').trim();
    if (clean.length < 6) return null;
    try {
      const res = await fetch(`${this.baseUrl}/metadata/barcode/${encodeURIComponent(clean)}`, {
        signal: AbortSignal.timeout(6500)
      });
      if (!res.ok) return null;
      const data = await res.json();
      return data.ok ? { ...data.item, source: data.source } : null;
    } catch (err) {
      console.warn('[lookupBarcode] Falló:', err.message);
      return null;
    }
  },

  /** Autocompletado inteligente por nombre ("pake taxo" -> "Paketaxo" con precio MXN) */
  async suggestMetadata(query) {
    const q = String(query || '').trim();
    if (q.length < 2) return [];
    try {
      const res = await fetch(`${this.baseUrl}/metadata/suggest?q=${encodeURIComponent(q)}`, {
        signal: AbortSignal.timeout(6500)
      });
      if (!res.ok) return [];
      const data = await res.json();
      return data.ok && Array.isArray(data.results) ? data.results : [];
    } catch (err) {
      console.warn('[suggestMetadata] Falló:', err.message);
      return [];
    }
  }
};