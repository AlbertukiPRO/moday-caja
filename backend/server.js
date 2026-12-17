const http = require('http');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const PORT = 4001;
const HOST = '127.0.0.1';
const DATA_DIR = path.join(__dirname, 'data');

const FILES = {
  productos: path.join(DATA_DIR, 'catalogo_products.json'),
  diccionario: path.join(DATA_DIR, 'diccionario_productos.json'),
  proveedores: path.join(DATA_DIR, 'provedores.json'),
  ventas: path.join(DATA_DIR, 'ventas.json'),
  cortes: path.join(DATA_DIR, 'cortes.json'),
  rawSearch: path.join(DATA_DIR, 'search.json')
};

// Solo se crea provedores.json base si el archivo aún no existe en el servidor
const PROVEEDORES_INICIALES = [
  { id: 'sup-femsa', nombre: 'Coca-Cola FEMSA', contacto: 'Ruta Bebidas', diasVisita: [1, 3, 5] },
  { id: 'sup-sabritas', nombre: 'Sabritas Pepsico', contacto: 'Ruta Botanas', diasVisita: [1, 4] },
  { id: 'sup-barcel', nombre: 'Barcel', contacto: 'Ruta Frituras', diasVisita: [2, 5] },
  { id: 'sup-bimbo', nombre: 'Grupo Bimbo', contacto: 'Ruta Panadería', diasVisita: [1, 3, 6] },
  { id: 'sup-alpura', nombre: 'Alpura Lácteos', contacto: 'Reparto Frío', diasVisita: [1, 2, 3, 4, 5, 6] },
  { id: 'sup-lala', nombre: 'Grupo Lala', contacto: 'Reparto Lácteos', diasVisita: [1, 4] },
  { id: 'sup-mayorista', nombre: 'Abarrotes Mayorista', contacto: 'Central de Abastos', diasVisita: [6] }
];

if (!fs.existsSync(DATA_DIR)) {
  fs.mkdirSync(DATA_DIR, { recursive: true });
}

// Cola Mutex + escritura atómica POSIX (.tmp -> rename)
const writeLocks = {};
function writeJsonAtomic(filePath, data) {
  const prev = writeLocks[filePath] || Promise.resolve();
  const next = prev.then(async () => {
    const tmp = `${filePath}.${process.pid}.${Date.now()}.tmp`;
    await fs.promises.writeFile(tmp, JSON.stringify(data, null, 2), 'utf8');
    await fs.promises.rename(tmp, filePath);
  });
  writeLocks[filePath] = next.catch(err => console.error('[Write Error]', err));
  return next;
}

function readJsonSafe(filePath, fallback = []) {
  try {
    if (!fs.existsSync(filePath)) {
      fs.writeFileSync(filePath, JSON.stringify(fallback, null, 2), 'utf8');
      return JSON.parse(JSON.stringify(fallback));
    }
    const raw = fs.readFileSync(filePath, 'utf8').trim();
    return raw ? JSON.parse(raw) : JSON.parse(JSON.stringify(fallback));
  } catch (err) {
    console.error(`[Error leyendo ${filePath}]:`, err.message);
    return JSON.parse(JSON.stringify(fallback));
  }
}

function limpiarTexto(str = '') {
  return String(str)
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]/g, '');
}

// Estado en RAM
let productos = [];
let diccionario = [];
let proveedores = [];
let ventas = [];
let cortes = [];
const indicePorCodigo = new Map();

