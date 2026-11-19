/**
 * Estructura general de todas las pantallas: un split grid.
 *
 *   ┌──────────────┬───────────────────────────────┐
 *   │              │  encabezado (si hay sesión)   │
 *   │   imagen     │                               │
 *   │  del banco   │  contenido de la pantalla     │
 *   │  (fija)      │  (formulario o masonry grid)  │
 *   └──────────────┴───────────────────────────────┘
 *
 * En el login la imagen ocupa casi la mitad; con sesión abierta se angosta
 * para dejarle espacio a las tarjetas. En pantallas pequeñas la imagen pasa
 * a ser una franja arriba del contenido (ver style.css).
 */
import imagenBanco from './assets/banco.jpeg';
import * as api from './api.ts';
import type { Usuario } from './api.ts';
import { h } from './dom.ts';
import type { Hijo } from './dom.ts';
import { primerNombre } from './formato.ts';
import { navegar, rutas } from './navegacion.ts';
import { borrarSesion } from './sesion.ts';

/** `login`: imagen grande, sin encabezado. `portal`: imagen angosta y encabezado con el usuario. */
export type VarianteLayout = 'login' | 'portal';

/**
 * Crea el split grid: la imagen a la izquierda y el contenido a la derecha.
 * Si se pasa `usuario`, arriba del contenido se muestra el encabezado con su
 * nombre y el botón para cerrar sesión.
 */
export function crearLayout(variante: VarianteLayout, contenido: Hijo, usuario?: Usuario): HTMLElement {
    return h(
        'div',
        { class: `split split--${variante}` },
        h(
            'aside',
            { class: 'split__imagen' },
            h('img', { src: imagenBanco, alt: 'Fachada de un edificio con el letrero BANK' }),
            h(
                'div',
                { class: 'split__marca' },
                h('span', { class: 'split__marca-titulo' }, 'Cuentas de Ahorro'),
                h('span', { class: 'split__marca-sub' }, 'Portal del cliente'),
            ),
        ),
        h(
            'div',
            { class: 'split__contenido' },
            usuario ? crearEncabezado(usuario) : null,
            h('main', { class: 'split__principal', id: 'contenido' }, contenido),
        ),
    );
}

/**
 * Barra superior del portal: nombre de la persona y botón "Cerrar sesión".
 *
 * Al cerrar sesión primero se avisa a la API (para que quede en la bitácora)
 * y después se borra la sesión del navegador. Si la API no responde, la sesión
 * se borra igual: el usuario siempre puede salir.
 */
function crearEncabezado(usuario: Usuario): HTMLElement {
    const boton = h('button', { type: 'button', class: 'boton boton--secundario' }, 'Cerrar sesión');

    boton.addEventListener('click', async () => {
        boton.disabled = true;
        boton.textContent = 'Cerrando…';
        try {
            await api.logout(usuario.IdUsuario);
        } catch {
            // Si falla el registro en bitácora, igual se cierra la sesión local.
        }
        borrarSesion();
        navegar(rutas.login(), true);
    });

    return h(
        'header',
        { class: 'encabezado' },
        h('a', { class: 'encabezado__inicio', href: rutas.cuentas() }, 'Mis cuentas'),
        h(
            'div',
            { class: 'encabezado__usuario' },
            h(
                'span',
                { class: 'encabezado__nombre', title: usuario.Nombre },
                primerNombre(usuario.Nombre),
                usuario.EsAdministrador ? h('span', { class: 'insignia' }, 'Administrador') : null,
            ),
            boton,
        ),
    );
}
