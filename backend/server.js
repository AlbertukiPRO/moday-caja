const http = require('http');
const fs = require('fs');
const path = require('path');

const PORT = 4001;
const HOST = '127.0.0.1';
const DATA_DIR = path.join(__dirname, 'data');

const FILES = {
  catalogo: path.join(DATA_DIR, 'catalogo_products.json'),
  diccionario: path.join(DATA_DIR, 'diccionario_productos.json'),
  rawSearch: path.join(DATA_DIR, 'search.json'),
  proveedores: path.join(DATA_DIR, 'provedores.json'),
  ventas: path.join(DATA_DIR, 'ventas.json'),
  cortes: path.join(DATA_DIR, 'cortes.json')
};

const DEFAULT_PROVEEDORES = [
  { id: 'prov_1', name: 'FEMSA', visitDays: ['Lunes', 'Jueves'], phone: '', category: 'Bebidas' },
  { id: 'prov_2', name: 'Sabritas', visitDays: ['Martes', 'Viernes'], phone: '', category: 'Frituras' },
  { id: 'prov_3', name: 'Barcel', visitDays: ['Miércoles', 'Sábado'], phone: '', category: 'Frituras' },
  { id: 'prov_4', name: 'Bimbo', visitDays: ['Lunes', 'Miércoles', 'Viernes'], phone: '', category: 'Panadería' },
  { id: 'prov_5', name: 'Alpura', visitDays: ['Martes', 'Jueves', 'Sábado'], phone: '', category: 'Lácteos' },
  { id: 'prov_6', name: 'Grupo Lala', visitDays: ['Lunes', 'Jueves'], phone: '', category: 'Lácteos' },
  { id: 'prov_7', name: 'Abarrotes Mayorista', visitDays: ['Sábado'], phone: '', category: 'Abarrotes' }
];

if (!fs.existsSync(DATA_DIR)) {
  fs.mkdirSync(DATA_DIR, { recursive: true });
}

// Escritura atómica mediante archivo temporal + rename POSIX
function writeJsonAtomic(filePath, data) {
  const tmpFile = `${filePath}.${process.pid}.${Date.now()}.tmp`;
  fs.writeFileSync(tmpFile, JSON.stringify(data, null, 2), 'utf8');
  fs.renameSync(tmpFile, filePath);
}

function readJsonSafe(filePath, fallback = []) {
  try {
    if (!fs.existsSync(filePath)) {
      writeJsonAtomic(filePath, fallback);
      return fallback;
    }
    const raw = fs.readFileSync(filePath, 'utf8');
    return raw.trim() ? JSON.parse(raw) : fallback;
  } catch (err) {
    console.error(`[Error JSON] ${filePath}:`, err.message);
    return fallback;
  }
}

// Normalizador de texto ("pake taxo" -> "paketaxo", sin acentos ni símbolos)
function limpiarTexto(str = '') {
  return String(str)
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]/g, '');
}

function detectarProveedor(brand = '', name = '') {
  const b = `${brand} ${name}`.toLowerCase();
  if (b.includes('coca') || b.includes('santa clara') || b.includes('topo chico') || b.includes('ciel') || b.includes('del valle') || b.includes('sidral') || b.includes('femsa')) return 'FEMSA';
  if (b.includes('barcel') || b.includes('takis') || b.includes('runners') || b.includes('chipotles') || b.includes('big mix')) return 'Barcel';
  if (b.includes('sabritas') || b.includes('paketaxo') || b.includes('doritos') || b.includes('cheetos') || b.includes('chetos') || b.includes('ruffles') || b.includes('crujitos') || b.includes('rancheritos') || b.includes('tostitos') || b.includes('fritos') || b.includes('gamesa')) return 'Sabritas';
  if (b.includes('bimbo') || b.includes('marinela') || b.includes('oroweat') || b.includes('tia rosa') || b.includes('tía rosa') || b.includes('sanissimo') || b.includes('lara')) return 'Bimbo';
  if (b.includes('alpura')) return 'Alpura';
  if (b.includes('lala') || b.includes('nutri')) return 'Grupo Lala';
  if (b.includes('nescaf') || b.includes('nestl')) return 'Nestlé';
  return 'Abarrotes Mayorista';
}

