/**
 * Funciones para mostrar montos y fechas en formato de Costa Rica.
 */

const formatoNumero = new Intl.NumberFormat('es-CR', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
});

const formatoFecha = new Intl.DateTimeFormat('es-CR', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
});

/**
 * Muestra un monto con el símbolo de la moneda y dos decimales.
 * Ejemplo: formatearMonto(594249.0104, '₡') → "₡594 249,01".
 * Los montos negativos llevan el signo antes del símbolo: "−₡1 500,00".
 */
export function formatearMonto(monto: number, simbolo: string): string {
    const signo = monto < 0 ? '−' : '';
    return `${signo}${simbolo}${formatoNumero.format(Math.abs(monto))}`;
}

/**
 * Igual que formatearMonto, pero siempre pone el signo (+ o −).
 * Se usa para mostrar cuánto subió o bajó el saldo en un período.
 */
export function formatearVariacion(monto: number, simbolo: string): string {
    return monto >= 0 ? `+${formatearMonto(monto, simbolo)}` : formatearMonto(monto, simbolo);
}

/**
 * Convierte una fecha AAAA-MM-DD de la API en texto, por ejemplo "2 jun 2026".
 *
 * La fecha se arma con sus partes y no con `new Date('2026-06-02')`, porque
 * esa forma la toma como medianoche UTC y en Costa Rica (UTC−6) mostraría el
 * día anterior.
 */
export function formatearFecha(fechaIso: string): string {
    const [anio, mes, dia] = fechaIso.slice(0, 10).split('-').map(Number);
    return formatoFecha.format(new Date(anio, mes - 1, dia)).replace('.', '');
}

/** Muestra el rango de un estado de cuenta, por ejemplo "2 jun 2026 – 1 jul 2026". */
export function formatearPeriodo(inicio: string, fin: string): string {
    return `${formatearFecha(inicio)} – ${formatearFecha(fin)}`;
}

/** Devuelve el primer nombre de una persona, para saludarla: "Ana Lucía Mora" → "Ana". */
export function primerNombre(nombreCompleto: string): string {
    return nombreCompleto.trim().split(/\s+/)[0] ?? nombreCompleto;
}