function resolverProveedor(brand = '', name = '') {
  const b = `${brand} ${name}`.toLowerCase();
  let match = null;

  if (b.includes('coca') || b.includes('ciel') || b.includes('santa clara') || b.includes('topo chico') || b.includes('del valle') || b.includes('sprite') || b.includes('sidral') || b.includes('femsa')) {
    match = proveedores.find(p => p.nombre.toLowerCase().includes('femsa'));
  } else if (b.includes('barcel') || b.includes('takis') || b.includes('runners') || b.includes('chipotles') || b.includes('big mix')) {
    match = proveedores.find(p => p.nombre.toLowerCase().includes('barcel'));
  } else if (b.includes('sabritas') || b.includes('paketaxo') || b.includes('doritos') || b.includes('cheetos') || b.includes('chetos') || b.includes('ruffles') || b.includes('rancheritos') || b.includes('tostitos') || b.includes('crujitos') || b.includes('gamesa')) {
    match = proveedores.find(p => p.nombre.toLowerCase().includes('sabritas'));
  } else if (b.includes('bimbo') || b.includes('marinela') || b.includes('gansito') || b.includes('oroweat') || b.includes('tia rosa') || b.includes('tía rosa') || b.includes('sanissimo') || b.includes('lara')) {
    match = proveedores.find(p => p.nombre.toLowerCase().includes('bimbo'));
  } else if (b.includes('alpura')) {
    match = proveedores.find(p => p.nombre.toLowerCase().includes('alpura'));
  } else if (b.includes('lala') || b.includes('nutri')) {
    match = proveedores.find(p => p.nombre.toLowerCase().includes('lala'));
  }

  if (!match) {
    match = proveedores.find(p => p.nombre.toLowerCase().includes('mayorista')) || proveedores[0] || { id: 'sup-mayorista', nombre: 'Abarrotes Mayorista' };
  }
  return { proveedorId: match.id, proveedorNombre: match.nombre };
}

function detectarCategoria(cat = '', name = '') {
  const t = `${cat} ${name}`.toLowerCase();
  if (t.includes('fritura') || t.includes('botana') || t.includes('paketaxo') || t.includes('chips') || t.includes('papas') || t.includes('cheetos') || t.includes('doritos') || t.includes('takis') || t.includes('ruffles') || t.includes('snack') || t.includes('cracker')) return 'Frituras';
  if (t.includes('cola') || t.includes('bebida') || t.includes('refresco') || t.includes('agua') || t.includes('mineral') || t.includes('jugo') || t.includes('sprite') || t.includes('energy') || t.includes('soda')) return 'Bebidas';
  if (t.includes('milk') || t.includes('leche') || t.includes('yogurt') || t.includes('oikos') || t.includes('crema') || t.includes('queso') || t.includes('dairies') || t.includes('lacteo') || t.includes('lácteo')) return 'Lácteos';
  if (t.includes('bread') || t.includes('pan') || t.includes('tostad') || t.includes('galleta') || t.includes('gansito') || t.includes('cake') || t.includes('biscuit') || t.includes('pastel')) return 'Panadería';
  return 'Abarrotes';
}

function calcularPrecioCosto(precioBruto) {
  const p = Number(precioBruto) || 0;
  if (p <= 0) return { precio: 0, costo: 0 };
  const precio = Math.round(p * 2) / 2;
  const costo = Number((precio * 0.80).toFixed(2));
  return { precio, costo };
}

function normalizarItemOFF(raw) {
  const brand = (raw.brands || '').split(',')[0].trim();
  let nombre = (raw.product_name || '').trim();
  if (!nombre) nombre = `${brand || 'Producto'} Clásico`;
  if (nombre.toLowerCase().includes('krydder')) nombre = 'Tajín Chile en Polvo Clásico';
  if (brand && !nombre.toLowerCase().includes(brand.toLowerCase()) && nombre.length < 18) {
    nombre = `${nombre} ${brand}`.trim();
  }

  const { proveedorId, proveedorNombre } = resolverProveedor(brand, nombre);
  return {
    codigo: String(raw.code || '').trim(),
    nombre,
    marca: brand || 'Genérico',
    categoria: detectarCategoria(raw.categories, nombre),
    proveedorId,
    proveedorNombre,
    precio: Number(raw.precio) || 0,
    costo: Number(raw.costo) || 0,
    imagen: raw.image_front_small_url || raw.image_url || '📦',
    fuentePrecio: raw.fuentePrecio || 'sin_precio'
  };
}

