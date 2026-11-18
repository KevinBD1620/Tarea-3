// API del portal del cliente. Cada endpoint llama a un SP; no hay SQL suelto aquí.
import express from 'express';
import { getPool, sql } from './db.js';

const app = express();
app.use(express.json());

// El portal manda el IdUsuario que obtuvo en el login en este header.
function idUsuario(req) {
    const id = Number.parseInt(req.get('X-Usuario-Id'), 10);
    if (!Number.isInteger(id)) {
        const err = new Error('Debe iniciar sesión.');
        err.status = 401;
        throw err;
    }
    return id;
}

const ip = (req) => req.ip?.replace('::ffff:', '') ?? null;

const route = (fn) => (req, res, next) => fn(req, res).catch(next);

app.get('/api/health', route(async (_req, res) => {
    const pool = await getPool();
    const r = await pool.request().query('SELECT DB_NAME() AS baseDatos, GETDATE() AS hora');
    res.json({ ok: true, ...r.recordset[0] });
}));

app.post('/api/login', route(async (req, res) => {
    const { usuario, clave } = req.body ?? {};
    const pool = await getPool();
    const r = await pool.request()
        .input('inNombreUsuario', sql.VarChar(30), usuario ?? '')
        .input('inClave', sql.VarChar(50), clave ?? '')
        .input('inIP', sql.VarChar(45), ip(req))
        .execute('dbo.sp_Login');
    res.json(r.recordset[0]);
}));

app.post('/api/logout', route(async (req, res) => {
    const pool = await getPool();
    await pool.request()
        .input('inIdUsuario', sql.Int, idUsuario(req))
        .input('inIP', sql.VarChar(45), ip(req))
        .execute('dbo.sp_Logout');
    res.json({ ok: true });
}));

app.get('/api/cuentas', route(async (req, res) => {
    const pool = await getPool();
    const r = await pool.request()
        .input('inIdUsuario', sql.Int, idUsuario(req))
        .execute('dbo.sp_ListarCuentasUsuario');
    res.json(r.recordset);
}));

app.get('/api/cuentas/:numero/estados', route(async (req, res) => {
    const pool = await getPool();
    const r = await pool.request()
        .input('inNumeroCuenta', sql.VarChar(20), req.params.numero)
        .input('inIdUsuario', sql.Int, idUsuario(req))
        .input('inIP', sql.VarChar(45), ip(req))
        .execute('dbo.sp_ConsultarEstadosCuenta');
    res.json(r.recordset);
}));

app.get('/api/estados/:id', route(async (req, res) => {
    const pool = await getPool();
    const r = await pool.request()
        .input('inIdEstadoCuenta', sql.Int, Number.parseInt(req.params.id, 10))
        .input('inIdUsuario', sql.Int, idUsuario(req))
        .input('inIP', sql.VarChar(45), ip(req))
        .execute('dbo.sp_ConsultarMovimientosEstado');
    const [resumen, movimientos] = r.recordsets;
    if (!resumen?.length) return res.status(404).json({ error: 'Estado de cuenta no encontrado.' });
    res.json({ resumen: resumen[0], movimientos });
}));

// Errores: los THROW de los SPs (50000+) son errores de negocio.
app.use((err, _req, res, _next) => {
    const sqlNumber = err.number ?? err.originalError?.info?.number;
    const status = err.status ?? (sqlNumber === 50401 ? 401 : sqlNumber >= 50000 ? 400 : 500);
    if (status === 500) console.error(err);
    res.status(status).json({ error: err.message });
});

const port = Number(process.env.PORT ?? 3000);
app.listen(port, () => console.log(`API escuchando en http://localhost:${port}`));
