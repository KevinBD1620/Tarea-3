/**
 * Pantalla con los estados de cuenta de una cuenta.
 *
 * Los estados se muestran en un masonry grid en el mismo orden en que los
 * devuelve sp_ConsultarEstadosCuenta: del más reciente al más antiguo.
 * El primero es el período en curso (al cerrar un estado, la base abre el
 * siguiente), así que se marca como "Período en curso".
 * Cada tarjeta abre el detalle del estado con sus movimientos (vistas/detalle.ts).
 */
import * as api from '../api.ts';
import type { Cuenta, EstadoCuenta, Usuario } from '../api.ts';
import { h, reemplazarContenido } from '../dom.ts';
import { formatearFecha, formatearMonto, formatearPeriodo, formatearVariacion } from '../formato.ts';
import { activarMasonry } from '../masonry.ts';
import { rutas } from '../navegacion.ts';
import {
    crearPestanasCuenta,
    manejarSesionVencida,
    mensajeCargando,
    mensajeCuentaNoDisponible,
    mensajeError,
    mensajeVacio,
    textoError,
} from './comunes.ts';

/**
 * Crea la pantalla de estados de una cuenta. Se devuelve de inmediato con
 * "Cargando…" y se completa cuando llegan los datos.
 *
 * Se piden en paralelo las cuentas del usuario (para el tipo, la moneda y el
 * saldo) y los estados de la cuenta. Si la cuenta no está entre las del
 * usuario, se muestra un aviso en vez de los estados.
 */
export function crearVistaEstados(usuario: Usuario, numeroCuenta: string): HTMLElement {
    const titulo = h('div', { class: 'pantalla__titulo' });
    const zona = h('div', { class: 'zona-tarjetas' });

    const vista = h(
        'section',
        { class: 'pantalla' },
        h('a', { class: 'volver', href: rutas.cuentas() }, '← Mis cuentas'),
        titulo,
        crearPestanasCuenta(numeroCuenta, 'estados'),
        zona,
    );

    // Mientras carga, el título muestra solo el número de cuenta.
    dibujarTitulo(titulo, numeroCuenta);

    /** Pide los datos a la API y dibuja la pantalla; en caso de error ofrece reintentar. */
    async function cargar(): Promise<void> {
        reemplazarContenido(zona, mensajeCargando('Cargando estados de cuenta…'));
        try {
            const [cuentas, estados] = await Promise.all([
                api.listarCuentas(usuario.IdUsuario),
                api.listarEstados(usuario.IdUsuario, numeroCuenta),
            ]);
            const cuenta = cuentas.find((c) => c.NumeroCuenta === numeroCuenta);
            if (!cuenta) {
                reemplazarContenido(zona, mensajeCuentaNoDisponible());
                return;
            }
            dibujarTitulo(titulo, numeroCuenta, cuenta);
            mostrarEstados(zona, estados, cuenta);
        } catch (e) {
            if (manejarSesionVencida(e)) return;
            // La base responde 403 si la cuenta no existe o no es del usuario.
            if (e instanceof api.ApiError && e.status === 403) {
                reemplazarContenido(zona, mensajeCuentaNoDisponible());
                return;
            }
            reemplazarContenido(zona, mensajeError(textoError(e), cargar));
        }
    }

    void cargar();
    return vista;
}

/**
 * Dibuja el encabezado de la pantalla: tipo de cuenta, número y saldo actual.
 * Sin `cuenta` (mientras carga) muestra solo el número.
 */
function dibujarTitulo(contenedor: HTMLElement, numeroCuenta: string, cuenta?: Cuenta): void {
    reemplazarContenido(
        contenedor,
        h('p', { class: 'cejilla' }, cuenta ? cuenta.TipoCuenta : 'Estados de cuenta'),
        h('h1', {}, `Cuenta ${numeroCuenta}`),
        cuenta
            ? h(
                  'p',
                  { class: 'pantalla__sub' },
                  'Saldo actual ',
                  h('strong', { class: 'monto' }, formatearMonto(cuenta.Saldo, cuenta.Moneda)),
              )
            : null,
    );
}