function reconstruirIndiceRAM() {
  indicePorCodigo.clear();

  // 1. search.json crudo de Open Food Facts si existe en backend/data/
  if (fs.existsSync(FILES.rawSearch)) {
    const raw = readJsonSafe(FILES.rawSearch, { products: [] });
    for (const p of (raw.products || [])) {
      if (!p.code) continue;
      const item = normalizarItemOFF(p);
      indicePorCodigo.set(item.codigo, item);
    }
  }

  // 2. diccionario_productos.json
  for (const d of diccionario) {
    const code = String(d.codigo || d.barcode || '').trim();
    if (!code) continue;
    const sup = d.proveedorId
      ? { proveedorId: d.proveedorId, proveedorNombre: d.proveedorNombre || 'General' }
      : resolverProveedor(d.marca || '', d.nombre || d.name || '');

    indicePorCodigo.set(code, {
      codigo: code,
      nombre: d.nombre || d.name || '',
      marca: d.marca || d.brand || '',
      categoria: d.categoria || d.category || 'Abarrotes',
      proveedorId: sup.proveedorId,
      proveedorNombre: d.proveedorNombre || d.provider || sup.proveedorNombre,
      precio: Number(d.precio ?? d.suggestedPrice) || 0,
      costo: Number(d.costo ?? d.suggestedCost) || 0,
      imagen: d.imagen || d.image || '📦',
      fuentePrecio: d.fuentePrecio || (Number(d.precio) > 0 ? 'diccionario_local' : 'sin_precio')
    });
  }

  // 3. catalogo_products.json (máxima prioridad: precios reales de tu tienda)
  for (const p of productos) {
    const code = String(p.codigo || '').trim();
    if (!code) continue;
    indicePorCodigo.set(code, {
      codigo: code,
      nombre: p.nombre,
      marca: p.marca || '',
      categoria: p.categoria || 'Abarrotes',
      proveedorId: p.proveedorId,
      proveedorNombre: p.proveedorNombre || 'General',
      precio: Number(p.precio) || 0,
      costo: Number(p.costo) || 0,
      imagen: p.imagen || '📦',
      fuentePrecio: 'catalogo_tienda',
      enCatalogo: true,
      idExistente: p.id,
      stockActual: Number(p.stock) || 0
    });
  }
}

function cargarTodoDeDisco() {
  proveedores = readJsonSafe(FILES.proveedores, PROVEEDORES_INICIALES);
  productos = readJsonSafe(FILES.productos, []);
  diccionario = readJsonSafe(FILES.diccionario, []);
  ventas = readJsonSafe(FILES.ventas, []);
  cortes = readJsonSafe(FILES.cortes, []);
  reconstruirIndiceRAM();
  console.log(`[Monday-Caja 4001] Listo: ${productos.length} productos | ${indicePorCodigo.size} metadatos en RAM.`);
}

cargarTodoDeDisco();

async function aprenderEnDiccionario(items = []) {
  let cambio = false;
  for (const item of items) {
    if (!item || !item.codigo) continue;
    const code = String(item.codigo).trim();
    const actual = indicePorCodigo.get(code);

    if (!actual || (!actual.precio && item.precio > 0)) {
      const nuevo = {
        ...actual,
        ...item,
        codigo: code,
        imagen: (item.imagen && item.imagen !== '📦') ? item.imagen : (actual?.imagen || '📦')
      };
      indicePorCodigo.set(code, nuevo);

      const idx = diccionario.findIndex(d => String(d.codigo) === code);
      const persistible = {
        codigo: nuevo.codigo,
        nombre: nuevo.nombre,
        categoria: nuevo.categoria,
        precio: nuevo.precio,
        costo: nuevo.costo,
        proveedorId: nuevo.proveedorId,
        proveedorNombre: nuevo.proveedorNombre,
        imagen: nuevo.imagen,
        fuentePrecio: nuevo.fuentePrecio
      };
      if (idx >= 0) diccionario[idx] = persistible;
      else diccionario.push(persistible);
      cambio = true;
    }
  }
  if (cambio) await writeJsonAtomic(FILES.diccionario, diccionario);
}

// ============================================================================
// CONECTORES EXTERNOS DE METADATA Y PRECIOS MXN
// ============================================================================

