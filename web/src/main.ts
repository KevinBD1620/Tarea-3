/**
 * Punto de entrada del portal.
 *
 * Lee la ruta (el # de la URL), revisa si hay sesión y dibuja la pantalla
 * que corresponde dentro de #app. Cada vez que cambia el # se vuelve a dibujar.
 *
 * Reglas de acceso:
 * - Sin sesión, cualquier ruta lleva al login.
 * - Con sesión, la ruta del login lleva a la lista de cuentas.
 */
import './style.css';
import { reemplazarContenido } from './dom.ts';
import { crearLayoutLogin, crearLayoutPortal } from './layout.ts';
import { leerRuta, navegar, rutas } from './navegacion.ts';
import { obtenerSesion } from './sesion.ts';
import { crearVistaBeneficiarios } from './vistas/beneficiarios.ts';
import { crearVistaCuentas } from './vistas/cuentas.ts';
import { crearVistaDetalle } from './vistas/detalle.ts';
import { crearVistaEstados } from './vistas/estados.ts';
import { crearVistaLogin } from './vistas/login.ts';

const raiz = document.querySelector<HTMLDivElement>('#app');
if (!raiz) throw new Error('No se encontró el elemento #app en index.html');
const app: HTMLDivElement = raiz;

/** Títulos de la pestaña del navegador para cada pantalla. */
const TITULO_BASE = 'Cuentas de Ahorro';

/** Dibuja la pantalla que corresponde a la URL actual. */
function dibujar(): void {
    const ruta = leerRuta();
    const usuario = obtenerSesion();

    if (!usuario) {
        if (ruta.pantalla !== 'login') return navegar(rutas.login(), true);
        document.title = `Iniciar sesión · ${TITULO_BASE}`;
        reemplazarContenido(app, crearLayoutLogin(crearVistaLogin()));
        return;
    }

    switch (ruta.pantalla) {
        case 'login':
            return navegar(rutas.cuentas(), true);
        case 'cuentas':
            document.title = `Mis cuentas · ${TITULO_BASE}`;
            reemplazarContenido(app, crearLayoutPortal(crearVistaCuentas(usuario), usuario));
            break;
        case 'estados':
            document.title = `Cuenta ${ruta.numeroCuenta} · ${TITULO_BASE}`;
            reemplazarContenido(app, crearLayoutPortal(crearVistaEstados(usuario, ruta.numeroCuenta), usuario));
            break;
        case 'detalle':
            document.title = `Estado de cuenta · Cuenta ${ruta.numeroCuenta} · ${TITULO_BASE}`;
            reemplazarContenido(
                app,
                crearLayoutPortal(crearVistaDetalle(usuario, ruta.numeroCuenta, ruta.idEstado), usuario),
            );
            break;
        case 'beneficiarios':
            document.title = `Beneficiarios · Cuenta ${ruta.numeroCuenta} · ${TITULO_BASE}`;
            reemplazarContenido(app, crearLayoutPortal(crearVistaBeneficiarios(usuario, ruta.numeroCuenta), usuario));
            break;
    }
    // Al cambiar de pantalla se vuelve arriba, como en una página normal.
    window.scrollTo(0, 0);
}

window.addEventListener('hashchange', dibujar);
dibujar();