function detectarCategoria(cat = '', name = '') {
  const t = `${cat} ${name}`.toLowerCase();
  if (t.includes('fritura') || t.includes('botana') || t.includes('paketaxo') || t.includes('chips') || t.includes('papas') || t.includes('cheetos') || t.includes('doritos') || t.includes('takis') || t.includes('ruffles') || t.includes('snack') || t.includes('cracker')) return 'Frituras';
  if (t.includes('cola') || t.includes('bebida') || t.includes('refresco') || t.includes('agua') || t.includes('mineral') || t.includes('jugo') || t.includes('energy') || t.includes('soda')) return 'Bebidas';
  if (t.includes('milk') || t.includes('leche') || t.includes('yogurt') || t.includes('oikos') || t.includes('crema') || t.includes('queso') || t.includes('dairies') || t.includes('lacteo') || t.includes('lácteo')) return 'Lácteos';
  if (t.includes('bread') || t.includes('pan') || t.includes('tostad') || t.includes('galleta') || t.includes('cake') || t.includes('biscuit') || t.includes('pastel')) return 'Panadería';
  return 'Abarrotes';
}

// Redondea precios a múltiplos de $0.50 MXN y estima un costo base (~80% del precio)
function calcularPreciosSugeridos(precioBruto) {
  const p = Number(precioBruto) || 0;
  if (p <= 0) return { suggestedPrice: 0, suggestedCost: 0 };
  const suggestedPrice = Math.round(p * 2) / 2;
  const suggestedCost = Number((suggestedPrice * 0.80).toFixed(2));
  return { suggestedPrice, suggestedCost };
}

function normalizarRawOFF(p) {
  const brand = (p.brands || 'Genérico').split(',')[0].trim();
  let name = (p.product_name || '').trim();
  if (!name) name = `${brand} Producto`;
  if (name.toLowerCase().includes('krydder')) name = 'Tajín Chile en Polvo Clásico';

  return {
    barcode: String(p.code || '').trim(),
    name,
    brand,
    category: detectarCategoria(p.categories, name),
    provider: detectarProveedor(brand, name),
    image: p.image_front_small_url || p.image_url || '',
    suggestedCost: Number(p.suggestedCost) || 0,
    suggestedPrice: Number(p.suggestedPrice) || 0,
    priceSource: p.priceSource || 'sin_precio'
  };
}

// Estado en memoria RAM
const metadataByBarcode = new Map();
let catalogo = [];
let diccionario = [];
let proveedores = [];
let ventas = [];
let cortes = [];

function guardarEnDiccionarioMemoriaYDisco(itemsNuevos = []) {
  let modificado = false;
  for (const item of itemsNuevos) {
    if (!item || !item.barcode) continue;
    const code = String(item.barcode).trim();
    const existente = metadataByBarcode.get(code);

    // Actualizar si no existía o si el existente no tenía precio y el nuevo sí
    if (!existente || (!existente.suggestedPrice && item.suggestedPrice > 0)) {
      const fusionado = {
        ...existente,
        ...item,
        barcode: code,
        image: item.image || (existente ? existente.image : '')
      };
      metadataByBarcode.set(code, fusionado);

      const idx = diccionario.findIndex(d => String(d.barcode).trim() === code);
      if (idx >= 0) {
        diccionario[idx] = fusionado;
      } else {
        diccionario.push(fusionado);
      }
      modificado = true;
    }
  }

  if (modificado) {
    writeJsonAtomic(FILES.diccionario, diccionario);
  }
}