async function consultarPreciosSuperMX(terminoOCodigo) {
  try {
    const q = encodeURIComponent(String(terminoOCodigo).trim());
    const url = `https://www.chedraui.com.mx/api/catalog_system/pub/products/search/?ft=${q}&_from=0&_to=7`;
    const res = await fetch(url, {
      headers: {
        'User-Agent': 'Mozilla/5.0 (compatible; MondayCajaPOS/3.0; +https://monday-caja.com.mx)',
        'Accept': 'application/json'
      },
      signal: AbortSignal.timeout(4200)
    });
    if (!res.ok) return [];
    const data = await res.json();
    if (!Array.isArray(data)) return [];

    const out = [];
    for (const prod of data) {
      const sku = Array.isArray(prod.items) ? prod.items[0] : null;
      if (!sku) continue;

      const codigo = String(sku.ean || sku.itemId || '').trim();
      const seller = Array.isArray(sku.sellers) ? sku.sellers[0] : null;
      const offer = seller?.commertialOffer || {};
      const rawPrice = Number(offer.Price) > 0 ? Number(offer.Price) : (Number(offer.ListPrice) || 0);
      const { precio, costo } = calcularPrecioCosto(rawPrice);

      const imagen = (Array.isArray(sku.images) && sku.images[0]?.imageUrl) || '📦';
      const marca = String(prod.brand || '').trim();
      const nombre = String(prod.productName || sku.nameComplete || '').trim();
      const cats = Array.isArray(prod.categories) ? prod.categories.join(' ') : '';
      if (!codigo || !nombre) continue;

      const { proveedorId, proveedorNombre } = resolverProveedor(marca, nombre);
      out.push({
        codigo,
        nombre,
        marca,
        categoria: detectarCategoria(cats, nombre),
        proveedorId,
        proveedorNombre,
        precio,
        costo,
        imagen,
        fuentePrecio: precio > 0 ? 'referencia_mx' : 'sin_precio'
      });
    }
    return out;
  } catch (err) {
    console.warn(`[Precios MX] ${terminoOCodigo}:`, err.message);
    return [];
  }
}

async function consultarOpenPricesMXN(codigo) {
  try {
    const url = `https://prices.openfoodfacts.org/api/v1/prices?product_code=${encodeURIComponent(codigo)}&currency=MXN&size=2`;
    const res = await fetch(url, {
      headers: { 'User-Agent': 'MondayCajaPOS/3.0 (https://monday-caja.com.mx)' },
      signal: AbortSignal.timeout(3000)
    });
    if (!res.ok) return 0;
    const data = await res.json();
    return (Array.isArray(data.items) && data.items[0]?.price) ? Number(data.items[0].price) : 0;
  } catch {
    return 0;
  }
}

async function consultarOFFPorCodigo(codigo) {
  try {
    const url = `https://mx.openfoodfacts.org/api/v2/product/${encodeURIComponent(codigo)}.json?fields=code,product_name,brands,categories,image_front_small_url`;
    const res = await fetch(url, {
      headers: { 'User-Agent': 'MondayCajaPOS/3.0 (https://monday-caja.com.mx)' },
      signal: AbortSignal.timeout(3500)
    });
    if (!res.ok) return null;
    const data = await res.json();
    if (data.status !== 1 || !data.product) return null;

    const item = normalizarItemOFF({ ...data.product, code: codigo });
    const pComunidad = await consultarOpenPricesMXN(codigo);
    if (pComunidad > 0) {
      const { precio, costo } = calcularPrecioCosto(pComunidad);
      item.precio = precio;
      item.costo = costo;
      item.fuentePrecio = 'open_prices_mx';
    }
    return item;
  } catch {
    return null;
  }
}

async function consultarOFFPorTexto(query) {
  try {
    const url = `https://mx.openfoodfacts.org/cgi/search.pl?search_terms=${encodeURIComponent(query)}&search_simple=1&action=process&json=1&page_size=6&fields=code,product_name,brands,categories,image_front_small_url`;
    const res = await fetch(url, {
      headers: { 'User-Agent': 'MondayCajaPOS/3.0 (https://monday-caja.com.mx)' },
      signal: AbortSignal.timeout(3500)
    });
    if (!res.ok) return [];
    const data = await res.json();
    return (data.products || []).filter(p => p.code && p.product_name).map(normalizarItemOFF);
  } catch {
    return [];
  }
}

// ============================================================================
// HTTP HELPERS & ROUTER
// ============================================================================

function sendJson(res, status, payload) {
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Methods': 'GET, POST, PUT, DELETE, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type'
  });
  res.end(JSON.stringify(payload));
}

