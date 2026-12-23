# Video flotante PiP

Extensión para navegadores basados en Chromium (Chrome, Brave, Opera y similares) que detecta el video de la página actual y lo abre en una ventana flotante, visible sobre las demás ventanas del sistema.

## Instalación

1. Abre `chrome://extensions` (`brave://extensions` en Brave, `opera://extensions` en Opera).
2. Activa el **Modo de desarrollador**.
3. Pulsa **Cargar descomprimida** y elige esta carpeta.

## Uso

- **Abrir:** haz clic en el icono de la extensión. Si hay varios videos, se elige el que se está reproduciendo y, entre esos, el más grande.
- **Volver a la pestaña o cerrar:** pasa el puntero por la ventana flotante para ver los controles. También puedes cerrarla con otro clic en el icono.
- **Si aparece un `!` en el icono:** no se pudo abrir el video. Pasa el puntero por el icono para leer el motivo.

La ventana y sus controles son los nativos del navegador.

## Privacidad

**No hay telemetría.** La extensión no recopila, guarda ni envía datos: no hace peticiones de red, no usa cookies ni almacenamiento y no incluye analíticas.

## Seguridad

La extensión está diseñada para reducir los riesgos al mínimo:

- No tiene dependencias ni carga código externo. Todo lo que se ejecuta está en `background.js`, un archivo corto y sin ofuscar que puedes revisar.
- Solo actúa cuando haces clic en el icono. No hay código ejecutándose en las páginas mientras navegas.
- En la página solo busca elementos de video, y abre o cierra la ventana flotante.

Permisos que solicita:

| Permiso | Motivo |
| --- | --- |
| `scripting` | Buscar el video en la página y abrirlo en la ventana flotante. |
| Acceso a todos los sitios (`<all_urls>`) | Llegar a los videos incrustados desde otros dominios, como un reproductor de YouTube dentro de un blog. |

El acceso a todos los sitios es un permiso amplio, y el navegador lo advierte al instalar. Instala la extensión solo desde una copia de confianza, porque una versión modificada por terceros tendría ese mismo acceso.

## Pruebas

Requiere Node.js 22 y un navegador Chromium. En macOS usa Chrome por defecto; en otros casos, indica la ruta del ejecutable:

```sh
node test.mjs
node test.mjs "/ruta/al/navegador"
```
