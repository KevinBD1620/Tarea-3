/**
 * Masonry grid: tarjetas de distinta altura acomodadas en columnas sin
 * dejar huecos, manteniendo el orden de izquierda a derecha.
 *
 * Cómo funciona:
 * - En CSS, `.masonry` es un grid con columnas automáticas y filas muy bajas
 *   (--masonry-fila, 4px).
 * - Este archivo mide la altura real de cada tarjeta y le asigna cuántas de
 *   esas filas debe ocupar (`grid-row-end: span N`). El grid las acomoda solo.
 * - Un ResizeObserver vuelve a medir cuando una tarjeta cambia de tamaño (por
 *   ejemplo, al cambiar el ancho de la ventana o al cargar una fuente).
 *
 * Se usa esto en vez de `columns` de CSS porque las columnas de CSS ordenan
 * de arriba hacia abajo, y los estados de cuenta deben leerse en orden,
 * del más reciente al más antiguo.
 */

/** Observadores activos por contenedor, para poder desconectarlos. */
const observadores = new WeakMap<HTMLElement, ResizeObserver>();

/** Calcula cuántas filas del grid necesita una tarjeta según su altura. */
function calcularFilas(tarjeta: HTMLElement, contenedor: HTMLElement): number {
    const estilo = getComputedStyle(contenedor);
    const alturaFila = Number.parseFloat(estilo.getPropertyValue('--masonry-fila')) || 4;
    const separacion = Number.parseFloat(estilo.getPropertyValue('--masonry-separacion')) || 16;
    const alto = tarjeta.getBoundingClientRect().height;
    return Math.ceil((alto + separacion) / alturaFila);
}

/** Asigna a una tarjeta las filas que le corresponden según su altura. */
function acomodar(tarjeta: HTMLElement, contenedor: HTMLElement): void {
    tarjeta.style.gridRowEnd = `span ${calcularFilas(tarjeta, contenedor)}`;
}

/**
 * Activa el masonry en un contenedor con la clase `.masonry`.
 * Hay que llamarlo después de agregar las tarjetas al documento.
 * Si se vuelve a llamar sobre el mismo contenedor, reemplaza el observador anterior.
 */
export function activarMasonry(contenedor: HTMLElement): void {
    observadores.get(contenedor)?.disconnect();

    const tarjetas = Array.from(contenedor.children).filter(
        (hijo): hijo is HTMLElement => hijo instanceof HTMLElement,
    );

    const observador = new ResizeObserver((entradas) => {
        for (const entrada of entradas) acomodar(entrada.target as HTMLElement, contenedor);
    });

    for (const tarjeta of tarjetas) {
        acomodar(tarjeta, contenedor);
        observador.observe(tarjeta);
    }
    observadores.set(contenedor, observador);
}