/** Dibuja las tarjetas de los estados en el masonry grid, o un aviso si no hay ninguno. */
function mostrarEstados(zona: HTMLElement, estados: EstadoCuenta[], cuenta: Cuenta): void {
    if (estados.length === 0) {
        reemplazarContenido(zona, mensajeVacio('Sin estados de cuenta', 'Esta cuenta todavía no tiene estados de cuenta.'));
        return;
    }

    const resumen = h(
        'p',
        { class: 'zona-tarjetas__resumen' },
        estados.length === 1
            ? '1 estado de cuenta.'
            : `${estados.length} estados de cuenta, del más reciente al más antiguo.`,
    );
    const grid = h(
        'div',
        { class: 'masonry' },
        ...estados.map((estado, i) => crearTarjetaEstado(estado, cuenta, i === 0)),
    );
    reemplazarContenido(zona, resumen, grid);
    activarMasonry(grid);
}

/**
 * Tarjeta de un estado de cuenta: período, saldo final, cuánto cambió el
 * saldo, saldo inicial, saldo mínimo, intereses acumulados y la cantidad de
 * retiros, depósitos y Sinpe entrantes y salientes. Toda la tarjeta es un enlace a la
 * pantalla de detalle con los movimientos de ese estado.
 *
 * `enCurso` marca el estado más reciente: su saldo final es el saldo a la
 * fecha, porque el período todavía no ha cerrado.
 */
function crearTarjetaEstado(estado: EstadoCuenta, cuenta: Cuenta, enCurso: boolean): HTMLElement {
    const moneda = cuenta.Moneda;
    const variacion = estado.SaldoFinal - estado.SaldoInicial;
    const claseVariacion = variacion > 0 ? 'variacion--sube' : variacion < 0 ? 'variacion--baja' : '';

    return h(
        'a',
        {
            class: `tarjeta tarjeta--enlace${enCurso ? ' tarjeta--destacada' : ''}`,
            href: rutas.detalle(cuenta.NumeroCuenta, estado.IdEstadoCuenta),
            'aria-label': `Estado de cuenta del ${formatearPeriodo(estado.FechaInicio, estado.FechaFin)}. Ver movimientos`,
        },
        enCurso
            ? h('span', { class: 'insignia insignia--activa' }, 'Período en curso')
            : h('p', { class: 'cejilla' }, `Cerrado el ${formatearFecha(estado.FechaFin)}`),
        h('h2', { class: 'tarjeta__periodo' }, formatearPeriodo(estado.FechaInicio, estado.FechaFin)),
        h(
            'div',
            { class: 'tarjeta__dato-principal' },
            h('span', { class: 'etiqueta' }, enCurso ? 'Saldo a la fecha' : 'Saldo final'),
            h('span', { class: 'monto monto--grande' }, formatearMonto(estado.SaldoFinal, moneda)),
            h(
                'span',
                { class: `variacion ${claseVariacion}` },
                `${formatearVariacion(variacion, moneda)} en el período`,
            ),
        ),
        h(
            'dl',
            { class: 'datos' },
            h('div', {}, h('dt', {}, 'Saldo inicial'), h('dd', { class: 'monto' }, formatearMonto(estado.SaldoInicial, moneda))),
            h('div', {}, h('dt', {}, 'Saldo mínimo'), h('dd', { class: 'monto' }, formatearMonto(estado.SaldoMinimo, moneda))),
            h('div', {}, h('dt', {}, 'Intereses acumulados'), h('dd', { class: 'monto' }, formatearMonto(estado.InteresesAcumulados, moneda))),
            h('div', {}, h('dt', {}, 'Retiros'), h('dd', {}, String(estado.CantRetiros))),
            h('div', {}, h('dt', {}, 'Depósitos'), h('dd', {}, String(estado.CantDepositos))),
            h('div', {}, h('dt', {}, 'Sinpe entrantes'), h('dd', {}, String(estado.CantSinpeEntrantes))),
            h('div', {}, h('dt', {}, 'Sinpe salientes'), h('dd', {}, String(estado.CantSinpeSalientes))),
        ),
        h('span', { class: 'tarjeta__accion', 'aria-hidden': 'true' }, 'Ver movimientos →'),
    );
}
