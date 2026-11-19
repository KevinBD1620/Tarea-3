/**
 * Pantalla de login.
 *
 * Pide usuario y clave, llama a la API (sp_Login) y, si son correctos, guarda
 * el usuario en la sesión del navegador y pasa a la lista de cuentas.
 *
 * Validación: aquí solo se revisa que los campos no estén vacíos (validación
 * de formato en la capa de UI). Si la clave es correcta o no lo decide la base.
 */
import * as api from '../api.ts';
import { h } from '../dom.ts';
import { navegar, rutas } from '../navegacion.ts';
import { guardarSesion } from '../sesion.ts';
import { textoError } from './comunes.ts';

/** Crea el formulario de login, listo para ponerlo en el lado derecho del layout. */
export function crearVistaLogin(): HTMLElement {
    const campoUsuario = h('input', {
        id: 'usuario',
        name: 'usuario',
        type: 'text',
        autocomplete: 'username',
        autocapitalize: 'none',
        spellcheck: 'false',
        required: true,
        maxlength: 30,
    });
    const campoClave = h('input', {
        id: 'clave',
        name: 'clave',
        type: 'password',
        autocomplete: 'current-password',
        required: true,
        maxlength: 50,
    });
    const error = h('p', { class: 'formulario__error', role: 'alert', hidden: true });
    const boton = h('button', { type: 'submit', class: 'boton boton--primario boton--ancho' }, 'Ingresar');

    const formulario = h(
        'form',
        { class: 'formulario', novalidate: true },
        h('div', { class: 'campo' }, h('label', { for: 'usuario' }, 'Usuario'), campoUsuario),
        h('div', { class: 'campo' }, h('label', { for: 'clave' }, 'Clave'), campoClave),
        error,
        boton,
    );

    /** Muestra un mensaje de error debajo de los campos (o lo oculta si es null). */
    function mostrarError(mensaje: string | null): void {
        error.textContent = mensaje ?? '';
        error.hidden = mensaje === null;
    }

    /**
     * Activa o desactiva el formulario mientras se espera a la API.
     * Mientras está ocupado no se puede volver a enviar (evita doble envío).
     */
    function ocupado(estado: boolean): void {
        boton.disabled = estado;
        campoUsuario.disabled = estado;
        campoClave.disabled = estado;
        boton.textContent = estado ? 'Ingresando…' : 'Ingresar';
    }

    formulario.addEventListener('submit', async (evento) => {
        evento.preventDefault();
        const usuario = campoUsuario.value.trim();
        const clave = campoClave.value;

        if (!usuario || !clave) {
            mostrarError('Escriba su usuario y su clave.');
            (usuario ? campoClave : campoUsuario).focus();
            return;
        }

        mostrarError(null);
        ocupado(true);
        try {
            const datos = await api.login(usuario, clave);
            guardarSesion(datos);
            navegar(rutas.cuentas(), true);
        } catch (e) {
            ocupado(false);
            mostrarError(textoError(e));
            campoClave.value = '';
            campoClave.focus();
        }
    });

    // Al mostrar la pantalla, el cursor queda listo en el campo de usuario.
    queueMicrotask(() => campoUsuario.focus());

    return h(
        'section',
        { class: 'login' },
        h('p', { class: 'cejilla' }, 'Portal del cliente'),
        h('h1', {}, 'Iniciar sesión'),
        h('p', { class: 'login__intro' }, 'Consulte sus cuentas de ahorro y sus estados de cuenta.'),
        formulario,
    );
}
