"""Carga los catálogos y corre la simulación completa (Tres.1).

Es seguro correrlo varias veces: sp_CargarCatalogos solo inserta lo que falta
y sp_EjecutarSimulacion retoma desde la primera fecha no completada.

    python cargar.py
"""
import re
import sys
import time
from pathlib import Path

import pyodbc

from app.db import conexion, ejecutar_sp, filas, mensaje_error_sql

XML_DIR = Path(__file__).resolve().parent.parent / "XML"


def leer_xml(nombre: str) -> str:
    # SQL Server rechaza la declaración encoding="UTF-8" si el texto llega como NVARCHAR.
    texto = (XML_DIR / nombre).read_text(encoding="utf-8-sig")
    return re.sub(r"^<\?xml[^>]*\?>\s*", "", texto)


def main() -> int:
    sys.stdout.reconfigure(encoding="utf-8")
    try:
        print("Cargando catálogos...")
        ejecutar_sp("dbo.sp_CargarCatalogos", inCatalogosXml=leer_xml("CatalogosTarea3.xml"))

        print("Corriendo simulación...")
        inicio = time.perf_counter()
        ejecutar_sp("dbo.sp_EjecutarSimulacion", inOperacionesXml=leer_xml("OperacionesTarea3.xml"))
        print(f"Simulación terminada en {time.perf_counter() - inicio:.1f} s")

        with conexion() as con:
            [resumen] = filas(con.execute("""
                SELECT (SELECT COUNT(*) FROM dbo.ProcesoFecha WHERE FlagCompleta = 1) AS FechasProcesadas,
                       (SELECT COUNT(*) FROM dbo.Cuenta) AS Cuentas,
                       (SELECT COUNT(*) FROM dbo.EstadoCuenta) AS EstadosCuenta,
                       (SELECT COUNT(*) FROM dbo.Movimiento) AS Movimientos,
                       (SELECT COUNT(*) FROM dbo.Usuario) AS Usuarios"""))
        for clave, valor in resumen.items():
            print(f"  {clave:<17} {valor}")
        return 0
    except pyodbc.Error as err:
        print("Error:", mensaje_error_sql(err), file=sys.stderr)
        return 1


if __name__ == "__main__":
    sys.exit(main())
