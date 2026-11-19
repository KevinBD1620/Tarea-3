/**
 * Pantalla de selección de cuenta.
 *
 * Muestra en un masonry grid las cuentas que el usuario puede ver
 * (sp_ListarCuentasUsuario). Un cliente puede tener varias; el administrador
 * ve todas. Cada tarjeta es un enlace a los estados de esa cuenta.
 */
import * as api from '../api.ts';
import type { Cuenta, Usuario } from '../api.ts';
import { h, reemplazarContenido } from '../dom.ts';
import { formatearMonto, primerNombre } from '../formato.ts';
import { activarMasonry } from '../masonry.ts';
import { rutas } from '../navegacion.ts';
import { manejarSesionVencida, mensajeCargando, mensajeError, mensajeVacio, textoError } from './comunes.ts';

/**
 * Crea la pantalla de cuentas. Se devuelve de inmediato con un mensaje de
 * "Cargando…" y se completa sola cuando llega la respuesta de la API.
 */
export function crearVistaCuentas(usuario: Usuario): HTMLElement {
    const zona = h('div', { class: 'zona-tarjetas' });

    const vista = h(
        'section',
        { class: 'pantalla' },
        h(
            'div',
            { class: 'pantalla__titulo' },
            h('p', { class: 'cejilla' }, 'Mis cuentas'),
            h('h1', {}, `Hola, ${primerNombre(usuario.Nombre)}`),
            h(
                'p',
                { class: 'pantalla__sub' },
                usuario.EsAdministrador
                    ? 'Como administrador puede consultar todas las cuentas. Seleccione una para ver sus estados de cuenta.'
                    : 'Seleccione una cuenta para ver sus estados de cuenta.',
            ),
        ),
        zona,
    );

    /** Pide las cuentas a la API y las dibuja; en caso de error muestra el mensaje con "Intentar de nuevo". */
    async function cargar(): Promise<void> {
        reemplazarContenido(zona, mensajeCargando('Cargando cuentas…'));
        try {
            const cuentas = await api.listarCuentas(usuario.IdUsuario);
            mostrarCuentas(zona, cuentas);
        } catch (e) {
            if (manejarSesionVencida(e)) return;
            reemplazarContenido(zona, mensajeError(textoError(e), cargar));
        }
    }

    void cargar();
    return vista;
}

/** Dibuja las tarjetas de las cuentas en el masonry grid, o un aviso si no hay ninguna. */
function mostrarCuentas(zona: HTMLElement, cuentas: Cuenta[]): void {
    if (cuentas.length === 0) {
        reemplazarContenido(
            zona,
            mensajeVacio('No tiene cuentas asignadas', 'Si cree que es un error, comuníquese con el banco.'),
        );
        return;
    }

    const grid = h('div', { class: 'masonry' }, ...cuentas.map(crearTarjetaCuenta));
    reemplazarContenido(zona, grid);
    activarMasonry(grid);
}

/** Tarjeta de una cuenta: tipo, número y saldo actual. Toda la tarjeta es un enlace. */
function crearTarjetaCuenta(cuenta: Cuenta): HTMLElement {
    return h(
        'a',
        {
            class: 'tarjeta tarjeta--enlace',
            href: rutas.estados(cuenta.NumeroCuenta),
            'aria-label': `Cuenta ${cuenta.NumeroCuenta}, ${cuenta.TipoCuenta}. Ver estados de cuenta`,
        },
        h('p', { class: 'cejilla' }, cuenta.TipoCuenta),
        h('p', { class: 'tarjeta__numero' }, cuenta.NumeroCuenta),
        h(
            'div',
            { class: 'tarjeta__dato-principal' },
            h('span', { class: 'etiqueta' }, 'Saldo actual'),
            h('span', { class: 'monto monto--grande' }, formatearMonto(cuenta.Saldo, cuenta.Moneda)),
        ),
        h('span', { class: 'tarjeta__accion', 'aria-hidden': 'true' }, 'Ver estados de cuenta →'),
    );
}
