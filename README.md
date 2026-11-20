# Tercera Tarea Programada – Cuentas de Ahorro

Base de Datos 1 – ITCR. Simulación de la operación diaria de cuentas de ahorro en
SQL Server (creación de cuentas, movimientos, estados de cuenta) y un portal web
para que el cliente consulte sus estados de cuenta y movimientos.

## Estructura

```
sql/    Scripts de la base de datos (tablas, trigger, SPs)
XML/    Datos de entrada: catálogos y operaciones de la simulación
api/    API en Python (FastAPI) que llama a los SPs del portal
web/    Portal web (Vite + TypeScript)
```

## Requisitos

- SQL Server (probado con SQL Server 2025 Developer, instancia por defecto en `localhost`)
- [ODBC Driver 18 for SQL Server](https://learn.microsoft.com/sql/connect/odbc/download-odbc-driver-for-sql-server)
- `sqlcmd` (o SQL Server Management Studio)
- Python 3.11 o superior (probado con Python 3.14)
- Node.js 20 o superior, solo para el portal (probado con Node 24)
- Windows: la API se conecta con autenticación de Windows usando el driver ODBC (`pyodbc`)

## 1. Crear la base de datos

La forma más simple es correr `sql/instalar.sql`, que ejecuta todos los scripts en orden.
Desde la **raíz del proyecto**:

```bash
sqlcmd -S localhost -E -C -b -f 65001 -i sql/instalar.sql
```

`-f 65001` es necesario para que las tildes de los SPs se instalen bien. En SSMS se puede
abrir `sql/instalar.sql` con *Query > SQLCMD Mode* activado. `creaTablas.sql` falla a
propósito si la base ya tiene tablas, así que esto es para una base nueva.

Si se prefiere correr los scripts uno por uno, el orden es este:

| # | Script | Contenido |
|---|--------|-----------|
| 1 | `sql/crearBase.sql` | Crea `CuentaAhorrosDB` |
| 2 | `sql/creaTablas.sql` | Tablas |
| 3 | `sql/trigger.sql` | Trigger que abre el primer estado de cuenta |
| 4 | `sql/cargarXML.sql` | `sp_CargarCatalogos` |
| 5 | `sql/spAplicarMovimiento.sql` | `sp_AplicarMovimiento` |
| 6 | `sql/spAbrirCerrarCuenta.sql` | `sp_AbrirEstadoCuenta`, `sp_CerrarEstadoCuenta` |
| 7 | `sql/spFecha.sql` | `sp_ProcesarFecha` |
| 8 | `sql/spEjecutarSimulacion.sql` | `sp_EjecutarSimulacion` |
| 9 | `sql/spLogin.sql` | `sp_Login`, `sp_Logout`, validación de sesión y de acceso a cuentas |
| 10 | `sql/spPortalConsultas.sql` | Consultas del portal |
| 11 | `sql/spBeneficiarios.sql` | Listar, agregar, actualizar y eliminar beneficiarios |


## 2. Configurar la conexión de la API

Por defecto la API usa `localhost`, la base `CuentaAhorrosDB`, el driver
`ODBC Driver 18 for SQL Server` y autenticación de Windows. Si tu instancia es
distinta (por ejemplo `localhost\SQLEXPRESS`), copia `api/.env.example` a `api/.env` y ajústalo:

```
DB_SERVER=localhost
DB_DATABASE=CuentaAhorrosDB
DB_DRIVER=ODBC Driver 18 for SQL Server
```

También se puede dar la cadena completa con `DB_CONNECTION_STRING`.

## 3. Preparar el entorno de Python

Dentro de `api/` se crea un entorno virtual y se instalan las dependencias (una sola vez):

```bash
cd api
python -m venv .venv
.venv/Scripts/python -m pip install -r requirements.txt
```

En PowerShell o CMD la ruta del intérprete es `.venv\Scripts\python`.

## 4. Cargar catálogos y correr la simulación

Desde `api/`:

```bash
.venv/Scripts/python cargar.py
```

Esto carga `XML/CatalogosTarea3.xml` y procesa `XML/OperacionesTarea3.xml` fecha por fecha
(1 de marzo a 30 de junio de 2026). Al final muestra un resumen; con los XML incluidos da
122 fechas, 10 cuentas, 37 estados de cuenta y 161 movimientos.

Se puede correr varias veces: las fechas ya completas no se vuelven a procesar,
y si una corrida se cae, la siguiente retoma desde donde quedó.

### Control del proceso masivo

- Cada fecha queda registrada en `ProcesoFecha`; una fecha completa no se vuelve a
  procesar (`sp_ProcesarFecha` lanza el error 54001).
- No se puede procesar una fecha si la anterior no está completa (error 54002);
  `sp_EjecutarSimulacion` siempre empieza por la primera fecha pendiente.
- Cada movimiento se aplica en su propia transacción junto con
  `ProcesoFecha.UltimaSecProcesada`. Si una fecha falla a medias, al volver a
  correrla se retoma desde el movimiento siguiente al último aplicado, sin repetir
  los anteriores.

## 5. Levantar la API y el portal

En dos terminales. La API, desde `api/`:

```bash
.venv/Scripts/python -m uvicorn app.main:app --reload --port 8000
```

El portal, desde `web/`:

```bash
npm install
npm run dev
```

- API: http://localhost:8000 (prueba: http://localhost:8000/api/health,
  documentación interactiva en http://localhost:8000/docs)
- Portal: http://localhost:5173 (Vite redirige `/api` a la API)
- `npm run build` en `web/` revisa los tipos con TypeScript y genera la versión final en `web/dist`.

Los usuarios y sus claves vienen en los nodos `<Usuario>` de `XML/OperacionesTarea3.xml`.

### Pantallas del portal

| Ruta | Pantalla |
|------|----------|
| `#/login` | Inicio de sesión |
| `#/cuentas` | Cuentas que el usuario puede consultar |
| `#/cuentas/:numero` | Estados de cuenta, del más reciente al más antiguo |
| `#/cuentas/:numero/estados/:id` | Detalle: saldos, operaciones ATM/cajero humano/Sinpe y movimientos |
| `#/cuentas/:numero/beneficiarios` | Beneficiarios: agregar (máximo 3), editar nombre, parentesco o porcentaje, eliminar; alerta si los porcentajes no suman 100 |

Toda validación está en los SPs, incluida la sesión (`sp_ValidarSesion`): la API reenvía
los datos tal como llegan, sin tipos ni reglas, y los SPs convierten y validan. En el portal
solo se revisa el formato de los campos antes de enviarlos. Cada cambio a un beneficiario
queda en `BitacoraEvento` con el JSON de antes y de después.

## Endpoints de la API

Todos menos `login` y `health` requieren el header `X-Usuario-Id` con el `IdUsuario`
que devuelve el login.

| Método | Ruta | SP |
|--------|------|----|
| GET | `/api/health` | `sp_ResumenSimulacion` (prueba de conexión) |
| POST | `/api/login` (`{ "usuario", "clave" }`) | `sp_Login` |
| POST | `/api/logout` | `sp_Logout` |
| GET | `/api/cuentas` | `sp_ListarCuentasUsuario` |
| GET | `/api/cuentas/:numero/estados` | `sp_ConsultarEstadosCuenta` |
| GET | `/api/estados/:id` | `sp_ConsultarMovimientosEstado` |
| GET | `/api/catalogos/beneficiario` | `sp_ListarCatalogosBeneficiario` |
| GET | `/api/cuentas/:numero/beneficiarios` | `sp_ListarBeneficiarios` |
| POST | `/api/cuentas/:numero/beneficiarios` | `sp_AgregarBeneficiario` |
| PUT | `/api/beneficiarios/:id` | `sp_ActualizarBeneficiario` |
| DELETE | `/api/beneficiarios/:id` | `sp_EliminarBeneficiario` (eliminación lógica) |

## Problemas comunes

- **`Data source name not found`**: falta el ODBC Driver 18, o el nombre en `DB_DRIVER`
  no coincide con el instalado (en PowerShell se ven con `Get-OdbcDriver`).
- **`Login failed`**: tu usuario de Windows no tiene acceso a la instancia.
- **`CuentaAhorrosDB ya contiene tablas`**: `creaTablas.sql` se corre sobre una base vacía.
  Para reinstalar, borra la base y vuelve al paso 1.
- **Tildes dañadas en mensajes o descripciones ("Comisi�n")**: los scripts se instalaron
  con `sqlcmd` sin `-f 65001`. Vuelve a correr los scripts de los SPs con esa opción.
- **`ModuleNotFoundError: No module named 'pyodbc'`** (o `fastapi`): se está usando el Python
  global en vez del entorno virtual. Usa `.venv/Scripts/python` desde `api/`.
- **El portal no llega a la API**: revisa que la API esté corriendo en el puerto 8000 y
  reinicia Vite si estaba abierto antes de cambiar `web/vite.config.ts`.
