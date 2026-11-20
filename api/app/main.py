"""API del portal del cliente. Cada endpoint llama a un SP; no hay SQL suelto aquí.

La capa lógica no valida nada: reenvía los datos al SP tal como llegan y devuelve
su respuesta. Los cuerpos JSON se leen como diccionarios sin tipos, y los Id de la
URL y del header solo se convierten a número; si no lo son, se manda NULL y el SP
responde con su propio error (sesión inválida, no encontrado, dato inválido).
"""
from typing import Any

import pyodbc
from fastapi import Body, FastAPI, Header, HTTPException, Request
from fastapi.responses import JSONResponse

from .db import ejecutar_sp, mensaje_error_sql, numero_error_sql

app = FastAPI(title="Portal Cuentas de Ahorro")

# Errores de los SPs que tienen un código HTTP propio; el resto de 50000+ es 400.
STATUS_POR_ERROR_SQL = {50401: 401, 50403: 403, 50404: 404}

# Mayor valor que cabe en una columna INT de SQL Server.
MAXIMO_INT = 2_147_483_647

CuerpoJson = dict[str, Any]


def a_entero(valor: str | None) -> int | None:
    """Convierte un Id recibido como texto (URL o header) a número para el SP.

    No decide nada: si el texto no es un número que quepa en INT devuelve None,
    y el SP responde con su propio error.
    """
    if valor is None or not valor.strip().isdigit():
        return None
    numero = int(valor)
    return numero if numero <= MAXIMO_INT else None


def ip(request: Request) -> str | None:
    return request.client.host if request.client else None


@app.exception_handler(pyodbc.Error)
def error_sql(_request: Request, err: pyodbc.Error):
    # Los THROW de los SPs (50000+) son errores de negocio; el resto es error del servidor.
    numero = numero_error_sql(err)
    if numero in STATUS_POR_ERROR_SQL:
        status = STATUS_POR_ERROR_SQL[numero]
    elif numero and numero >= 50000:
        status = 400
    else:
        status = 500
    return JSONResponse(status_code=status, content={"error": mensaje_error_sql(err)})


@app.exception_handler(HTTPException)
def error_http(_request: Request, err: HTTPException):
    # Errores propios de FastAPI (por ejemplo, ruta inexistente) con el mismo formato.
    return JSONResponse(status_code=err.status_code, content={"error": err.detail})


@app.get("/api/health")
def health():
    """Prueba de conexión: devuelve el nombre de la base y cuántos datos tiene."""
    [[resumen]] = ejecutar_sp("dbo.sp_ResumenSimulacion")
    return {"ok": True, **resumen}


@app.post("/api/login")
def login(request: Request, body: CuerpoJson = Body(default_factory=dict)):
    [usuario] = ejecutar_sp(
        "dbo.sp_Login",
        inNombreUsuario=body.get("usuario"),
        inClave=body.get("clave"),
        inIP=ip(request),
    )
    return usuario[0]


@app.post("/api/logout")
def logout(request: Request, x_usuario_id: str | None = Header(None)):
    ejecutar_sp("dbo.sp_Logout", inIdUsuario=a_entero(x_usuario_id), inIP=ip(request))
    return {"ok": True}


@app.get("/api/cuentas")
def cuentas(x_usuario_id: str | None = Header(None)):
    [lista] = ejecutar_sp("dbo.sp_ListarCuentasUsuario", inIdUsuario=a_entero(x_usuario_id))
    return lista


@app.get("/api/cuentas/{numero}/estados")
def estados(numero: str, request: Request, x_usuario_id: str | None = Header(None)):
    [lista] = ejecutar_sp(
        "dbo.sp_ConsultarEstadosCuenta",
        inNumeroCuenta=numero,
        inIdUsuario=a_entero(x_usuario_id),
        inIP=ip(request),
    )
    return lista


@app.get("/api/estados/{id_estado}")
def detalle_estado(id_estado: str, request: Request, x_usuario_id: str | None = Header(None)):
    resumen, movimientos = ejecutar_sp(
        "dbo.sp_ConsultarMovimientosEstado",
        inIdEstadoCuenta=a_entero(id_estado),
        inIdUsuario=a_entero(x_usuario_id),
        inIP=ip(request),
    )
    return {"resumen": resumen[0], "movimientos": movimientos}


@app.get("/api/catalogos/beneficiario")
def catalogos_beneficiario():
    """Parentescos y tipos de documento para el formulario de beneficiarios."""
    parentescos, tipos_documento = ejecutar_sp("dbo.sp_ListarCatalogosBeneficiario")
    return {"parentescos": parentescos, "tiposDocumento": tipos_documento}


@app.get("/api/cuentas/{numero}/beneficiarios")
def beneficiarios(numero: str, x_usuario_id: str | None = Header(None)):
    [lista] = ejecutar_sp(
        "dbo.sp_ListarBeneficiarios",
        inNumeroCuenta=numero,
        inIdUsuario=a_entero(x_usuario_id),
    )
    return lista


@app.post("/api/cuentas/{numero}/beneficiarios", status_code=201)
def agregar_beneficiario(
    numero: str,
    request: Request,
    body: CuerpoJson = Body(default_factory=dict),
    x_usuario_id: str | None = Header(None),
):
    [[nuevo]] = ejecutar_sp(
        "dbo.sp_AgregarBeneficiario",
        inIdUsuario=a_entero(x_usuario_id),
        inIP=ip(request),
        inNumeroCuenta=numero,
        inNombre=body.get("nombre"),
        inIdParentezco=body.get("idParentezco"),
        inPorcentaje=body.get("porcentaje"),
        inFechaNacimiento=body.get("fechaNacimiento"),
        inIdTipoDocuIdentidad=body.get("idTipoDocuIdentidad"),
        inValorDocumentoIdentidad=body.get("valorDocumentoIdentidad"),
        inEmail=body.get("email"),
        inTelefono1=body.get("telefono1"),
        inTelefono2=body.get("telefono2"),
    )
    return nuevo


@app.put("/api/beneficiarios/{id_beneficiario}")
def actualizar_beneficiario(
    id_beneficiario: str,
    request: Request,
    body: CuerpoJson = Body(default_factory=dict),
    x_usuario_id: str | None = Header(None),
):
    ejecutar_sp(
        "dbo.sp_ActualizarBeneficiario",
        inIdUsuario=a_entero(x_usuario_id),
        inIP=ip(request),
        inIdBeneficiario=a_entero(id_beneficiario),
        inNombre=body.get("nombre"),
        inIdParentezco=body.get("idParentezco"),
        inPorcentaje=body.get("porcentaje"),
    )
    return {"ok": True}


@app.delete("/api/beneficiarios/{id_beneficiario}")
def eliminar_beneficiario(id_beneficiario: str, request: Request, x_usuario_id: str | None = Header(None)):
    ejecutar_sp(
        "dbo.sp_EliminarBeneficiario",
        inIdUsuario=a_entero(x_usuario_id),
        inIP=ip(request),
        inIdBeneficiario=a_entero(id_beneficiario),
    )
    return {"ok": True}