function inicializarDatos() {
  metadataByBarcode.clear();
  catalogo = readJsonSafe(FILES.catalogo, []);
  diccionario = readJsonSafe(FILES.diccionario, []);
  proveedores = readJsonSafe(FILES.proveedores, DEFAULT_PROVEEDORES);
  ventas = readJsonSafe(FILES.ventas, []);
  cortes = readJsonSafe(FILES.cortes, []);

  // 1. Cargar search.json crudo de Open Food Facts si fue subido a data/
  if (fs.existsSync(FILES.rawSearch)) {
    const raw = readJsonSafe(FILES.rawSearch, { products: [] });
    for (const p of (raw.products || [])) {
      if (!p.code) continue;
      const norm = normalizarRawOFF(p);
      metadataByBarcode.set(norm.barcode, norm);
    }
  }

  // 2. Sobrescribir con diccionario_productos.json (incluye precios ya aprendidos)
  for (const item of diccionario) {
    if (item.barcode) {
      metadataByBarcode.set(String(item.barcode).trim(), item);
    }
  }

  // 3. Sobrescribir con catalogo_products.json (precios reales vigentes de tu tienda)
  for (const prod of catalogo) {
    if (prod.barcode) {
      const code = String(prod.barcode).trim();
      metadataByBarcode.set(code, {
        barcode: code,
        name: prod.name,
        brand: prod.brand || 'Genérico',
        category: prod.category || 'Abarrotes',
        provider: prod.provider || detectarProveedor(prod.brand, prod.name),
        image: prod.image || '',
        suggestedCost: Number(prod.cost) || 0,
        suggestedPrice: Number(prod.price) || 0,
        priceSource: 'catalogo_tienda',
        inCatalog: true,
        currentStock: Number(prod.stock) || 0
      });
    }
  }

  console.log(`[Monday-Caja API] RAM inicializada: ${metadataByBarcode.size} metadatos | ${catalogo.length} en catálogo activo.`);
}

inicializarDatos();

// ============================================================================
// CONECTORES EXTERNOS (PRECIOS MXN + OPEN FOOD FACTS + OPEN PRICES)
// ============================================================================

// Fuente 1: Catálogo público VTEX México (trae EAN 750..., nombre en español, foto y precio en MXN)
async function consultarCatalogoConPrecioMX(terminoOCodigo) {
  try {
    const q = encodeURIComponent(String(terminoOCodigo).trim());
    const url = `https://www.chedraui.com.mx/api/catalog_system/pub/products/search/?ft=${q}&_from=0&_to=7`;

    const res = await fetch(url, {
      headers: {
        'User-Agent': 'Mozilla/5.0 (compatible; MondayCajaPOS/1.0; +https://monday-caja.com.mx)',
        'Accept': 'application/json'
      },
      signal: AbortSignal.timeout(4000)
    });

    if (!res.ok) return [];
    const data = await res.json();
    if (!Array.isArray(data)) return [];

    const resultados = [];
    for (const prod of data) {
      const sku = Array.isArray(prod.items) ? prod.items[0] : null;
      if (!sku) continue;

      const barcode = String(sku.ean || sku.itemId || '').trim();
      const seller = Array.isArray(sku.sellers) ? sku.sellers[0] : null;
      const offer = seller && seller.commertialOffer ? seller.commertialOffer : {};
      const rawPrice = Number(offer.Price) > 0 ? Number(offer.Price) : Number(offer.ListPrice) || 0;
      const { suggestedPrice, suggestedCost } = calcularPreciosSugeridos(rawPrice);

      const image = (Array.isArray(sku.images) && sku.images[0] && sku.images[0].imageUrl) || '';
      const brand = String(prod.brand || 'Genérico').trim();
      const name = String(prod.productName || sku.nameComplete || '').trim();
      const categoriesStr = Array.isArray(prod.categories) ? prod.categories.join(' ') : '';

      if (!name || !barcode) continue;

      resultados.push({
        barcode,
        name,
        brand,
        category: detectarCategoria(categoriesStr, name),
        provider: detectarProveedor(brand, name),
        image,
        suggestedCost,
        suggestedPrice,
        priceSource: suggestedPrice > 0 ? 'referencia_super_mx' : 'sin_precio'
      });
    }

    return resultados;
  } catch (err) {
    console.warn(`[Precio MX] Falló consulta para "${terminoOCodigo}":`, err.message);
    return [];
  }
}

// Fuente 2: Open Prices API oficial (precios comunitarios en MXN por código)
async function consultarOpenPricesMXN(barcode) {
  try {
    const url = `https://prices.openfoodfacts.org/api/v1/prices?product_code=${encodeURIComponent(barcode)}&currency=MXN&size=3`;
    const res = await fetch(url, {
      headers: { 'User-Agent': 'MondayCajaPOS/1.0 (https://monday-caja.com.mx)' },
      signal: AbortSignal.timeout(3000)
    });
    if (!res.ok) return 0;
    const data = await res.json();
    if (Array.isArray(data.items) && data.items.length > 0) {
      return Number(data.items[0].price) || 0;
    }
    return 0;
  } catch {
    return 0;
  }
}

