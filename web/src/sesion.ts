/**
 * Sesión del portal guardada en el navegador.
 *
 * Después del login se guarda el usuario (con su IdUsuario) en sessionStorage.
 * Con eso cada pedido a la API manda el header X-Usuario-Id. La sesión se
 * borra sola al cerrar la pestaña, o al hacer logout.
 *
 * Si el navegador bloquea sessionStorage (por ejemplo, en modo privado), la
 * sesión se guarda solo en memoria y dura hasta recargar la página.
 */
import type { Usuario } from './api.ts';

const CLAVE = 'portal-cuentas.sesion';

/** Copia en memoria, por si sessionStorage no está disponible. */
let enMemoria: Usuario | null = null;

/** Revisa que un valor leído del almacenamiento tenga la forma de un Usuario. */
function esUsuario(valor: unknown): valor is Usuario {
    if (!valor || typeof valor !== 'object') return false;
    const u = valor as Record<string, unknown>;
    return (
        typeof u.IdUsuario === 'number' &&
        typeof u.NombreUsuario === 'string' &&
        typeof u.EsAdministrador === 'boolean' &&
        typeof u.Nombre === 'string'
    );
}

/** Devuelve el usuario con sesión abierta, o null si nadie ha iniciado sesión. */
export function obtenerSesion(): Usuario | null {
    try {
        const guardado = sessionStorage.getItem(CLAVE);
        if (guardado) {
            const valor: unknown = JSON.parse(guardado);
            if (esUsuario(valor)) return valor;
        }
    } catch {
        // sessionStorage bloqueado o con datos dañados: se usa la copia en memoria.
    }
    return enMemoria;
}

/** Guarda el usuario que acaba de iniciar sesión. */
export function guardarSesion(usuario: Usuario): void {
    enMemoria = usuario;
    try {
        sessionStorage.setItem(CLAVE, JSON.stringify(usuario));
    } catch {
        // Sin sessionStorage la sesión queda solo en memoria.
    }
}

/** Borra la sesión del navegador (no avisa a la API; para eso está api.logout). */
export function borrarSesion(): void {
    enMemoria = null;
    try {
        sessionStorage.removeItem(CLAVE);
    } catch {
        // Nada que borrar.
    }
}
