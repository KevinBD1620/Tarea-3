/**
 * Ayuda para crear elementos HTML desde TypeScript.
 *
 * Todo el texto se agrega como nodos de texto (nunca con innerHTML), así que
 * los datos que vienen de la base, como las descripciones del XML, no pueden
 * inyectar HTML en la página.
 */

/** Lo que se puede poner dentro de un elemento: otro elemento, texto, o nada. */
export type Hijo = Node | string | number | null | undefined | false;

/**
 * Atributos de un elemento.
 * - `class` se asigna a className.
 * - Las claves que empiezan con "on" y tienen una función se registran como
 *   eventos (`onclick` → addEventListener('click', ...)).
 * - `true` agrega el atributo vacío (por ejemplo `disabled`); `false`,
 *   `null` y `undefined` no agregan nada.
 */
export type Atributos = Record<
    string,
    string | number | boolean | null | undefined | ((evento: Event) => void)
>;

/**
 * Crea un elemento con sus atributos e hijos.
 *
 * Ejemplo:
 *   h('a', { class: 'tarjeta', href: '#/cuentas' }, 'Ver cuentas')
 */
export function h<K extends keyof HTMLElementTagNameMap>(
    etiqueta: K,
    atributos: Atributos = {},
    ...hijos: Hijo[]
): HTMLElementTagNameMap[K] {
    const elemento = document.createElement(etiqueta);

    for (const [nombre, valor] of Object.entries(atributos)) {
        if (valor === null || valor === undefined || valor === false) continue;
        if (typeof valor === 'function') {
            elemento.addEventListener(nombre.slice(2).toLowerCase(), valor);
        } else if (nombre === 'class') {
            elemento.className = String(valor);
        } else {
            elemento.setAttribute(nombre, valor === true ? '' : String(valor));
        }
    }

    agregarHijos(elemento, hijos);
    return elemento;
}

/** Agrega hijos a un elemento, ignorando los valores vacíos. */
export function agregarHijos(padre: Node, hijos: Hijo[]): void {
    for (const hijo of hijos) {
        if (hijo === null || hijo === undefined || hijo === false) continue;
        padre.appendChild(typeof hijo === 'object' ? hijo : document.createTextNode(String(hijo)));
    }
}

/** Reemplaza todo el contenido de un elemento por los hijos dados. */
export function reemplazarContenido(padre: Element, ...hijos: Hijo[]): void {
    padre.replaceChildren();
    agregarHijos(padre, hijos);
}