// Fuente 3: Open Food Facts México por código de barras
async function consultarOpenFoodFactsCodigo(barcode) {
  try {
    const url = `https://mx.openfoodfacts.org/api/v2/product/${encodeURIComponent(barcode)}.json?fields=code,product_name,brands,categories,image_front_small_url`;
    const res = await fetch(url, {
      headers: { 'User-Agent': 'MondayCajaPOS/1.0 (https://monday-caja.com.mx)' },
      signal: AbortSignal.timeout(3500)
    });
    if (!res.ok) return null;
    const data = await res.json();
    if (data.status !== 1 || !data.product) return null;

    const item = normalizarRawOFF({ ...data.product, code: barcode });
    const precioComunidad = await consultarOpenPricesMXN(barcode);
    if (precioComunidad > 0) {
      const { suggestedPrice, suggestedCost } = calcularPreciosSugeridos(precioComunidad);
      item.suggestedPrice = suggestedPrice;
      item.suggestedCost = suggestedCost;
      item.priceSource = 'open_prices_mx';
    }
    return item;
  } catch (err) {
    console.warn(`[OFF Código] Falló para ${barcode}:`, err.message);
    return null;
  }
}

// Fuente 4: Open Food Facts México por texto libre (respaldo si VTEX no devuelve nada)
async function consultarOpenFoodFactsTexto(query) {
  try {
    const url = `https://mx.openfoodfacts.org/cgi/search.pl?search_terms=${encodeURIComponent(query)}&search_simple=1&action=process&json=1&page_size=6&fields=code,product_name,brands,categories,image_front_small_url`;
    const res = await fetch(url, {
      headers: { 'User-Agent': 'MondayCajaPOS/1.0 (https://monday-caja.com.mx)' },
      signal: AbortSignal.timeout(3500)
    });
    if (!res.ok) return [];
    const data = await res.json();
    return (data.products || [])
      .filter(p => p.code && p.product_name)
      .map(p => normalizarRawOFF(p));
  } catch {
    return [];
  }
}

// ============================================================================
// UTILIDADES HTTP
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
      if (body.length > 3e6) req.destroy();
    });
    req.on('end', () => {
      try {
        resolve(body ? JSON.parse(body) : {});
      } catch (err) {
        reject(err);
      }
    });
  });
}

// ============================================================================
// SERVIDOR HTTP REST (PUERTO 4001)
// ============================================================================

