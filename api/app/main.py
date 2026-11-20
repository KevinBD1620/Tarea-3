"""API del portal del cliente. Cada endpoint llama a un SP; no hay SQL suelto aquí.

La capa lógica no valida reglas: solo reenvía los datos al SP y devuelve su respuesta.
Los modelos de Pydantic solo describen la forma del JSON que llega (todos los
campos son opcionales); las reglas (largos, formatos, máximo de beneficiarios)
las revisa el SP.
"""
from datetime import date

import pyodbc
from fastapi import FastAPI, Header, HTTPException, Request
from fastapi.responses import JSONResponse
from pydantic import BaseModel

from .db import ejecutar_sp, mensaje_error_sql, numero_error_sql

app = FastAPI(title="Portal Cuentas de Ahorro")

# Errores de los SPs que tienen un código HTTP propio; el resto de 50000+ es 400.
STATUS_POR_ERROR_SQL = {50401: 401, 50403: 403, 50404: 404}


class LoginBody(BaseModel):
    usuario: str = ""
    clave: str = ""


class BeneficiarioNuevoBody(BaseModel):
    """Datos para agregar un beneficiario (sp_AgregarBeneficiario)."""
    nombre: str | None = None
    idParentezco: int | None = None
    porcentaje: int | None = None
    fechaNacimiento: date | None = None
    idTipoDocuIdentidad: int | None = None
    valorDocumentoIdentidad: str | None = None
    email: str | None = None
    telefono1: str | None = None
    telefono2: str | None = None


class BeneficiarioCambioBody(BaseModel):
    """Datos que se pueden cambiar de un beneficiario (sp_ActualizarBeneficiario)."""
    nombre: str | None = None
    idParentezco: int | None = None
    porcentaje: int | None = None


def id_usuario(x_usuario_id: str | None) -> int:
    """El portal manda el IdUsuario que obtuvo en el login en el header X-Usuario-Id."""
    try:
        return int(x_usuario_id or "")
    except ValueError:
        raise HTTPException(status_code=401, detail="Debe iniciar sesión.")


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
    return JSONResponse(status_code=err.status_code, content={"error": err.detail})


@app.get("/api/health")
def health():
    """Prueba de conexión: devuelve el nombre de la base y cuántos datos tiene."""
    [[resumen]] = ejecutar_sp("dbo.sp_ResumenSimulacion")
    return {"ok": True, **resumen}


@app.post("/api/login")
def login(body: LoginBody, request: Request):
    [usuario] = ejecutar_sp(
        "dbo.sp_Login",
        inNombreUsuario=body.usuario,
        inClave=body.clave,
        inIP=ip(request),
    )
    return usuario[0]


@app.post("/api/logout")
def logout(request: Request, x_usuario_id: str | None = Header(None)):
    ejecutar_sp("dbo.sp_Logout", inIdUsuario=id_usuario(x_usuario_id), inIP=ip(request))
    return {"ok": True}


@app.get("/api/cuentas")
def cuentas(x_usuario_id: str | None = Header(None)):
    [lista] = ejecutar_sp("dbo.sp_ListarCuentasUsuario", inIdUsuario=id_usuario(x_usuario_id))
    return lista


@app.get("/api/cuentas/{numero}/estados")
def estados(numero: str, request: Request, x_usuario_id: str | None = Header(None)):
    [lista] = ejecutar_sp(
        "dbo.sp_ConsultarEstadosCuenta",
        inNumeroCuenta=numero,
        inIdUsuario=id_usuario(x_usuario_id),
        inIP=ip(request),
    )
    return lista


@app.get("/api/estados/{id_estado}")
def detalle_estado(id_estado: int, request: Request, x_usuario_id: str | None = Header(None)):
    resumen, movimientos = ejecutar_sp(
        "dbo.sp_ConsultarMovimientosEstado",
        inIdEstadoCuenta=id_estado,
        inIdUsuario=id_usuario(x_usuario_id),
        inIP=ip(request),
    )
    if not resumen:
        raise HTTPException(status_code=404, detail="Estado de cuenta no encontrado.")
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
        inIdUsuario=id_usuario(x_usuario_id),
    )
    return lista


@app.post("/api/cuentas/{numero}/beneficiarios", status_code=201)
def agregar_beneficiario(
    numero: str,
    body: BeneficiarioNuevoBody,
    request: Request,
    x_usuario_id: str | None = Header(None),
):
    [[nuevo]] = ejecutar_sp(
        "dbo.sp_AgregarBeneficiario",
        inIdUsuario=id_usuario(x_usuario_id),
        inIP=ip(request),
        inNumeroCuenta=numero,
        inNombre=body.nombre,
        inIdParentezco=body.idParentezco,
        inPorcentaje=body.porcentaje,
        inFechaNacimiento=body.fechaNacimiento,
        inIdTipoDocuIdentidad=body.idTipoDocuIdentidad,
        inValorDocumentoIdentidad=body.valorDocumentoIdentidad,
        inEmail=body.email,
        inTelefono1=body.telefono1,
        inTelefono2=body.telefono2,
    )
    return nuevo


@app.put("/api/beneficiarios/{id_beneficiario}")
def actualizar_beneficiario(
    id_beneficiario: int,
    body: BeneficiarioCambioBody,
    request: Request,
    x_usuario_id: str | None = Header(None),
):
    ejecutar_sp(
        "dbo.sp_ActualizarBeneficiario",
        inIdUsuario=id_usuario(x_usuario_id),
        inIP=ip(request),
        inIdBeneficiario=id_beneficiario,
        inNombre=body.nombre,
        inIdParentezco=body.idParentezco,
        inPorcentaje=body.porcentaje,
    )
    return {"ok": True}


@app.delete("/api/beneficiarios/{id_beneficiario}")
def eliminar_beneficiario(id_beneficiario: int, request: Request, x_usuario_id: str | None = Header(None)):
    ejecutar_sp(
        "dbo.sp_EliminarBeneficiario",
        inIdUsuario=id_usuario(x_usuario_id),
        inIP=ip(request),
        inIdBeneficiario=id_beneficiario,
    )
    return {"ok": True}