function parseBody(req) {
  return new Promise((resolve, reject) => {
    let body = '';
    req.on('data', chunk => {
      body += chunk;
      if (body.length > 5e6) req.destroy();
    });
    req.on('end', () => {
      try { resolve(body ? JSON.parse(body) : {}); }
      catch (e) { reject(e); }
    });
  });
}

const server = http.createServer(async (req, res) => {
  if (req.method === 'OPTIONS') return sendJson(res, 204, {});

  const urlObj = new URL(req.url, `http://${req.headers.host || 'localhost'}`);
  const pathname = urlObj.pathname;

  try {
    // Healthcheck
    if (req.method === 'GET' && pathname === '/api/health') {
      return sendJson(res, 200, {
        ok: true,
        port: PORT,
        productos: productos.length,
        diccionario: indicePorCodigo.size,
        proveedores: proveedores.length,
        ventas: ventas.length,
        cortes: cortes.length
      });
    }

    // ------------------------------------------------------------------------
    // METADATA Y PRECIOS EN VIVO (ESCANEO Y AUTOCOMPLETADO)
    // ------------------------------------------------------------------------
    if (req.method === 'GET' && pathname.startsWith('/api/metadata/barcode/')) {
      const codigo = decodeURIComponent(pathname.replace('/api/metadata/barcode/', '')).trim();
      if (!codigo) return sendJson(res, 400, { ok: false, error: 'Código vacío' });

      const enRam = indicePorCodigo.get(codigo);
      if (enRam && (enRam.precio > 0 || enRam.enCatalogo)) {
        return sendJson(res, 200, { ok: true, source: enRam.fuentePrecio || 'local', item: enRam });
      }

      const conPrecio = await consultarPreciosSuperMX(codigo);
      const exacto = conPrecio.find(x => x.codigo === codigo) || conPrecio[0];
      if (exacto) {
        const fusion = {
          ...enRam,
          ...exacto,
          codigo,
          imagen: (exacto.imagen && exacto.imagen !== '📦') ? exacto.imagen : (enRam?.imagen || '📦')
        };
        await aprenderEnDiccionario([fusion]);
        return sendJson(res, 200, { ok: true, source: 'referencia_mx', item: fusion });
      }

      const off = await consultarOFFPorCodigo(codigo);
      if (off) {
        await aprenderEnDiccionario([off]);
        return sendJson(res, 200, { ok: true, source: off.fuentePrecio || 'openfoodfacts', item: off });
      }

      if (enRam) {
        return sendJson(res, 200, { ok: true, source: 'local_sin_precio', item: enRam });
      }

      return sendJson(res, 404, { ok: false, error: 'Código nuevo no encontrado en bases externas' });
    }

    if (req.method === 'GET' && pathname === '/api/metadata/suggest') {
      const rawQ = (urlObj.searchParams.get('q') || '').trim();
      if (rawQ.length < 2) return sendJson(res, 200, { ok: true, results: [] });

      const qNorm = limpiarTexto(rawQ);
      const results = [];
      const vistos = new Set();

      for (const item of indicePorCodigo.values()) {
        if (limpiarTexto(`${item.nombre} ${item.marca || ''} ${item.codigo}`).includes(qNorm)) {
          results.push(item);
          vistos.add(item.codigo);
          if (results.length >= 10) break;
        }
      }

      const localesConPrecio = results.filter(r => r.precio > 0).length;
      if (localesConPrecio < 3 && rawQ.length >= 3) {
        let remotos = await consultarPreciosSuperMX(rawQ);
        if (!remotos.length && rawQ.includes(' ')) {
          remotos = await consultarPreciosSuperMX(rawQ.replace(/\s+/g, ''));
        }
        if (!remotos.length && rawQ.length >= 4) {
          remotos = await consultarOFFPorTexto(rawQ);
          if (!remotos.length && rawQ.includes(' ')) {
            remotos = await consultarOFFPorTexto(rawQ.replace(/\s+/g, ''));
          }
        }

        if (remotos.length) {
          await aprenderEnDiccionario(remotos);
          for (const r of remotos) {
            if (!vistos.has(r.codigo)) {
              results.push(r);
              vistos.add(r.codigo);
            } else {
              const i = results.findIndex(x => x.codigo === r.codigo);
              if (i >= 0 && !results[i].precio && r.precio > 0) results[i] = { ...results[i], ...r };
            }
          }
        }
      }

      results.sort((a, b) => {
        if (Boolean(b.enCatalogo) !== Boolean(a.enCatalogo)) return b.enCatalogo ? 1 : -1;
        return (Number(b.precio) || 0) - (Number(a.precio) || 0);
      });

      return sendJson(res, 200, { ok: true, results: results.slice(0, 12) });
    }

    // ------------------------------------------------------------------------
    // ENDPOINTS CRUD COMPATIBLES CON StorageAPI.sync() DEL FRONTEND
    // Devolvemos arrays directos para compatibilidad total con Store.*
    // ------------------------------------------------------------------------

    // 1. PRODUCTOS (catalogo_products.json)
    if (pathname === '/api/productos') {
      if (req.method === 'GET') return sendJson(res, 200, productos);

      if (req.method === 'POST') {
        const p = await parseBody(req);
        const idx = productos.findIndex(x => x.id === p.id || (p.codigo && x.codigo === p.codigo));
        if (idx >= 0) productos[idx] = { ...productos[idx], ...p };
        else productos.push(p);
        await writeJsonAtomic(FILES.productos, productos);
        await aprenderEnDiccionario([p]);
        reconstruirIndiceRAM();
        return sendJson(res, 201, p);
      }

      if (req.method === 'PUT') {
        const arr = await parseBody(req);
        if (!Array.isArray(arr)) return sendJson(res, 400, { error: 'Se esperaba un Array' });
        productos = arr;
        await writeJsonAtomic(FILES.productos, productos);
        reconstruirIndiceRAM();
        return sendJson(res, 200, productos);
      }
    }

    // Eliminar producto individual
    if (req.method === 'DELETE' && pathname.startsWith('/api/productos/')) {
      const idOrCode = decodeURIComponent(pathname.replace('/api/productos/', '')).trim();
      productos = productos.filter(p => p.id !== idOrCode && p.codigo !== idOrCode);
      await writeJsonAtomic(FILES.productos, productos);
      reconstruirIndiceRAM();
      return sendJson(res, 200, productos);
    }

    // 2. DICCIONARIO (diccionario_productos.json)
    if (pathname === '/api/diccionario') {
      if (req.method === 'GET') return sendJson(res, 200, diccionario);

      if (req.method === 'POST') {
        const entry = await parseBody(req);
        await aprenderEnDiccionario([entry]);
        return sendJson(res, 201, entry);
      }

      if (req.method === 'PUT') {
        const arr = await parseBody(req);
        if (!Array.isArray(arr)) return sendJson(res, 400, { error: 'Se esperaba un Array' });
        diccionario = arr;
        await writeJsonAtomic(FILES.diccionario, diccionario);
        reconstruirIndiceRAM();
        return sendJson(res, 200, diccionario);
      }
    }

    // 3. PROVEEDORES (provedores.json)
    if (pathname === '/api/proveedores') {
      if (req.method === 'GET') return sendJson(res, 200, proveedores);

      if (req.method === 'POST') {
        const sup = await parseBody(req);
        proveedores.push(sup);
        await writeJsonAtomic(FILES.proveedores, proveedores);
        return sendJson(res, 201, sup);
      }

      if (req.method === 'PUT') {
        const arr = await parseBody(req);
        if (!Array.isArray(arr)) return sendJson(res, 400, { error: 'Se esperaba un Array' });
        proveedores = arr;
        await writeJsonAtomic(FILES.proveedores, proveedores);
        return sendJson(res, 200, proveedores);
      }
    }

    // 4. VENTAS (ventas.json)
    if (pathname === '/api/ventas') {
      if (req.method === 'GET') return sendJson(res, 200, ventas);

      if (req.method === 'POST') {
        const venta = await parseBody(req);
        ventas.push(venta);
        await writeJsonAtomic(FILES.ventas, ventas);
        return sendJson(res, 201, venta);
      }

      if (req.method === 'PUT') {
        const arr = await parseBody(req);
        if (!Array.isArray(arr)) return sendJson(res, 400, { error: 'Se esperaba un Array' });
        ventas = arr;
        await writeJsonAtomic(FILES.ventas, ventas);
        return sendJson(res, 200, ventas);
      }
    }

    // 5. CORTES DE CAJA (cortes.json)
    if (pathname === '/api/cortes') {
      if (req.method === 'GET') return sendJson(res, 200, cortes);

      if (req.method === 'POST') {
        const corte = await parseBody(req);
        cortes.push(corte);
        await writeJsonAtomic(FILES.cortes, cortes);
        return sendJson(res, 201, corte);
      }

      if (req.method === 'PUT') {
        const arr = await parseBody(req);
        if (!Array.isArray(arr)) return sendJson(res, 400, { error: 'Se esperaba un Array' });
        cortes = arr;
        await writeJsonAtomic(FILES.cortes, cortes);
        return sendJson(res, 200, cortes);
      }
    }

    return sendJson(res, 404, { ok: false, error: `Endpoint no existe: ${pathname}` });
  } catch (err) {
    console.error('[Error API 500]:', err);
    return sendJson(res, 500, { ok: false, error: err.message });
  }
});

