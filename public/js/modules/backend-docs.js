/* ========================================================================
   MÓDULO 5: ESTRUCTURAS JSON & GUÍA BACKEND EC2 RED HAT (`BackendDocs`)
   ======================================================================== */
const BackendDocs = {
  activeTab: 'catalogo_products.json',

  init() {
    document.getElementById('api-endpoint-field').value = StorageAPI.baseUrl;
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

  copyActiveContent() {
    const txt = document.getElementById('backend-code-display').textContent;
    const ta = document.createElement('textarea');
    ta.value = txt;
    document.body.appendChild(ta);
    ta.select();
    document.execCommand('copy');
    ta.remove();
    UI.toast('Contenido copiado al portapapeles');
  },

  async saveEndpoint() {
    const url = document.getElementById('api-endpoint-field').value.trim() || '/api';
    StorageAPI.baseUrl = url;
    localStorage.setItem('monday_api_endpoint', url);
    await StorageAPI.sync('productos', 'GET');
    UI.toast(`Endpoint configurado: ${url}`);
  },

  resetDemo() {
    Object.values(StorageAPI.keys).forEach(k => localStorage.removeItem(k));
    App.init();
    UI.toast('Datos demo restaurados en todos los archivos JSON');
  },

  getRhelGuideCode() {
        return `/* ============================================================================
   ARQUITECTURA DE PRODUCCIÓN — MONDAY CAJA (moday-caja.com.mx)
   Servidor: AWS EC2 Red Hat Enterprise Linux 9 (RHEL 9)
   Stack: Nginx (Reverse Proxy + SSL Let's Encrypt) + Node.js 20 LTS + JSON Mutex
   ============================================================================ */

/* ----------------------------------------------------------------------------
   1. BACKEND NODE.JS ROBUSTO (/opt/moday-caja/server.js)
   Incluye cola Mutex por archivo, escritura atómica (.tmp -> rename POSIX)
   y respaldos rotativos diarios para evitar pérdida o corrupción de JSON.
   ---------------------------------------------------------------------------- */
const express = require('express');
const fs = require('fs/promises');
const path = require('path');

const app = express();
app.use(express.json({ limit: '5mb' }));

const DATA_DIR = path.join(__dirname, 'data');
const BACKUP_DIR = path.join(__dirname, 'backups');

const JSON_MAP = {
  productos: 'catalogo_products.json',
  diccionario: 'diccionario_productos.json',
  proveedores: 'provedores.json',
  ventas: 'ventas.json',
  cortes: 'cortes.json'
};

// Cola Mutex por archivo para serializar escrituras concurrentes de múltiples cajas
const mutexQueues = {};

async function readJsonFile(file) {
  const fullPath = path.join(DATA_DIR, file);
  try {
    const content = await fs.readFile(fullPath, 'utf8');
    return JSON.parse(content);
  } catch {
    return [];
  }
}

async function writeJsonAtomic(file, payload) {
  const fullPath = path.join(DATA_DIR, file);
  const tmpPath = fullPath + '.tmp';
  const prevLock = mutexQueues[file] || Promise.resolve();

  const nextLock = prevLock.then(async () => {
    await fs.mkdir(DATA_DIR, { recursive: true });
    await fs.mkdir(BACKUP_DIR, { recursive: true });
    const serialized = JSON.stringify(payload, null, 2);

    // Escritura atómica en XFS (sistema de archivos por defecto en RHEL 9)
    await fs.writeFile(tmpPath, serialized, 'utf8');
    await fs.rename(tmpPath, fullPath);

    // Respaldo diario automático
    const dayStamp = new Date().toISOString().slice(0, 10);
    await fs.writeFile(path.join(BACKUP_DIR, \`\${dayStamp}_\${file}\`), serialized, 'utf8');
  });

  mutexQueues[file] = nextLock.catch(() => {});
  return nextLock;
}

Object.entries(JSON_MAP).forEach(([endpoint, filename]) => {
  app.get(\`/api/\${endpoint}\`, async (req, res) => {
    res.json(await readJsonFile(filename));
  });

  app.post(\`/api/\${endpoint}\`, async (req, res) => {
    const items = await readJsonFile(filename);
    items.push(req.body);
    await writeJsonAtomic(filename, items);
    res.status(201).json(req.body);
  });

  app.put(\`/api/\${endpoint}\`, async (req, res) => {
    if (!Array.isArray(req.body)) return res.status(400).json({ error: 'Se esperaba Array JSON' });
    await writeJsonAtomic(filename, req.body);
    res.json({ ok: true, count: req.body.length });
  });
});

app.listen(3000, '127.0.0.1', () => {
  console.log('Monday Caja API escuchando en 127.0.0.1:3000');
});

/* ----------------------------------------------------------------------------
   2. SERVICIO SYSTEMD EN RHEL 9 (/etc/systemd/system/moday-caja.service)
   ----------------------------------------------------------------------------
[Unit]
Description=Monday Caja POS Node.js Backend
After=network.target

[Service]
Type=simple
User=nginx
WorkingDirectory=/opt/moday-caja
ExecStart=/usr/bin/node /opt/moday-caja/server.js
Restart=always
RestartSec=3
Environment=NODE_ENV=production

[Install]
WantedBy=multi-user.target
*/

/* ----------------------------------------------------------------------------
   3. NGINX + SSL LET'S ENCRYPT (/etc/nginx/conf.d/moday-caja.conf)
   CRÍTICO: HTTPS es obligatorio para que WebRTC getUserMedia (cámara móvil)
   funcione en Chrome Android y Safari iOS sobre moday-caja.com.mx
   ----------------------------------------------------------------------------
server {
    listen 80;
    server_name moday-caja.com.mx www.moday-caja.com.mx;
    return 301 https://$host$request_uri;
}

server {
    listen 443 ssl http2;
    server_name moday-caja.com.mx www.moday-caja.com.mx;

    ssl_certificate /etc/letsencrypt/live/moday-caja.com.mx/fullchain.pem;
    ssl_certificate_key /etc/letsencrypt/live/moday-caja.com.mx/privkey.pem;

    root /var/www/moday-caja/public;
    index index.html;

    # Habilitar explícitamente permisos del SDK de cámara en navegadores móviles
    add_header Permissions-Policy "camera=(self)";

    location / {
        try_files $uri $uri/ /index.html;
    }

    location /api/ {
        proxy_pass http://127.0.0.1:3000/api/;
        proxy_http_version 1.1;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
    }
}

   ----------------------------------------------------------------------------
   4. COMANDOS SELINUX Y FIREWALL EN RED HAT ENTERPRISE LINUX 9 (AWS EC2)
   ----------------------------------------------------------------------------
   sudo dnf module enable nodejs:20 -y && sudo dnf install nodejs nginx certbot python3-certbot-nginx -y
   sudo firewall-cmd --permanent --add-service=http --add-service=https && sudo firewall-cmd --reload
   # Permitir que Nginx haga proxy_pass hacia Node.js en SELinux Enforcing:
   sudo setsebool -P httpd_can_network_connect 1
   sudo chcon -Rt httpd_sys_content_t /var/www/moday-caja/public
   sudo certbot --nginx -d moday-caja.com.mx -d www.moday-caja.com.mx
   sudo systemctl enable --now moday-caja nginx
============================================================================ */`;
      }
    };
