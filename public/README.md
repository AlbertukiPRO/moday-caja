# Monday Caja — POS modular

## Estructura
```
index.html              Maquetación (sin CSS ni JS incrustado)
css/                    base, layout, components, pos, forms, modals, scanner, feedback, mobile, print
js/core/                seed (datos demo), storage (localStorage + API), store (estado), ui (utilidades)
js/modules/             pos, scanner (cámara), inventory, suppliers, corte, printer, backend-docs
js/app.js               Orquestador: App.init() y navegación
vendor/                 zxing-library.min.js (lector de respaldo para iPhone/Safari, Apache-2.0)
```
El orden de los `<script>` en `index.html` importa (cada módulo usa a los anteriores).

## Cómo ejecutarlo
La cámara solo funciona en **HTTPS** o en **localhost**. No abras el archivo con doble clic (`file://`).

    cd monday-caja
    python3 -m http.server 8080      # o: npx serve .
    # abre http://localhost:8080

Para probar en el celular dentro de tu red necesitas HTTPS (por ejemplo un túnel como
Cloudflare Tunnel / ngrok, o un certificado local con mkcert). En producción, Nginx con SSL
y la cabecera `Permissions-Policy: camera=(self)` (ya documentada en la pestaña Backend).

## Escáner de cámara (js/modules/scanner.js)
- Motor nativo `BarcodeDetector` cuando existe; si no, ZXing (iOS Safari, Firefox).
- Cámara trasera por defecto, botón de cambio de cámara y linterna (si el dispositivo la soporta).
- Escaneo continuo en modo venta (agrega varios productos sin cerrar), con anti-duplicados.
- Código desconocido en venta → abre el alta de producto; en el formulario → rellena el campo código.
- Entrada manual / lector USB-Bluetooth y modo demostración siguen disponibles.
- Libera la cámara al cerrar, al cambiar de pestaña o salir de la página.