// ============================================================================
// WEBSOCKET NATIVO RFC 6455 (/ws) — MODO ESCÁNER TELÉFONO <-> CAJA PC
// ============================================================================
const rooms = new Map(); // roomId -> Set<socket>

function getRoomSockets(roomId) {
  const key = String(roomId || 'CAJA-01').trim().toUpperCase();
  if (!rooms.has(key)) rooms.set(key, new Set());
  return { key, set: rooms.get(key) };
}

function encodeWsFrame(textPayload) {
  const data = Buffer.from(String(textPayload), 'utf8');
  const len = data.length;
  let header;

  if (len < 126) {
    header = Buffer.alloc(2);
    header[0] = 0x81; // FIN + text frame
    header[1] = len;
  } else if (len < 65536) {
    header = Buffer.alloc(4);
    header[0] = 0x81;
    header[1] = 126;
    header.writeUInt16BE(len, 2);
  } else {
    header = Buffer.alloc(10);
    header[0] = 0x81;
    header[1] = 127;
    header.writeBigUInt64BE(BigInt(len), 2);
  }
  return Buffer.concat([header, data]);
}

function decodeWsFrames(buffer) {
  const messages = [];
  let offset = 0;

  while (offset + 2 <= buffer.length) {
    const b0 = buffer[offset];
    const b1 = buffer[offset + 1];
    const opcode = b0 & 0x0f;
    const masked = (b1 & 0x80) !== 0;
    let payloadLen = b1 & 0x7f;
    let cursor = offset + 2;

    if (payloadLen === 126) {
      if (cursor + 2 > buffer.length) break;
      payloadLen = buffer.readUInt16BE(cursor);
      cursor += 2;
    } else if (payloadLen === 127) {
      if (cursor + 8 > buffer.length) break;
      payloadLen = Number(buffer.readBigUInt64BE(cursor));
      cursor += 8;
    }

    const maskKeyLen = masked ? 4 : 0;
    if (cursor + maskKeyLen + payloadLen > buffer.length) break;

    let maskKey = null;
    if (masked) {
      maskKey = buffer.subarray(cursor, cursor + 4);
      cursor += 4;
    }

    const rawPayload = Buffer.from(buffer.subarray(cursor, cursor + payloadLen));
    if (masked && maskKey) {
      for (let i = 0; i < rawPayload.length; i++) {
        rawPayload[i] ^= maskKey[i % 4];
      }
    }

    offset = cursor + payloadLen;

    if (opcode === 0x8) {
      messages.push({ type: 'close' });
    } else if (opcode === 0x9) {
      // Pong frame ante Ping
      messages.push({ type: 'ping', payload: rawPayload });
    } else if (opcode === 0x1) {
      messages.push({ type: 'text', text: rawPayload.toString('utf8') });
    }
  }

  return { messages, remaining: buffer.subarray(offset) };
}

