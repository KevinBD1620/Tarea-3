/**
 * Pantalla de beneficiarios de una cuenta (requisito de la TP2).
 *
 * - Muestra los beneficiarios activos en un masonry grid.
 * - Si la suma de los porcentajes no es 100, muestra una alerta llamativa.
 * - Permite agregar (máximo 3), editar nombre, parentesco o porcentaje, y
 *   eliminar (eliminación lógica, la hace la base).
 *
 * Aquí solo se valida el formato de los campos (capa de UI). Las reglas, como
 * el máximo de 3 beneficiarios o si el documento ya existe, las valida la base
 * y su mensaje se muestra tal cual en el formulario.
 */
import * as api from '../api.ts';
import type { Beneficiario, CatalogosBeneficiario, OpcionCatalogo, Usuario } from '../api.ts';
import { h, reemplazarContenido } from '../dom.ts';
import { formatearFecha } from '../formato.ts';
import { activarMasonry } from '../masonry.ts';
import { rutas } from '../navegacion.ts';
import {
    crearPestanasCuenta,
    manejarSesionVencida,
    mensajeCargando,
    mensajeError,
    mensajeVacio,
    textoError,
} from './comunes.ts';

/** Máximo de beneficiarios activos por cuenta (la base también lo valida). */
const MAXIMO_BENEFICIARIOS = 3;

/** Texto de la alerta cuando la suma de porcentajes no es 100 (tal como lo pide la TP2). */
const TEXTO_ALERTA_SUMA =
    'La suma de los porcentajes de sus beneficiarios no suma 100, favor corregir y cancelar la edición.';

/**
 * Crea la pantalla de beneficiarios. Se devuelve de inmediato con "Cargando…"
 * y se completa cuando llegan los beneficiarios y los catálogos del formulario.
 */
