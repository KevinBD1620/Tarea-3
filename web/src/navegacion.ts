/**
 * Rutas del portal.
 *
 * El portal usa rutas con # (hash), por ejemplo "#/cuentas/11000001". Así no
 * hace falta configurar el servidor: cambiar el hash no recarga la página y
 * main.ts escucha el evento `hashchange` para dibujar la pantalla que toca.
 */

/** Pantallas que existen en el portal y los datos que necesita cada una. */
export type Ruta =
    | { pantalla: 'login' }
    | { pantalla: 'cuentas' }
    | { pantalla: 'estados'; numeroCuenta: string }
    | { pantalla: 'detalle'; numeroCuenta: string; idEstado: number }
    | { pantalla: 'beneficiarios'; numeroCuenta: string };

/** Arma el hash de cada pantalla, para usarlo en enlaces (href) o en navegar(). */
export const rutas = {
    login: () => '#/login',
    cuentas: () => '#/cuentas',
    estados: (numeroCuenta: string) => `#/cuentas/${encodeURIComponent(numeroCuenta)}`,
    detalle: (numeroCuenta: string, idEstado: number) =>
        `#/cuentas/${encodeURIComponent(numeroCuenta)}/estados/${idEstado}`,
    beneficiarios: (numeroCuenta: string) => `#/cuentas/${encodeURIComponent(numeroCuenta)}/beneficiarios`,
};

/**
 * Lee el hash actual y dice qué pantalla corresponde:
 *   #/login                          → login
 *   #/cuentas                        → lista de cuentas
 *   #/cuentas/11000001               → estados de esa cuenta
 *   #/cuentas/11000001/estados/28    → detalle del estado 28
 *   #/cuentas/11000001/beneficiarios → beneficiarios de esa cuenta
 * Cualquier ruta desconocida lleva a la lista de cuentas
 * (y main.ts manda al login si no hay sesión).
 */
export function leerRuta(hash: string = location.hash): Ruta {
    const partes = hash.replace(/^#\/?/, '').split('/').filter(Boolean);
    if (partes[0] === 'login') return { pantalla: 'login' };
    if (partes[0] === 'cuentas' && partes[1]) {
        const numeroCuenta = decodeURIComponent(partes[1]);
        const idEstado = Number(partes[3]);
        if (partes[2] === 'estados' && Number.isInteger(idEstado) && idEstado > 0) {
            return { pantalla: 'detalle', numeroCuenta, idEstado };
        }
        if (partes[2] === 'beneficiarios') return { pantalla: 'beneficiarios', numeroCuenta };
        return { pantalla: 'estados', numeroCuenta };
    }
    return { pantalla: 'cuentas' };
}

/**
 * Cambia de pantalla.
 * Con `reemplazar` la ruta actual no queda en el historial: se usa al redirigir
 * (por ejemplo, del login a las cuentas) para que el botón Atrás no regrese al login.
 */
export function navegar(hash: string, reemplazar = false): void {
    if (location.hash === hash) {
        // Mismo hash: no habrá evento hashchange, así que se avisa a mano.
        window.dispatchEvent(new HashChangeEvent('hashchange'));
    } else if (reemplazar) {
        history.replaceState(null, '', hash);
        window.dispatchEvent(new HashChangeEvent('hashchange'));
    } else {
        location.hash = hash;
    }
}
