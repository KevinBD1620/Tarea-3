/**
 * Pantalla de detalle de un estado de cuenta (Tres.2 del enunciado).
 *
 * Muestra, con los datos de sp_ConsultarMovimientosEstado:
 * - El período y la fecha de corte.
 * - Saldo inicial, saldo final y saldo mínimo.
 * - Cantidad de operaciones en ATM, en cajero humano y Sinpe.
 * - La tabla de movimientos en orden cronológico: fecha, tipo de movimiento,
 *   descripción, monto (en la moneda de la cuenta) y nuevo saldo.
 *   El tipo (del catálogo, por ejemplo "Retiro ATM") va en su propia columna,
 *   separado de la descripción (el texto libre del XML).
 */
import * as api from '../api.ts';
import { ApiError } from '../api.ts';
import type { Movimiento, ResumenEstado, Usuario } from '../api.ts';
import { h, reemplazarContenido } from '../dom.ts';
import { formatearFecha, formatearMonto, formatearPeriodo } from '../formato.ts';
import { rutas } from '../navegacion.ts';
import { manejarSesionVencida, mensajeCargando, mensajeError, mensajeVacio, textoError } from './comunes.ts';

/**
 * Crea la pantalla de detalle. Se devuelve de inmediato con "Cargando…" y se
 * completa cuando llega la respuesta de la API.
 *
 * `numeroCuenta` viene de la URL y solo se usa para el enlace de regreso;
 * los datos del estado los decide la base según `idEstado` y el usuario.
 */
export function crearVistaDetalle(usuario: Usuario, numeroCuenta: string, idEstado: number): HTMLElement {
    const titulo = h(
        'div',
        { class: 'pantalla__titulo' },
        h('p', { class: 'cejilla' }, 'Estado de cuenta'),
        h('h1', {}, 'Detalle del estado'),
    );
    const zona = h('div', { class: 'detalle' });

    const vista = h(
        'section',
        { class: 'pantalla' },
        h('a', { class: 'volver', href: rutas.estados(numeroCuenta) }, `← Cuenta ${numeroCuenta}`),
        titulo,
        zona,
    );

    /** Pide el detalle a la API y dibuja la pantalla; si falla ofrece reintentar. */
    async function cargar(): Promise<void> {
        reemplazarContenido(zona, mensajeCargando('Cargando estado de cuenta…'));
        try {
            const { resumen, movimientos } = await api.obtenerDetalleEstado(usuario.IdUsuario, idEstado);
            dibujarTitulo(titulo, resumen);
            reemplazarContenido(
                zona,
                crearIndicadores(resumen),
                crearTablaMovimientos(movimientos, resumen),
            );
        } catch (e) {
            if (manejarSesionVencida(e)) return;
            if (e instanceof ApiError && e.status === 404) {
                reemplazarContenido(
                    zona,
                    mensajeVacio(
                        'Estado de cuenta no disponible',
                        'Este estado de cuenta no existe o no pertenece a una de sus cuentas.',
                    ),
                );
                return;
            }
            reemplazarContenido(zona, mensajeError(textoError(e), cargar));
        }
    }

    void cargar();
    return vista;
}

/** Encabezado con el período del estado y su fecha de corte. */
function dibujarTitulo(contenedor: HTMLElement, resumen: ResumenEstado): void {
    reemplazarContenido(
        contenedor,
        h('p', { class: 'cejilla' }, 'Estado de cuenta'),
        h('h1', {}, formatearPeriodo(resumen.FechaInicio, resumen.FechaFin)),
        h('p', { class: 'pantalla__sub' }, `Fecha de corte: ${formatearFecha(resumen.FechaFin)}`),
    );
}

/**
 * Indicadores del estado: los tres saldos y las tres cantidades de
 * operaciones, cada uno en su propia tarjeta pequeña.
 */
