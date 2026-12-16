/* ========================================================================
   DATOS SEMILLA PARA ARCHIVOS JSON (CATÁLOGO, DICCIONARIO, PROVEEDORES, VENTAS)
   ======================================================================== */
const SEED_DB = {
  provedores: [
    { id: 'sup-femsa', nombre: 'Coca-Cola FEMSA', contacto: 'Preventa Carlos • 246-412-8891', diasVisita: [1, 3, 5] },
    { id: 'sup-barcel', nombre: 'Barcel', contacto: 'Ruta 14 Jorge • 246-391-2214', diasVisita: [2, 5] },
    { id: 'sup-sabritas', nombre: 'Sabritas Pepsico', contacto: 'Miguel Ruta 8 • 246-882-0933', diasVisita: [1, 4] },
    { id: 'sup-alpura', nombre: 'Alpura Lácteos', contacto: 'Reparto Frío • 246-771-3301', diasVisita: [1, 2, 3, 4, 5, 6] },
    { id: 'sup-bimbo', nombre: 'Grupo Bimbo', contacto: 'Ruta Panadería • 246-612-9940', diasVisita: [1, 3, 6] }
  ],
  catalogo_products: [
    {
      id: 'p-1', codigo: '7501011115613', nombre: 'Cheetos Torciditos 52g', categoria: 'Frituras',
      proveedorId: 'sup-barcel', proveedorNombre: 'Barcel', precio: 18.00, costo: 13.50,
      stock: 6, stockMin: 8, imagen: '🧀', etiquetas: ['Best Seller'], caducidad: '2027-03-18'
    },
    {
      id: 'p-2', codigo: '7501011131064', nombre: 'Doritos Nacho 62g', categoria: 'Frituras',
      proveedorId: 'sup-sabritas', proveedorNombre: 'Sabritas Pepsico', precio: 20.00, costo: 15.00,
      stock: 18, stockMin: 6, imagen: '🔺', etiquetas: ['Best Seller'], caducidad: '2027-04-10'
    },
    {
      id: 'p-3', codigo: '7501055300075', nombre: 'Coca-Cola Original 600ml', categoria: 'Bebidas',
      proveedorId: 'sup-femsa', proveedorNombre: 'Coca-Cola FEMSA', precio: 19.50, costo: 14.50,
      stock: 8, stockMin: 12, imagen: '🥤', etiquetas: ['Best Seller'], caducidad: '2027-06-20'
    },
    {
      id: 'p-4', codigo: '7501055310883', nombre: 'Agua Ciel Purificada 1L', categoria: 'Bebidas',
      proveedorId: 'sup-femsa', proveedorNombre: 'Coca-Cola FEMSA', precio: 14.00, costo: 9.00,
      stock: 24, stockMin: 8, imagen: '💧', etiquetas: [], caducidad: '2027-11-01'
    },
    {
      id: 'p-5', codigo: '7501055900039', nombre: 'Leche Alpura Clásica 1L', categoria: 'Lácteos',
      proveedorId: 'sup-alpura', proveedorNombre: 'Alpura Lácteos', precio: 28.50, costo: 23.00,
      stock: 5, stockMin: 8, imagen: '🥛', etiquetas: ['Caduca Pronto'], caducidad: '2026-12-22'
    },
    {
      id: 'p-6', codigo: '7501000111459', nombre: 'Pan Blanco Grande Bimbo 680g', categoria: 'Panadería',
      proveedorId: 'sup-bimbo', proveedorNombre: 'Grupo Bimbo', precio: 48.00, costo: 39.50,
      stock: 4, stockMin: 6, imagen: '🍞', etiquetas: ['Caduca Pronto'], caducidad: '2026-12-20'
    },
    {
      id: 'p-7', codigo: '7501011167650', nombre: 'Takis Fuego 56g', categoria: 'Frituras',
      proveedorId: 'sup-barcel', proveedorNombre: 'Barcel', precio: 19.00, costo: 14.00,
      stock: 14, stockMin: 6, imagen: '🌶️', etiquetas: ['Nuevo'], caducidad: '2027-05-12'
    },
    {
      id: 'p-8', codigo: '7501055302925', nombre: 'Sprite Lima-Limón 600ml', categoria: 'Bebidas',
      proveedorId: 'sup-femsa', proveedorNombre: 'Coca-Cola FEMSA', precio: 18.50, costo: 13.80,
      stock: 15, stockMin: 6, imagen: '🟢', etiquetas: [], caducidad: '2027-07-01'
    }
  ],
  diccionario_productos: [
    { codigo: '7501011115613', nombre: 'Cheetos Torciditos 52g', categoria: 'Frituras', precio: 18.00, costo: 13.50, proveedorNombre: 'Barcel', imagen: '🧀' },
    { codigo: '7501011131064', nombre: 'Doritos Nacho 62g', categoria: 'Frituras', precio: 20.00, costo: 15.00, proveedorNombre: 'Sabritas Pepsico', imagen: '🔺' },
    { codigo: '7501055300075', nombre: 'Coca-Cola Original 600ml', categoria: 'Bebidas', precio: 19.50, costo: 14.50, proveedorNombre: 'Coca-Cola FEMSA', imagen: '🥤' },
    { codigo: '7501055900039', nombre: 'Leche Alpura Clásica 1L', categoria: 'Lácteos', precio: 28.50, costo: 23.00, proveedorNombre: 'Alpura Lácteos', imagen: '🥛' },
    { codigo: '7501000111459', nombre: 'Pan Blanco Grande Bimbo 680g', categoria: 'Panadería', precio: 48.00, costo: 39.50, proveedorNombre: 'Grupo Bimbo', imagen: '🍞' },
    { codigo: '7501000111206', nombre: 'Gansito Marinela 50g', categoria: 'Panadería', precio: 17.50, costo: 12.80, proveedorNombre: 'Grupo Bimbo', imagen: '🧁' },
    { codigo: '7501011167650', nombre: 'Takis Fuego 56g', categoria: 'Frituras', precio: 19.00, costo: 14.00, proveedorNombre: 'Barcel', imagen: '🌶️' },
    { codigo: '7501000265114', nombre: 'Café Nescafé Clásico 120g', categoria: 'Abarrotes', precio: 74.00, costo: 59.00, proveedorNombre: 'Coca-Cola FEMSA', imagen: '☕' },
    { codigo: '7501055901425', nombre: 'Crema Alpura Ácida 450ml', categoria: 'Lácteos', precio: 36.00, costo: 28.50, proveedorNombre: 'Alpura Lácteos', imagen: '🥣' }
  ],
  ventas: (function buildSeedSales() {
    const now = Date.now();
    const d = 86400000;
    return [
      {
        folio: 'V-1001', fecha: new Date(now - 5 * d).toISOString(), metodoPago: 'Efectivo',
        total: 169.50, recibido: 200, cambio: 30.50, enCorte: true,
        items: [
          { id: 'p-1', codigo: '7501011115613', nombre: 'Cheetos Torciditos 52g', precio: 18, cantidad: 5, subtotal: 90 },
          { id: 'p-3', codigo: '7501055300075', nombre: 'Coca-Cola Original 600ml', precio: 19.5, cantidad: 3, subtotal: 58.5 },
          { id: 'p-4', codigo: '7501055310883', nombre: 'Agua Ciel Purificada 1L', precio: 14, cantidad: 1.5, subtotal: 21 }
        ]
      },
      {
        folio: 'V-1002', fecha: new Date(now - 3 * d).toISOString(), metodoPago: 'Efectivo',
        total: 264.00, recibido: 300, cambio: 36.00, enCorte: true,
        items: [
          { id: 'p-1', codigo: '7501011115613', nombre: 'Cheetos Torciditos 52g', precio: 18, cantidad: 5, subtotal: 90 },
          { id: 'p-3', codigo: '7501055300075', nombre: 'Coca-Cola Original 600ml', precio: 19.5, cantidad: 6, subtotal: 117 },
          { id: 'p-5', codigo: '7501055900039', nombre: 'Leche Alpura Clásica 1L', precio: 28.5, cantidad: 2, subtotal: 57 }
        ]
      },
      {
        folio: 'V-1003', fecha: new Date(now - 1 * d).toISOString(), metodoPago: 'Efectivo',
        total: 225.00, recibido: 250, cambio: 25.00, enCorte: true,
        items: [
          { id: 'p-6', codigo: '7501000111459', nombre: 'Pan Blanco Grande Bimbo 680g', precio: 48, cantidad: 2, subtotal: 96 },
          { id: 'p-1', codigo: '7501011115613', nombre: 'Cheetos Torciditos 52g', precio: 18, cantidad: 4, subtotal: 72 },
          { id: 'p-5', codigo: '7501055900039', nombre: 'Leche Alpura Clásica 1L', precio: 28.5, cantidad: 2, subtotal: 57 }
        ]
      },
      {
        folio: 'V-1004', fecha: new Date(now - 3200000).toISOString(), metodoPago: 'Efectivo',
        total: 95.00, recibido: 100, cambio: 5.00, enCorte: false,
        items: [
          { id: 'p-1', codigo: '7501011115613', nombre: 'Cheetos Torciditos 52g', precio: 18, cantidad: 2, subtotal: 36 },
          { id: 'p-3', codigo: '7501055300075', nombre: 'Coca-Cola Original 600ml', precio: 19.5, cantidad: 2, subtotal: 39 },
          { id: 'p-2', codigo: '7501011131064', nombre: 'Doritos Nacho 62g', precio: 20, cantidad: 1, subtotal: 20 }
        ]
      }
    ];
  })(),
  cortes: [
    {
      folioCorte: 'CORTE-100',
      fecha: new Date(Date.now() - 86400000).toISOString(),
      notas: 'Turno Vespertino • Caja #01',
      ticketsCerrados: 3,
      fondoInicial: 500,
      ventasEfectivo: 658.50,
      ventasTarjeta: 0,
      totalVentas: 658.50,
      efectivoEsperado: 1158.50,
      efectivoContado: 1158.50,
      diferencia: 0
    }
  ]
};
