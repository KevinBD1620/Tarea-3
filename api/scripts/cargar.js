// Carga los catálogos y corre la simulación completa (Tres.1).
// Es seguro correrlo varias veces: sp_CargarCatalogos solo inserta lo que falta
// y sp_EjecutarSimulacion retoma desde la primera fecha no completada.
//
//   npm run cargar
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { closePool, getPool, sql } from '../src/db.js';

const xmlDir = fileURLToPath(new URL('../../XML/', import.meta.url));

// SQL Server rechaza la declaración encoding="UTF-8" si el texto llega como NVARCHAR.
async function leerXml(nombre) {
    const texto = await readFile(xmlDir + nombre, 'utf8');
    return texto.replace(/^﻿?<\?xml[^>]*\?>\s*/, '');
}

try {
    const pool = await getPool();

    console.log('Cargando catálogos...');
    await pool.request()
        .input('inCatalogosXml', sql.NVarChar(sql.MAX), await leerXml('CatalogosTarea3.xml'))
        .execute('dbo.sp_CargarCatalogos');

    console.log('Corriendo simulación...');
    const inicio = Date.now();
    const req = pool.request();
    req.timeout = 0;
    await req
        .input('inOperacionesXml', sql.NVarChar(sql.MAX), await leerXml('OperacionesTarea3.xml'))
        .execute('dbo.sp_EjecutarSimulacion');
    console.log(`Simulación terminada en ${((Date.now() - inicio) / 1000).toFixed(1)} s`);

    const r = await pool.request().query(`
        SELECT (SELECT COUNT(*) FROM dbo.ProcesoFecha WHERE FlagCompleta = 1) AS FechasProcesadas,
               (SELECT COUNT(*) FROM dbo.Cuenta) AS Cuentas,
               (SELECT COUNT(*) FROM dbo.EstadoCuenta) AS EstadosCuenta,
               (SELECT COUNT(*) FROM dbo.Movimiento) AS Movimientos,
               (SELECT COUNT(*) FROM dbo.Usuario) AS Usuarios`);
    console.table(r.recordset);
} catch (err) {
    console.error('Error:', err.message);
    process.exitCode = 1;
} finally {
    await closePool();
}
