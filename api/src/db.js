// Conexión a SQL Server local con autenticación de Windows (driver ODBC).
// La instancia local solo acepta Windows auth y no tiene TCP habilitado,
// por eso se usa msnodesqlv8 en vez del driver tedious.
import 'dotenv/config';
import sql from 'mssql/msnodesqlv8.js';

const connectionString =
    process.env.DB_CONNECTION_STRING ??
    `Driver={${process.env.DB_DRIVER ?? 'ODBC Driver 18 for SQL Server'}};` +
    `Server=${process.env.DB_SERVER ?? 'localhost'};` +
    `Database=${process.env.DB_DATABASE ?? 'CuentaAhorrosDB'};` +
    'Trusted_Connection=yes;TrustServerCertificate=yes;';

let poolPromise;

export function getPool() {
    poolPromise ??= new sql.ConnectionPool({ connectionString }).connect().catch((err) => {
        poolPromise = undefined;
        throw err;
    });
    return poolPromise;
}

export async function closePool() {
    if (poolPromise) {
        const pool = await poolPromise;
        poolPromise = undefined;
        await pool.close();
    }
}

export { sql };
