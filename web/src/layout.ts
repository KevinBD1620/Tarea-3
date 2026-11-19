/**
 * Estructura general de las pantallas. Hay dos variantes:
 *
 * Login: la imagen del banco ocupa toda la pantalla y el formulario va en
 * un panel con bordes redondeados que flota encima, del lado izquierdo.
 *
 *   ┌───────────────────────────────────────────────┐
 *   │ ┌──────────┐                                  │
 *   │ │  panel   │       imagen del banco           │
 *   │ │  login   │       (toda la pantalla)         │
 *   │ └──────────┘                                  │
 *   └───────────────────────────────────────────────┘
 *
 * Portal (con sesión): sin split. Arriba va la barra con el usuario y el
 * botón de cerrar sesión. Debajo de la barra empieza la imagen del banco,
 * que se va desvaneciendo de arriba hacia abajo hasta quedar el fondo liso;
 * el contenido (títulos y masonry grid) va encima.
 *
 *   ┌───────────────────────────────────────────────┐
 *   │ barra: Mis cuentas            Ana  [Cerrar]   │
 *   ├───────────────────────────────────────────────┤
 *   │ ▓▓▓▓▓▓▓▓ imagen ▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓ │
 *   │ ▒▒▒▒▒▒▒ contenido encima ▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒ │
 *   │ ░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░ │
 *   │                 fondo liso                    │
 *   └───────────────────────────────────────────────┘
 */
import imagenBanco from './assets/image.png';
import * as api from './api.ts';
import type { Usuario } from './api.ts';
import { h } from './dom.ts';
import type { Hijo } from './dom.ts';
import { primerNombre } from './formato.ts';
import { navegar, rutas } from './navegacion.ts';
import { borrarSesion } from './sesion.ts';

/**
 * Pantalla de login: la imagen de fondo a pantalla completa y el contenido
 * (el formulario) dentro del panel flotante de la izquierda.
 */
export function crearLayoutLogin(contenido: Hijo): HTMLElement {
    return h(
        'div',
        { class: 'login-pantalla' },
        h('img', {
            class: 'login-pantalla__imagen',
            src: imagenBanco,
            alt: 'Fachada de un edificio con el letrero BANK',
        }),
        h('main', { class: 'login-pantalla__panel', id: 'contenido' }, contenido),
        h(
            'div',
            { class: 'login-pantalla__marca', 'aria-hidden': 'true' },
            h('span', { class: 'login-pantalla__marca-titulo' }, 'Cuentas de Ahorro'),
            h('span', { class: 'login-pantalla__marca-sub' }, 'Portal del cliente'),
        ),
    );
}

/**
 * Pantallas con sesión abierta: barra superior y, debajo, el contenido sobre
 * la imagen del banco que se desvanece hacia abajo.
 * La imagen es solo decorativa (alt vacío), así que los lectores de pantalla la omiten.
 */
export function crearLayoutPortal(contenido: Hijo, usuario: Usuario): HTMLElement {
    return h(
        'div',
        { class: 'portal' },
        crearEncabezado(usuario),
        h(
            'div',
            { class: 'portal__cuerpo' },
            h('img', { class: 'portal__fondo', src: imagenBanco, alt: '' }),
            h('main', { class: 'portal__principal', id: 'contenido' }, contenido),
        ),
    );
}

/**
 * Barra superior del portal: enlace a "Mis cuentas", nombre de la persona y
 * botón "Cerrar sesión".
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