export function crearVistaBeneficiarios(usuario: Usuario, numeroCuenta: string): HTMLElement {
    const zona = h('div', { class: 'zona-tarjetas' });
    let catalogos: CatalogosBeneficiario | null = null;

    const vista = h(
        'section',
        { class: 'pantalla' },
        h('a', { class: 'volver', href: rutas.cuentas() }, '← Mis cuentas'),
        h(
            'div',
            { class: 'pantalla__titulo' },
            h('p', { class: 'cejilla' }, 'Beneficiarios'),
            h('h1', {}, `Cuenta ${numeroCuenta}`),
            h(
                'p',
                { class: 'pantalla__sub' },
                `Hasta ${MAXIMO_BENEFICIARIOS} beneficiarios, que se reparten el saldo en caso de fallecimiento del dueño. Los porcentajes deben sumar 100.`,
            ),
        ),
        crearPestanasCuenta(numeroCuenta, 'beneficiarios'),
        zona,
    );

    /** Pide los beneficiarios (y los catálogos la primera vez) y dibuja la pantalla. */
    async function cargar(): Promise<void> {
        reemplazarContenido(zona, mensajeCargando('Cargando beneficiarios…'));
        try {
            const [lista, cat] = await Promise.all([
                api.listarBeneficiarios(usuario.IdUsuario, numeroCuenta),
                catalogos ?? api.obtenerCatalogosBeneficiario(),
            ]);
            catalogos = cat;
            mostrarBeneficiarios(lista, cat);
        } catch (e) {
            if (manejarSesionVencida(e)) return;
            if (e instanceof api.ApiError && e.status === 403) {
                reemplazarContenido(
                    zona,
                    mensajeVacio('Cuenta no disponible', 'Esta cuenta no existe o no está entre las cuentas que usted puede consultar.'),
                );
                return;
            }
            reemplazarContenido(zona, mensajeError(textoError(e), cargar));
        }
    }

    /** Dibuja la alerta (si hace falta), el botón de agregar y las tarjetas. */
    function mostrarBeneficiarios(lista: Beneficiario[], cat: CatalogosBeneficiario): void {
        const suma = lista.reduce((total, b) => total + b.Porcentaje, 0);
        const lleno = lista.length >= MAXIMO_BENEFICIARIOS;

        const botonAgregar = h(
            'button',
            { type: 'button', class: 'boton boton--primario', disabled: lleno },
            'Agregar beneficiario',
        );
        botonAgregar.addEventListener('click', () => abrirFormulario(cat, null));

        const barra = h(
            'div',
            { class: 'barra-acciones' },
            h(
                'p',
                { class: 'zona-tarjetas__resumen' },
                `${lista.length} de ${MAXIMO_BENEFICIARIOS} beneficiarios · Suma de porcentajes: ${suma}%`,
            ),
            botonAgregar,
        );

        const alerta =
            suma !== 100
                ? h(
                      'div',
                      { class: 'alerta', role: 'alert' },
                      h('strong', { class: 'alerta__titulo' }, 'Atención'),
                      h('p', {}, TEXTO_ALERTA_SUMA),
                  )
                : null;

        if (lista.length === 0) {
            reemplazarContenido(
                zona,
                alerta,
                barra,
                mensajeVacio('Sin beneficiarios', 'Esta cuenta todavía no tiene beneficiarios activos.'),
            );
            return;
        }

        const grid = h('div', { class: 'masonry' }, ...lista.map((b) => crearTarjetaBeneficiario(b, cat)));
        reemplazarContenido(zona, alerta, barra, grid);
        activarMasonry(grid);
    }

    /**
     * Tarjeta de un beneficiario con sus datos y los botones Editar y Eliminar.
     * Eliminar pide confirmación antes de llamar a la base.
     */
    function crearTarjetaBeneficiario(b: Beneficiario, cat: CatalogosBeneficiario): HTMLElement {
        const botonEditar = h('button', { type: 'button', class: 'boton boton--secundario' }, 'Editar');
        botonEditar.addEventListener('click', () => abrirFormulario(cat, b));

        const botonEliminar = h('button', { type: 'button', class: 'boton boton--eliminar' }, 'Eliminar');
        botonEliminar.addEventListener('click', async () => {
            if (!window.confirm(`¿Eliminar a ${b.Nombre} como beneficiario de esta cuenta?`)) return;
            botonEliminar.disabled = true;
            botonEliminar.textContent = 'Eliminando…';
            try {
                await api.eliminarBeneficiario(usuario.IdUsuario, b.IdBeneficiario);
                await cargar();
            } catch (e) {
                if (manejarSesionVencida(e)) return;
                botonEliminar.disabled = false;
                botonEliminar.textContent = 'Eliminar';
                window.alert(textoError(e));
            }
        });

        const dato = (etiqueta: string, valor: string) => h('div', {}, h('dt', {}, etiqueta), h('dd', {}, valor));

        return h(
            'article',
            { class: 'tarjeta' },
            h('p', { class: 'cejilla' }, b.Parentesco),
            h('h2', { class: 'tarjeta__periodo' }, b.Nombre),
            h(
                'div',
                { class: 'tarjeta__dato-principal' },
                h('span', { class: 'etiqueta' }, 'Porcentaje'),
                h('span', { class: 'monto monto--grande' }, `${b.Porcentaje}%`),
            ),
            h(
                'dl',
                { class: 'datos' },
                dato(b.TipoDocumento, b.ValorDocumentoIdentidad),
                dato('Nacimiento', formatearFecha(b.FechaNacimiento)),
                dato('Email', b.Email),
                dato('Teléfonos', `${b.Telefono1} · ${b.Telefono2}`),
            ),
            h('div', { class: 'tarjeta__botones' }, botonEditar, botonEliminar),
        );
    }

    /**
     * Abre el formulario en un cuadro de diálogo.
     * Con `beneficiario` en null es para agregar (todos los campos); con un
     * beneficiario es para editar (solo nombre, parentesco y porcentaje, como
     * pide la TP2). Al guardar bien, cierra el diálogo y recarga la lista.
     */
    function abrirFormulario(cat: CatalogosBeneficiario, beneficiario: Beneficiario | null): void {
        const dialogo = crearDialogoBeneficiario(cat, beneficiario, async (datos) => {
            if (beneficiario) {
                await api.actualizarBeneficiario(usuario.IdUsuario, beneficiario.IdBeneficiario, datos);
            } else {
                await api.agregarBeneficiario(usuario.IdUsuario, numeroCuenta, datos as api.BeneficiarioNuevo);
            }
            await cargar();
        });
        document.body.append(dialogo);
        dialogo.showModal();
    }

    void cargar();
    return vista;
}

