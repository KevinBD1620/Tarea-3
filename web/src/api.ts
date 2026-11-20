/**
 * Cliente de la API del portal.
 *
 * Cada función de este archivo corresponde a un endpoint de la API en Python,
 * y cada endpoint llama a un stored procedure. El front no valida reglas de
 * negocio: solo envía los datos y muestra lo que responde la base.
 *
 * En desarrollo, Vite redirige todo lo que empieza con /api a la API
 * (ver vite.config.ts), así que aquí se usan rutas relativas.
 */

/** Usuario que devuelve el login (sp_Login). */
export interface Usuario {
    IdUsuario: number;
    NombreUsuario: string;
    EsAdministrador: boolean;
    /** Nombre completo de la persona dueña del usuario. */
    Nombre: string;
}

/** Cuenta que el usuario puede consultar (sp_ListarCuentasUsuario). */
export interface Cuenta {
    IdCuenta: number;
    NumeroCuenta: string;
    /** Nombre del tipo de cuenta, por ejemplo "Proletario". */
    TipoCuenta: string;
    /** Símbolo de la moneda de la cuenta, por ejemplo "₡" o "$". */
    Moneda: string;
    Saldo: number;
}

/** Fila de la lista de estados de cuenta (sp_ConsultarEstadosCuenta). */
export interface EstadoCuenta {
    IdEstadoCuenta: number;
    /** Fecha en formato AAAA-MM-DD. */
    FechaInicio: string;
    /** Fecha en formato AAAA-MM-DD; es el día de cierre del estado. */
    FechaFin: string;
    SaldoInicial: number;
    SaldoFinal: number;
    SaldoMinimo: number;
    InteresesAcumulados: number;
    CantRetiros: number;
    CantDepositos: number;
    CantSinpeEntrantes: number;
    CantSinpeSalientes: number;
}

/** Beneficiario activo de una cuenta (sp_ListarBeneficiarios). */
export interface Beneficiario {
    IdBeneficiario: number;
    Nombre: string;
    IdParentezco: number;
    /** Nombre del parentesco, por ejemplo "Madre". */
    Parentesco: string;
    /** Porcentaje del saldo que recibe; la suma de todos debería ser 100. */
    Porcentaje: number;
    IdTipoDocuIdentidad: number;
    TipoDocumento: string;
    ValorDocumentoIdentidad: string;
    /** Fecha en formato AAAA-MM-DD. */
    FechaNacimiento: string;
    Email: string;
    Telefono1: string;
    Telefono2: string;
}

/** Elemento de un catálogo (parentescos, tipos de documento). */
export interface OpcionCatalogo {
    Id: number;
    Nombre: string;
}

/** Catálogos que usa el formulario de beneficiarios. */
export interface CatalogosBeneficiario {
    parentescos: OpcionCatalogo[];
    tiposDocumento: OpcionCatalogo[];
}

/** Datos para agregar un beneficiario; la base valida cada campo. */
export interface BeneficiarioNuevo {
    nombre: string;
    idParentezco: number;
    porcentaje: number;
    /** Fecha en formato AAAA-MM-DD. */
    fechaNacimiento: string;
    idTipoDocuIdentidad: number;
    valorDocumentoIdentidad: string;
    email: string;
    telefono1: string;
    telefono2: string;
}

/** Datos que se pueden cambiar de un beneficiario existente. */
export interface BeneficiarioCambio {
    nombre: string;
    idParentezco: number;
    porcentaje: number;
}

/** Resumen de un estado de cuenta (primer resultado de sp_ConsultarMovimientosEstado). */
export interface ResumenEstado {
    /** Fecha en formato AAAA-MM-DD. */
    FechaInicio: string;
    /** Fecha de corte (cierre) en formato AAAA-MM-DD. */
    FechaFin: string;
    SaldoMinimo: number;
    SaldoInicial: number;
    SaldoFinal: number;
    CantOperacionesATM: number;
    CantOperacionesHumano: number;
    /** Envíos más recepciones Sinpe del período. */
    CantOperacionesSinpe: number;
    /** Símbolo de la moneda de la cuenta. */
    Moneda: string;
}

/** Movimiento de un estado de cuenta (segundo resultado de sp_ConsultarMovimientosEstado). */
export interface Movimiento {
    /** Fecha en formato AAAA-MM-DD. */
    Fecha: string;
    /** Nombre del tipo de movimiento del catálogo, por ejemplo "Compra" o "Retiro ATM". */
    TipoMovimiento: string;
    /** 'Credito' si el movimiento sumó al saldo, 'Debito' si restó. */
    Accion: 'Credito' | 'Debito';
    /** Siempre positivo; el signo lo da `Accion`. */
    Monto: number;
    /** Descripción que venía en el XML, por ejemplo "Compra Panadería Musmanni". */
    Descripcion: string;
    /** Saldo de la cuenta después de aplicar el movimiento. */
    NuevoSaldo: number;
}

/** Detalle completo de un estado de cuenta: resumen y movimientos en orden cronológico. */
export interface DetalleEstado {
    resumen: ResumenEstado;
    movimientos: Movimiento[];
}

/**
 * Error devuelto por la API.
 *
 * `status` es el código HTTP: 401 significa que no hay sesión o que el login
 * falló; 0 significa que no se pudo llegar al servidor.
 */
export class ApiError extends Error {
    readonly status: number;

    constructor(status: number, mensaje: string) {
        super(mensaje);
        this.name = 'ApiError';
        this.status = status;
    }
}

