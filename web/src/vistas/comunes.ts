/**
 * Piezas que comparten varias pantallas: mensajes de carga, de error y de
 * lista vacía, y el manejo de una sesión vencida.
 */
import { ApiError } from '../api.ts';
import { h } from '../dom.ts';
import { navegar, rutas } from '../navegacion.ts';
import { borrarSesion } from '../sesion.ts';

/** Mensaje mientras se espera la respuesta de la API. Se anuncia a lectores de pantalla. */
export function mensajeCargando(texto: string): HTMLElement {
    return h('p', { class: 'aviso aviso--cargando', role: 'status' }, texto);
}

/** Mensaje cuando una lista no tiene elementos. */
export function mensajeVacio(titulo: string, detalle: string): HTMLElement {
    return h(
        'div',
        { class: 'aviso aviso--vacio' },
        h('p', { class: 'aviso__titulo' }, titulo),
        h('p', {}, detalle),
    );
}

/** Aviso para cuando la base responde que la cuenta no existe o no es del usuario (403). */
export function mensajeCuentaNoDisponible(): HTMLElement {
    return mensajeVacio(
        'Cuenta no disponible',
        'Esta cuenta no existe o no está entre las cuentas que usted puede consultar.',
    );
}

/**
 * Mensaje de error con un botón para volver a intentar.
 * `reintentar` vuelve a hacer el pedido que falló.
 */
export function mensajeError(texto: string, reintentar: () => void): HTMLElement {
    return h(
        'div',
        { class: 'aviso aviso--error', role: 'alert' },
        h('p', {}, texto),
        h('button', { type: 'button', class: 'boton boton--secundario', onclick: reintentar }, 'Intentar de nuevo'),
    );
}

/**
 * Revisa si un error significa que la sesión ya no es válida (HTTP 401).
 * En ese caso borra la sesión, manda al login y devuelve true para que la
 * pantalla no siga dibujando nada.
 */
export function manejarSesionVencida(error: unknown): boolean {
    if (error instanceof ApiError && error.status === 401) {
        borrarSesion();
        navegar(rutas.login(), true);
        return true;
    }
    return false;
}

/**
 * Pestañas de las pantallas de una cuenta: "Estados de cuenta" y "Beneficiarios".
 * `activa` marca la pestaña de la pantalla actual (aria-current="page").
 */
export function crearPestanasCuenta(numeroCuenta: string, activa: 'estados' | 'beneficiarios'): HTMLElement {
    const pestana = (clave: 'estados' | 'beneficiarios', texto: string, href: string) =>
        h(
            'a',
            {
                class: `pestanas__item${clave === activa ? ' pestanas__item--activa' : ''}`,
                href,
                'aria-current': clave === activa ? 'page' : null,
            },
            texto,
        );

    return h(
        'nav',
        { class: 'pestanas', 'aria-label': 'Secciones de la cuenta' },
        pestana('estados', 'Estados de cuenta', rutas.estados(numeroCuenta)),
        pestana('beneficiarios', 'Beneficiarios', rutas.beneficiarios(numeroCuenta)),
    );
}

/** Saca un texto legible de cualquier error, para mostrarlo en pantalla. */
export function textoError(error: unknown): string {
    return error instanceof Error ? error.message : 'Ocurrió un error inesperado.';
}