/** Lo que el formulario entrega al guardar: los datos de un beneficiario nuevo o los cambios. */
type DatosFormulario = api.BeneficiarioNuevo | api.BeneficiarioCambio;

/**
 * Crea el cuadro de diálogo con el formulario de beneficiario.
 * `guardar` hace el pedido a la API; si falla, su mensaje se muestra dentro
 * del formulario y el diálogo queda abierto para corregir.
 * El diálogo se quita del documento al cerrarse.
 */
function crearDialogoBeneficiario(
    cat: CatalogosBeneficiario,
    beneficiario: Beneficiario | null,
    guardar: (datos: DatosFormulario) => Promise<void>,
): HTMLDialogElement {
    const esNuevo = beneficiario === null;
    const hoy = new Date().toISOString().slice(0, 10);

    const nombre = campoTexto('nombre', 'Nombre', beneficiario?.Nombre ?? '', { maxlength: 64, autocomplete: 'name' });
    const parentesco = campoLista('parentesco', 'Parentesco', cat.parentescos, beneficiario?.IdParentezco);
    const porcentaje = campoTexto('porcentaje', 'Porcentaje (%)', beneficiario ? String(beneficiario.Porcentaje) : '', {
        type: 'number',
        min: 1,
        max: 100,
        step: 1,
        inputmode: 'numeric',
    });

    // Los datos de la persona solo se piden al agregar.
    const tipoDoc = esNuevo ? campoLista('tipo-doc', 'Tipo de documento', cat.tiposDocumento) : null;
    const documento = esNuevo
        ? campoTexto('documento', 'Número de documento', '', { maxlength: 32, inputmode: 'numeric' })
        : null;
    const nacimiento = esNuevo ? campoTexto('nacimiento', 'Fecha de nacimiento', '', { type: 'date', max: hoy }) : null;
    const email = esNuevo
        ? campoTexto('email', 'Email', '', { type: 'email', maxlength: 100, autocomplete: 'email' })
        : null;
    const telefono1 = esNuevo
        ? campoTexto('telefono1', 'Teléfono 1', '', { type: 'tel', maxlength: 20, inputmode: 'numeric' })
        : null;
    const telefono2 = esNuevo
        ? campoTexto('telefono2', 'Teléfono 2', '', { type: 'tel', maxlength: 20, inputmode: 'numeric' })
        : null;

    const error = h('p', { class: 'formulario__error', role: 'alert', hidden: true });
    const botonGuardar = h('button', { type: 'submit', class: 'boton boton--primario' }, 'Guardar');
    const botonCancelar = h('button', { type: 'button', class: 'boton boton--secundario' }, 'Cancelar');

    const formulario = h(
        'form',
        { class: 'formulario', novalidate: true },
        h('h2', { class: 'dialogo__titulo' }, esNuevo ? 'Agregar beneficiario' : 'Editar beneficiario'),
        esNuevo
            ? null
            : h('p', { class: 'etiqueta' }, 'Puede cambiar el nombre, el parentesco o el porcentaje.'),
        nombre.contenedor,
        h('div', { class: 'formulario__fila' }, parentesco.contenedor, porcentaje.contenedor),
        tipoDoc && documento ? h('div', { class: 'formulario__fila' }, tipoDoc.contenedor, documento.contenedor) : null,
        nacimiento?.contenedor,
        email?.contenedor,
        telefono1 && telefono2 ? h('div', { class: 'formulario__fila' }, telefono1.contenedor, telefono2.contenedor) : null,
        error,
        h('div', { class: 'formulario__botones' }, botonCancelar, botonGuardar),
    );

    const dialogo = h('dialog', { class: 'dialogo', 'aria-label': esNuevo ? 'Agregar beneficiario' : 'Editar beneficiario' }, formulario);
    dialogo.addEventListener('close', () => dialogo.remove());
    botonCancelar.addEventListener('click', () => dialogo.close());

    /** Muestra un mensaje de error en el formulario (o lo oculta con null). */
    function mostrarError(mensaje: string | null): void {
        error.textContent = mensaje ?? '';
        error.hidden = mensaje === null;
    }

    /**
     * Validación de formato en la UI. Devuelve el primer problema encontrado,
     * o null si todo está bien. Las reglas de negocio las valida la base.
     */
    function validar(): string | null {
        const pct = Number(porcentaje.input.value);
        if (!nombre.input.value.trim()) return 'Escriba el nombre.';
        if (nombre.input.value.trim().length > 64) return 'El nombre puede tener hasta 64 caracteres.';
        if (!parentesco.input.value) return 'Seleccione el parentesco.';
        if (!Number.isInteger(pct) || pct < 1 || pct > 100) return 'El porcentaje debe ser un número entero entre 1 y 100.';
        if (!esNuevo) return null;
        if (!tipoDoc?.input.value) return 'Seleccione el tipo de documento.';
        if (!/^\d{1,32}$/.test(documento?.input.value.trim() ?? '')) return 'El documento debe tener solo números (hasta 32).';
        if (!nacimiento?.input.value) return 'Indique la fecha de nacimiento.';
        if (nacimiento.input.value > hoy) return 'La fecha de nacimiento no puede ser futura.';
        if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email?.input.value.trim() ?? '')) return 'Escriba un email válido.';
        if (!/^\d{1,20}$/.test(telefono1?.input.value.trim() ?? '') || !/^\d{1,20}$/.test(telefono2?.input.value.trim() ?? '')) {
            return 'Los dos teléfonos son obligatorios y deben tener solo números.';
        }
        return null;
    }

    /** Lee los campos del formulario y arma los datos para la API. */
    function leerDatos(): DatosFormulario {
        const cambio: api.BeneficiarioCambio = {
            nombre: nombre.input.value.trim(),
            idParentezco: Number(parentesco.input.value),
            porcentaje: Number(porcentaje.input.value),
        };
        if (!esNuevo) return cambio;
        return {
            ...cambio,
            idTipoDocuIdentidad: Number(tipoDoc?.input.value),
            valorDocumentoIdentidad: documento?.input.value.trim() ?? '',
            fechaNacimiento: nacimiento?.input.value ?? '',
            email: email?.input.value.trim() ?? '',
            telefono1: telefono1?.input.value.trim() ?? '',
            telefono2: telefono2?.input.value.trim() ?? '',
        };
    }

    formulario.addEventListener('submit', async (evento) => {
        evento.preventDefault();
        const problema = validar();
        if (problema) {
            mostrarError(problema);
            return;
        }
        mostrarError(null);
        botonGuardar.disabled = true;
        botonCancelar.disabled = true;
        botonGuardar.textContent = 'Guardando…';
        try {
            await guardar(leerDatos());
            dialogo.close();
        } catch (e) {
            if (manejarSesionVencida(e)) {
                dialogo.close();
                return;
            }
            mostrarError(textoError(e));
            botonGuardar.disabled = false;
            botonCancelar.disabled = false;
            botonGuardar.textContent = 'Guardar';
        }
    });

    return dialogo;
}