function crearIndicadores(resumen: ResumenEstado): HTMLElement {
    const m = resumen.Moneda;
    const indicador = (etiqueta: string, valor: string) =>
        h(
            'div',
            { class: 'indicador' },
            h('dt', { class: 'etiqueta' }, etiqueta),
            h('dd', { class: 'indicador__valor monto' }, valor),
        );

    return h(
        'dl',
        { class: 'indicadores', 'aria-label': 'Resumen del estado de cuenta' },
        indicador('Saldo inicial', formatearMonto(resumen.SaldoInicial, m)),
        indicador('Saldo final', formatearMonto(resumen.SaldoFinal, m)),
        indicador('Saldo mínimo', formatearMonto(resumen.SaldoMinimo, m)),
        indicador('Operaciones en ATM', String(resumen.CantOperacionesATM)),
        indicador('Operaciones en cajero humano', String(resumen.CantOperacionesHumano)),
        indicador('Operaciones Sinpe', String(resumen.CantOperacionesSinpe)),
    );
}

/**
 * Tabla de movimientos en orden cronológico (así los devuelve el SP).
 * La base guarda el monto siempre en positivo; si sumó o restó lo indica
 * la `Accion` del tipo de movimiento ('Credito' o 'Debito').
 */
function crearTablaMovimientos(movimientos: Movimiento[], resumen: ResumenEstado): HTMLElement {
    const tituloId = 'titulo-movimientos';
    const encabezado = h(
        'div',
        { class: 'movimientos__encabezado' },
        h('h2', { id: tituloId }, 'Movimientos'),
        h(
            'span',
            { class: 'etiqueta' },
            movimientos.length === 1 ? '1 movimiento' : `${movimientos.length} movimientos`,
        ),
    );

    if (movimientos.length === 0) {
        return h(
            'section',
            { class: 'tarjeta movimientos' },
            encabezado,
            h('p', { class: 'etiqueta' }, 'No hubo movimientos en este período.'),
        );
    }

    const filas = movimientos.map((mov) => crearFilaMovimiento(mov, resumen.Moneda));

    return h(
        'section',
        { class: 'tarjeta movimientos', 'aria-labelledby': tituloId },
        encabezado,
        h(
            'table',
            { class: 'tabla', 'aria-labelledby': tituloId },
            h(
                'thead',
                {},
                h(
                    'tr',
                    {},
                    h('th', { scope: 'col' }, 'Fecha'),
                    h('th', { scope: 'col' }, 'Tipo'),
                    h('th', { scope: 'col' }, 'Descripción'),
                    h('th', { scope: 'col', class: 'tabla__numero' }, 'Monto'),
                    h('th', { scope: 'col', class: 'tabla__numero' }, 'Nuevo saldo'),
                ),
            ),
            h('tbody', {}, ...filas),
        ),
    );
}

/**
 * Una fila de la tabla. Los créditos llevan "+" y color azul; los débitos
 * llevan "−" y el color del texto. El tipo de movimiento va como etiqueta.
 *
 * Cada celda tiene su propia clase para que, en celular, style.css pueda
 * acomodar la fila en tres líneas (tipo; descripción y monto; fecha y nuevo
 * saldo) en vez de obligar a desplazar la tabla de lado.
 */
function crearFilaMovimiento(mov: Movimiento, moneda: string): HTMLElement {
    const esCredito = mov.Accion === 'Credito';
    const monto = formatearMonto(mov.Monto, moneda);
    return h(
        'tr',
        {},
        h('td', { class: 'tabla__fecha' }, formatearFecha(mov.Fecha)),
        h('td', { class: 'tabla__tipo' }, h('span', { class: 'tipo-movimiento' }, mov.TipoMovimiento)),
        h('td', { class: 'tabla__descripcion' }, mov.Descripcion),
        h(
            'td',
            { class: `tabla__numero tabla__monto monto ${esCredito ? 'variacion--sube' : 'variacion--baja'}` },
            esCredito ? `+${monto}` : `−${monto}`,
        ),
        h('td', { class: 'tabla__numero tabla__saldo monto' }, formatearMonto(mov.NuevoSaldo, moneda)),
    );
}
