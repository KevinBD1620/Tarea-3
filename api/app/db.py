"""Conexión a SQL Server local con autenticación de Windows (driver ODBC).

La instancia local solo acepta Windows auth y no tiene TCP habilitado;
pyodbc con Trusted_Connection entra por memoria compartida sin tocar el servidor.
"""
import os
import re
from contextlib import contextmanager

import pyodbc
from dotenv import load_dotenv

load_dotenv()

CONNECTION_STRING = os.getenv("DB_CONNECTION_STRING") or (
    f"Driver={{{os.getenv('DB_DRIVER', 'ODBC Driver 18 for SQL Server')}}};"
    f"Server={os.getenv('DB_SERVER', 'localhost')};"
    f"Database={os.getenv('DB_DATABASE', 'CuentaAhorrosDB')};"
    "Trusted_Connection=yes;TrustServerCertificate=yes;"
)


@contextmanager
def conexion():
    # autocommit: cada SP maneja su propia transacción (BEGIN/COMMIT adentro).
    con = pyodbc.connect(CONNECTION_STRING, autocommit=True)
    try:
        yield con
    finally:
        con.close()


def filas(cursor: pyodbc.Cursor) -> list[dict]:
    """Convierte el resultado actual del cursor en una lista de diccionarios."""
    if cursor.description is None:
        return []
    columnas = [c[0] for c in cursor.description]
    return [dict(zip(columnas, fila)) for fila in cursor.fetchall()]


def ejecutar_sp(nombre: str, **params) -> list[list[dict]]:
    """Ejecuta un SP con parámetros con nombre y devuelve todos sus resultados."""
    asignaciones = ", ".join(f"@{p} = ?" for p in params)
    sql = f"EXEC {nombre} {asignaciones}".strip()
    with conexion() as con:
        cursor = con.execute(sql, *params.values())
        resultados = []
        while True:
            if cursor.description is not None:
                resultados.append(filas(cursor))
            if not cursor.nextset():
                break
        return resultados


def numero_error_sql(err: pyodbc.Error) -> int | None:
    """Número de error de SQL Server (ej. 50401 de un THROW) dentro del mensaje ODBC."""
    m = re.search(r"\((\d{5,})\)", str(err))
    return int(m.group(1)) if m else None


def mensaje_error_sql(err: pyodbc.Error) -> str:
    """Texto del error sin los prefijos [Microsoft][ODBC ...][SQL Server]."""
    texto = err.args[1] if len(err.args) > 1 else str(err)
    texto = re.sub(r"^(\s*\[[^\]]*\])+", "", texto)
    return re.sub(r"\s*\(\d+\)\s*(\(SQL\w+\))?\s*$", "", texto).strip()
