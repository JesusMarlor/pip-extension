# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

Extensión Manifest V3 para navegadores Chromium que abre el video de la página en una ventana flotante. Sin dependencias ni compilación: se carga la carpeta tal cual desde `chrome://extensions` → modo desarrollador → «Cargar descomprimida».

## Pruebas

```sh
node test.mjs                                    # Chrome
node test.mjs "/Applications/Opera.app/Contents/MacOS/Opera"   # otro navegador
```

Es una prueba de extremo a extremo sin ventana y con perfil temporal. Para probar un solo caso, deja solo su entrada en la lista del bucle final. El clic se simula con `Extensions.triggerAction` (CDP): llamar a `togglePip` directamente falla porque el PiP exige un gesto de usuario.

## Arquitectura

El clic en el icono ejecuta `togglePip` en `background.js`, que inyecta dos funciones:

1. `findVideo`, en todos los frames: puntúa los videos (primero en reproducción, luego mayor área) y guarda el elegido en `globalThis.pipVideo` del mundo aislado.
2. `toggleVideo`, solo en el frame ganador: abre el PiP de ese elemento o, si ya hay uno activo, lo cierra.

- Las funciones inyectadas se serializan: no pueden usar nada definido fuera de su cuerpo.
- `<all_urls>` es necesario: `activeTab` no da acceso a iframes de otro origen (reproductores incrustados).
- Se usa el PiP nativo de `<video>` a propósito: el navegador ya muestra «volver a la pestaña» y «cerrar» solo al pasar el puntero. Su interfaz no se puede personalizar.
- Los errores se muestran con la insignia `!` y el tooltip del icono.