interface OpcionesPedido {
    metodo?: 'GET' | 'POST' | 'PUT' | 'DELETE';
    /** Se envía como JSON en el cuerpo del pedido. */
    cuerpo?: unknown;
    /** IdUsuario de la sesión; se manda en el header X-Usuario-Id. */
    idUsuario?: number;
}

/**
 * Hace un pedido a la API y devuelve la respuesta ya convertida de JSON.
 *
 * Si la API responde con error, lanza un ApiError con el mensaje que mandó el
 * SP (la API responde `{ "error": "..." }`). Si el servidor no responde,
 * lanza un ApiError con status 0.
 */
async function pedir<T>(ruta: string, opciones: OpcionesPedido = {}): Promise<T> {
    const headers: Record<string, string> = {};
    if (opciones.cuerpo !== undefined) headers['Content-Type'] = 'application/json';
    if (opciones.idUsuario !== undefined) headers['X-Usuario-Id'] = String(opciones.idUsuario);

    let respuesta: Response;
    try {
        respuesta = await fetch(`/api${ruta}`, {
            method: opciones.metodo ?? 'GET',
            headers,
            body: opciones.cuerpo === undefined ? undefined : JSON.stringify(opciones.cuerpo),
        });
    } catch {
        throw new ApiError(0, 'No se pudo conectar con el servidor.');
    }

    // Si la API está apagada, el proxy de Vite responde sin JSON; por eso se lee como texto.
    const texto = await respuesta.text();
    let datos: unknown = null;
    try {
        datos = texto ? JSON.parse(texto) : null;
    } catch {
        datos = null;
    }

    if (!respuesta.ok) {
        const mensaje =
            datos && typeof datos === 'object' && 'error' in datos && typeof datos.error === 'string'
                ? datos.error
                : 'El servidor no está disponible. Intente de nuevo en unos minutos.';
        throw new ApiError(respuesta.status, mensaje);
    }
    return datos as T;
}

/**
 * Inicia sesión con usuario y clave.
 * Devuelve el usuario si la clave es correcta; si no, lanza ApiError con status 401.
 */
export function login(usuario: string, clave: string): Promise<Usuario> {
    return pedir<Usuario>('/login', { metodo: 'POST', cuerpo: { usuario, clave } });
}

/** Registra el cierre de sesión en la bitácora de la base. */
export function logout(idUsuario: number): Promise<void> {
    return pedir<void>('/logout', { metodo: 'POST', idUsuario });
}

/** Devuelve las cuentas que el usuario puede ver, ordenadas por número de cuenta. */
export function listarCuentas(idUsuario: number): Promise<Cuenta[]> {
    return pedir<Cuenta[]>('/cuentas', { idUsuario });
}

/**
 * Devuelve los estados de una cuenta, del más reciente al más antiguo.
 * Si la cuenta no existe o no es del usuario, lanza ApiError con status 403.
 */
export function listarEstados(idUsuario: number, numeroCuenta: string): Promise<EstadoCuenta[]> {
    return pedir<EstadoCuenta[]>(`/cuentas/${encodeURIComponent(numeroCuenta)}/estados`, { idUsuario });
}

/**
 * Devuelve el resumen y los movimientos de un estado de cuenta.
 * Si el estado no existe o no es de una cuenta del usuario, lanza ApiError con status 404.
 */
export function obtenerDetalleEstado(idUsuario: number, idEstado: number): Promise<DetalleEstado> {
    return pedir<DetalleEstado>(`/estados/${idEstado}`, { idUsuario });
}

/** Parentescos y tipos de documento para llenar las listas del formulario. */
export function obtenerCatalogosBeneficiario(): Promise<CatalogosBeneficiario> {
    return pedir<CatalogosBeneficiario>('/catalogos/beneficiario');
}

/**
 * Devuelve los beneficiarios activos de una cuenta.
 * Si la cuenta no es del usuario, lanza ApiError con status 403.
 */
export function listarBeneficiarios(idUsuario: number, numeroCuenta: string): Promise<Beneficiario[]> {
    return pedir<Beneficiario[]>(`/cuentas/${encodeURIComponent(numeroCuenta)}/beneficiarios`, { idUsuario });
}

/**
 * Agrega un beneficiario a la cuenta. La base rechaza el pedido (ApiError 400)
 * si algún dato es inválido o si la cuenta ya tiene 3 beneficiarios.
 */
export function agregarBeneficiario(
    idUsuario: number,
    numeroCuenta: string,
    datos: BeneficiarioNuevo,
): Promise<{ IdBeneficiario: number }> {
    return pedir(`/cuentas/${encodeURIComponent(numeroCuenta)}/beneficiarios`, {
        metodo: 'POST',
        cuerpo: datos,
        idUsuario,
    });
}

/** Cambia el nombre, el parentesco o el porcentaje de un beneficiario. */
export function actualizarBeneficiario(
    idUsuario: number,
    idBeneficiario: number,
    datos: BeneficiarioCambio,
): Promise<void> {
    return pedir<void>(`/beneficiarios/${idBeneficiario}`, { metodo: 'PUT', cuerpo: datos, idUsuario });
}

/** Elimina un beneficiario (eliminación lógica: queda inactivo con fecha de desactivación). */
export function eliminarBeneficiario(idUsuario: number, idBeneficiario: number): Promise<void> {
    return pedir<void>(`/beneficiarios/${idBeneficiario}`, { metodo: 'DELETE', idUsuario });
}