/** Campo de texto con su etiqueta. `atributos` se pasan tal cual al input (type, maxlength, …). */
function campoTexto(
    id: string,
    etiqueta: string,
    valor: string,
    atributos: Record<string, string | number> = {},
): { contenedor: HTMLElement; input: HTMLInputElement } {
    const input = h('input', { id: `campo-${id}`, name: id, type: 'text', required: true, ...atributos });
    input.value = valor;
    const contenedor = h('div', { class: 'campo' }, h('label', { for: `campo-${id}` }, etiqueta), input);
    return { contenedor, input };
}

/** Lista desplegable con su etiqueta, llena con un catálogo. `seleccionado` es el Id elegido. */
function campoLista(
    id: string,
    etiqueta: string,
    opciones: OpcionCatalogo[],
    seleccionado?: number,
): { contenedor: HTMLElement; input: HTMLSelectElement } {
    const input = h(
        'select',
        { id: `campo-${id}`, name: id, required: true },
        h('option', { value: '' }, 'Seleccione…'),
        ...opciones.map((o) => h('option', { value: String(o.Id), selected: o.Id === seleccionado }, o.Nombre)),
    );
    const contenedor = h('div', { class: 'campo' }, h('label', { for: `campo-${id}` }, etiqueta), input);
    return { contenedor, input };
}
