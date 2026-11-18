"""API del portal del cliente. Cada endpoint llama a un SP; no hay SQL suelto aquí.

La capa lógica no valida reglas: solo reenvía los datos al SP y devuelve su respuesta.
"""
import pyodbc
from fastapi import FastAPI, Header, HTTPException, Request
from fastapi.responses import JSONResponse
from pydantic import BaseModel

from .db import conexion, ejecutar_sp, filas, mensaje_error_sql, numero_error_sql

app = FastAPI(title="Portal Cuentas de Ahorro")


class LoginBody(BaseModel):
    usuario: str = ""
    clave: str = ""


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
    if numero == 50401:
        status = 401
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
    with conexion() as con:
        r = filas(con.execute("SELECT DB_NAME() AS baseDatos, GETDATE() AS hora"))[0]
    return {"ok": True, **r}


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