const server = http.createServer(async (req, res) => {
  if (req.method === 'OPTIONS') return sendJson(res, 204, {});

  const parsedUrl = new URL(req.url, `http://${req.headers.host || 'localhost'}`);
  const pathname = parsedUrl.pathname;

  try {
    // 0. Healthcheck
    if (req.method === 'GET' && pathname === '/api/health') {
      return sendJson(res, 200, {
        ok: true,
        service: 'monday-caja-api',
        port: PORT,
        indexedMetadata: metadataByBarcode.size,
        catalogCount: catalogo.length,
        salesCount: ventas.length
      });
    }

    // 1. GET /api/metadata/barcode/:code -> Escaneo de código con precio MXN
    if (req.method === 'GET' && pathname.startsWith('/api/metadata/barcode/')) {
      const code = decodeURIComponent(pathname.replace('/api/metadata/barcode/', '')).trim();
      if (!code) return sendJson(res, 400, { ok: false, error: 'Código vacío' });

      const local = metadataByBarcode.get(code);
      // Si ya existe en local y YA tiene precio sugerido o está en el catálogo de la tienda, responde en <2ms
      if (local && (local.suggestedPrice > 0 || local.inCatalog)) {
        return sendJson(res, 200, { ok: true, source: local.priceSource || 'local', item: local });
      }

      // Buscar en catálogo con precios MXN (ej. Chedraui VTEX)
      const listaConPrecio = await consultarCatalogoConPrecioMX(code);
      const matchExacto = listaConPrecio.find(p => p.barcode === code) || listaConPrecio[0];

      if (matchExacto) {
        const enriquecido = {
          ...local,
          ...matchExacto,
          barcode: code,
          image: matchExacto.image || (local ? local.image : '')
        };
        guardarEnDiccionarioMemoriaYDisco([enriquecido]);
        return sendJson(res, 200, { ok: true, source: 'referencia_super_mx', item: enriquecido });
      }

      // Fallback a Open Food Facts + Open Prices
      const offItem = await consultarOpenFoodFactsCodigo(code);
      if (offItem) {
        guardarEnDiccionarioMemoriaYDisco([offItem]);
        return sendJson(res, 200, { ok: true, source: offItem.priceSource || 'openfoodfacts', item: offItem });
      }

      // Si estaba en local aunque sin precio (por ejemplo en search.json), devolver eso
      if (local) {
        return sendJson(res, 200, { ok: true, source: 'local_sin_precio', item: local });
      }

      return sendJson(res, 404, {
        ok: false,
        error: 'Producto no encontrado. Captúralo manualmente y se guardará en tu diccionario.'
      });
    }

    // 2. GET /api/metadata/suggest?q=texto -> Autocompletado tolerante ("pake taxo" -> "Paketaxo" + precios MXN)
    if (req.method === 'GET' && pathname === '/api/metadata/suggest') {
      const rawQ = (parsedUrl.searchParams.get('q') || '').trim();
      if (rawQ.length < 2) return sendJson(res, 200, { ok: true, results: [] });

      const qCompacto = limpiarTexto(rawQ);
      const results = [];
      const seenCodes = new Set();

      // A) Buscar primero en memoria RAM local
      for (const item of metadataByBarcode.values()) {
        const target = limpiarTexto(`${item.name} ${item.brand} ${item.barcode}`);
        if (target.includes(qCompacto)) {
          results.push(item);
          seenCodes.add(item.barcode);
          if (results.length >= 10) break;
        }
      }

      // B) Si hay menos de 3 resultados con precio y escribió >= 3 caracteres, consultar precios MXN en vivo
      const conPrecioLocal = results.filter(r => r.suggestedPrice > 0).length;
      if (conPrecioLocal < 3 && rawQ.length >= 3) {
        let remotos = await consultarCatalogoConPrecioMX(rawQ);

        // Si escribió separado ("pake taxo") y no trajo resultados, reintentar unido ("paketaxo")
        if (!remotos.length && rawQ.includes(' ')) {
          remotos = await consultarCatalogoConPrecioMX(rawQ.replace(/\s+/g, ''));
        }

        // Si aún está vacío, caer a Open Food Facts por texto
        if (!remotos.length && rawQ.length >= 4) {
          remotos = await consultarOpenFoodFactsTexto(rawQ);
          if (!remotos.length && rawQ.includes(' ')) {
            remotos = await consultarOpenFoodFactsTexto(rawQ.replace(/\s+/g, ''));
          }
        }

        if (remotos.length) {
          guardarEnDiccionarioMemoriaYDisco(remotos);
          for (const rem of remotos) {
            if (!seenCodes.has(rem.barcode)) {
              results.push(rem);
              seenCodes.add(rem.barcode);
            } else {
              // Si ya estaba en results pero sin precio, actualizarle el precio recién obtenido
              const idx = results.findIndex(r => r.barcode === rem.barcode);
              if (idx >= 0 && !results[idx].suggestedPrice && rem.suggestedPrice > 0) {
                results[idx] = { ...results[idx], ...rem };
              }
            }
          }
        }
      }

      // Ordenar priorizando los que ya están en tu tienda y los que sí tienen precio en MXN
      results.sort((a, b) => {
        if (Boolean(b.inCatalog) !== Boolean(a.inCatalog)) return b.inCatalog ? 1 : -1;
        return (Number(b.suggestedPrice) || 0) - (Number(a.suggestedPrice) || 0);
      });

      return sendJson(res, 200, { ok: true, results: results.slice(0, 12) });
    }

    // 3. GET /api/products -> Catálogo activo de la tienda
    if (req.method === 'GET' && pathname === '/api/products') {
      return sendJson(res, 200, { ok: true, products: catalogo });
    }

    // 4. POST /api/products -> Alta o actualización de mercancía en inventario
    if (req.method === 'POST' && pathname === '/api/products') {
      const body = await parseBody(req);
      const barcode = String(body.barcode || `INT-${Date.now()}`).trim();
      const name = String(body.name || '').trim();
      const price = Number(body.price) || 0;

      if (!name || price <= 0) {
        return sendJson(res, 400, { ok: false, error: 'Nombre y precio mayor a $0 son obligatorios.' });
      }

      const brand = String(body.brand || 'Genérico').trim();
      const nuevo = {
        id: body.id || `prod_${Date.now()}`,
        barcode,
        name,
        brand,
        category: String(body.category || detectarCategoria('', name)).trim(),
        provider: String(body.provider || detectarProveedor(brand, name)).trim(),
        cost: Number(body.cost) >= 0 ? Number(body.cost) : Number((price * 0.80).toFixed(2)),
        price,
        stock: Number(body.stock) || 0,
        minStock: Number(body.minStock) || 5,
        image: String(body.image || '').trim(),
        tags: Array.isArray(body.tags) ? body.tags : [],
        updatedAt: new Date().toISOString()
      };

      const idx = catalogo.findIndex(p => String(p.barcode).trim() === barcode || p.id === nuevo.id);
      if (idx >= 0) {
        // Si es reabastecimiento (addStock: true), suma al stock existente; si no, reemplaza
        const stockFinal = body.addStock
          ? (Number(catalogo[idx].stock) || 0) + nuevo.stock
          : nuevo.stock;
        catalogo[idx] = { ...catalogo[idx], ...nuevo, id: catalogo[idx].id, stock: stockFinal };
      } else {
        catalogo.unshift(nuevo);
      }

      writeJsonAtomic(FILES.catalogo, catalogo);

      const guardado = idx >= 0 ? catalogo[idx] : nuevo;
      guardarEnDiccionarioMemoriaYDisco([{
        barcode,
        name: guardado.name,
        brand: guardado.brand,
        category: guardado.category,
        provider: guardado.provider,
        image: guardado.image,
        suggestedCost: guardado.cost,
        suggestedPrice: guardado.price,
        priceSource: 'catalogo_tienda',
        inCatalog: true,
        currentStock: guardado.stock
      }]);

      return sendJson(res, 201, { ok: true, product: guardado });
    }

    // 5. DELETE /api/products/:barcode -> Eliminar producto del catálogo
    if (req.method === 'DELETE' && pathname.startsWith('/api/products/')) {
      const target = decodeURIComponent(pathname.replace('/api/products/', '')).trim();
      const prevLen = catalogo.length;
      catalogo = catalogo.filter(p => String(p.barcode) !== target && String(p.id) !== target);
      if (catalogo.length === prevLen) {
        return sendJson(res, 404, { ok: false, error: 'Producto no encontrado en catálogo' });
      }
      writeJsonAtomic(FILES.catalogo, catalogo);
      return sendJson(res, 200, { ok: true });
    }

    // 6. GET & POST /api/sales -> Registrar venta y descontar stock automáticamente
    if (req.method === 'GET' && pathname === '/api/sales') {
      return sendJson(res, 200, { ok: true, sales: ventas });
    }

    if (req.method === 'POST' && pathname === '/api/sales') {
      const body = await parseBody(req);
      const items = Array.isArray(body.items) ? body.items : [];
      if (!items.length) {
        return sendJson(res, 400, { ok: false, error: 'La venta no contiene productos.' });
      }

      const total = Number(body.total) || items.reduce((acc, it) => acc + (Number(it.price) * Number(it.qty || 1)), 0);
      const paid = Number(body.paid) >= total ? Number(body.paid) : total;
      const change = Number((paid - total).toFixed(2));

      const venta = {
        id: body.id || `TKT-${Date.now()}`,
        createdAt: new Date().toISOString(),
        items,
        total: Number(total.toFixed(2)),
        paid,
        change,
        paymentMethod: body.paymentMethod || 'Efectivo'
      };

      // Descontar inventario en catalogo_products.json
      let stockModificado = false;
      for (const item of items) {
        const idx = catalogo.findIndex(
          p => (item.barcode && String(p.barcode) === String(item.barcode)) || (item.id && p.id === item.id)
        );
        if (idx >= 0) {
          const qty = Number(item.qty || item.quantity || 1);
          catalogo[idx].stock = Math.max(0, (Number(catalogo[idx].stock) || 0) - qty);
          stockModificado = true;

          const meta = metadataByBarcode.get(String(catalogo[idx].barcode));
          if (meta) meta.currentStock = catalogo[idx].stock;
        }
      }

      if (stockModificado) writeJsonAtomic(FILES.catalogo, catalogo);
      ventas.unshift(venta);
      writeJsonAtomic(FILES.ventas, ventas);

      return sendJson(res, 201, { ok: true, sale: venta });
    }

    // 7. GET /api/providers & Sugerencia de compra según promedio de ventas en N días
    if (req.method === 'GET' && pathname === '/api/providers') {
      const days = Math.max(1, Number(parsedUrl.searchParams.get('days')) || 7);
      const cutoff = Date.now() - days * 24 * 60 * 60 * 1000;

      // Contar unidades vendidas por código/id en el lapso elegido
      const vendidosPorCodigo = new Map();
      for (const v of ventas) {
        const fechaVenta = new Date(v.createdAt || v.date || Date.now()).getTime();
        if (fechaVenta < cutoff) continue;
        for (const it of (v.items || [])) {
          const key = String(it.barcode || it.id || it.name);
          const qty = Number(it.qty || it.quantity || 1);
          vendidosPorCodigo.set(key, (vendidosPorCodigo.get(key) || 0) + qty);
        }
      }

      const sugerenciasCompra = [];
      for (const prod of catalogo) {
        const vendidos = vendidosPorCodigo.get(String(prod.barcode)) || vendidosPorCodigo.get(String(prod.id)) || 0;
        const promedioDiario = vendidos / days;
        // Meta: cubrir al menos 7 días de venta promedio o el stock mínimo configurado
        const stockObjetivo = Math.max(Number(prod.minStock) || 5, Math.ceil(promedioDiario * 7));

        if (Number(prod.stock) <= Number(prod.minStock) || Number(prod.stock) < stockObjetivo) {
          const pedir = Math.max(1, stockObjetivo - Number(prod.stock));
          sugerenciasCompra.push({
            barcode: prod.barcode,
            name: prod.name,
            provider: prod.provider || 'Abarrotes Mayorista',
            currentStock: prod.stock,
            soldInPeriod: vendidos,
            dailyAvg: Number(promedioDiario.toFixed(2)),
            suggestedOrderQty: pedir,
            estimatedCost: Number((pedir * (Number(prod.cost) || 0)).toFixed(2))
          });
        }
      }

      return sendJson(res, 200, {
        ok: true,
        daysAnalyzed: days,
        providers: proveedores,
        restockSuggestions: sugerenciasCompra
      });
    }

    // 8. GET & POST /api/cortes -> Cortes de caja
    if (req.method === 'GET' && pathname === '/api/cortes') {
      return sendJson(res, 200, { ok: true, cortes });
    }

    if (req.method === 'POST' && pathname === '/api/cortes') {
      const body = await parseBody(req);
      const corte = {
        id: `CORTE-${Date.now()}`,
        createdAt: new Date().toISOString(),
        expectedCash: Number(body.expectedCash) || 0,
        countedCash: Number(body.countedCash) || 0,
        difference: Number(((Number(body.countedCash) || 0) - (Number(body.expectedCash) || 0)).toFixed(2)),
        totalSalesCount: Number(body.totalSalesCount) || 0,
        notes: String(body.notes || '').trim()
      };
      cortes.unshift(corte);
      writeJsonAtomic(FILES.cortes, cortes);
      return sendJson(res, 201, { ok: true, corte });
    }

    return sendJson(res, 404, { ok: false, error: `Ruta no encontrada: ${pathname}` });
  } catch (err) {
    console.error('[API Error 500]:', err);
    return sendJson(res, 500, { ok: false, error: 'Error interno del servidor: ' + err.message });
  }
});

server.listen(PORT, HOST, () => {
  console.log(`[Monday-Caja API] Corriendo en http://${HOST}:${PORT}`);
});