function broadcastRoom(roomId, payloadObj, senderSocket = null) {
  const { set } = getRoomSockets(roomId);
  const frame = encodeWsFrame(JSON.stringify(payloadObj));
  for (const sock of set) {
    if (sock !== senderSocket && !sock.destroyed && sock.writable) {
      sock.write(frame);
    }
  }
}

server.on('upgrade', (req, socket) => {
  const urlObj = new URL(req.url, `http://${req.headers.host || 'localhost'}`);
const cleanPath = urlObj.pathname.replace(/\/+$/, '');
if (cleanPath !== '/ws') {
  socket.destroy();
  return;
}

  const key = req.headers['sec-websocket-key'];
  if (!key) {
    socket.destroy();
    return;
  }

  const acceptKey = crypto
    .createHash('sha1')
    .update(key + '258EAFA5-E914-47DA-95CA-C5AB0DC85B11')
    .digest('base64');

  socket.write([
    'HTTP/1.1 101 Switching Protocols',
    'Upgrade: websocket',
    'Connection: Upgrade',
    `Sec-WebSocket-Accept: ${acceptKey}`,
    '\r\n'
  ].join('\r\n'));

  let currentRoom = (urlObj.searchParams.get('room') || 'CAJA-01').trim().toUpperCase();
  let role = urlObj.searchParams.get('role') || 'pos';
  let rxBuffer = Buffer.alloc(0);

  const joinRoom = (nextRoom, nextRole) => {
    if (currentRoom && rooms.has(currentRoom)) {
      rooms.get(currentRoom).delete(socket);
    }
    currentRoom = String(nextRoom || 'CAJA-01').trim().toUpperCase();
    role = nextRole || role;
    const { set } = getRoomSockets(currentRoom);
    set.add(socket);

    const peers = Array.from(set).filter(s => s !== socket && !s.destroyed).length;
    socket.write(encodeWsFrame(JSON.stringify({
      event: 'room:joined',
      room: currentRoom,
      role,
      peersConnected: peers
    })));

    broadcastRoom(currentRoom, {
      event: 'peer:status',
      room: currentRoom,
      role,
      connected: true,
      peersConnected: set.size
    }, socket);
  };

  joinRoom(currentRoom, role);

  socket.on('data', (chunk) => {
    rxBuffer = Buffer.concat([rxBuffer, chunk]);
    const { messages, remaining } = decodeWsFrames(rxBuffer);
    rxBuffer = Buffer.from(remaining);

    for (const msg of messages) {
      if (msg.type === 'close') {
        socket.end();
        return;
      }
      if (msg.type === 'ping') {
        const pong = Buffer.alloc(2 + msg.payload.length);
        pong[0] = 0x8a;
        pong[1] = msg.payload.length;
        msg.payload.copy(pong, 2);
        socket.write(pong);
        continue;
      }
      if (msg.type === 'text') {
        try {
          const data = JSON.parse(msg.text);
          if (data.event === 'room:join') {
            joinRoom(data.room || currentRoom, data.role || role);
          } else if (data.event === 'remote:scan' && data.code) {
            // El teléfono envía el código escaneado -> llega a la computadora
            broadcastRoom(currentRoom, {
              event: 'remote:scan',
              room: currentRoom,
              code: String(data.code).trim(),
              at: new Date().toISOString()
            }, socket);
          } else if (data.event === 'remote:cart-sync') {
            // La PC devuelve al teléfono cómo va la orden y el total
            broadcastRoom(currentRoom, {
              event: 'remote:cart-sync',
              room: currentRoom,
              itemsCount: Number(data.itemsCount) || 0,
              total: Number(data.total) || 0,
              lastItemName: data.lastItemName || ''
            }, socket);
          }
        } catch (err) {
          console.warn('[WS Parse]', err.message);
        }
      }
    }
  });

const cleanup = () => {
  if (rooms.has(currentRoom)) {
    rooms.get(currentRoom).delete(socket);
    const remaining = rooms.get(currentRoom).size;
    broadcastRoom(currentRoom, {
      event: 'peer:status',
      room: currentRoom,
      role,
      connected: false,
      peersConnected: remaining
    }, socket);
  }
};

  socket.on('close', cleanup);
  socket.on('error', cleanup);
});

server.listen(PORT, HOST, () => {
  console.log(`[Monday-Caja API] Corriendo en http://${HOST}:${PORT}`);
});