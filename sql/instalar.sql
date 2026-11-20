-- instalar.sql
-- Instala toda la base CuentaAhorrosDB en el orden correcto.
--
-- Se ejecuta con sqlcmd desde la RAÍZ del proyecto (las rutas de :r son
-- relativas a la carpeta desde donde se corre el comando):
--
--   sqlcmd -S localhost -E -C -b -f 65001 -i sql/instalar.sql
--
-- -f 65001 hace que sqlcmd lea los archivos como UTF-8; sin eso las tildes
-- de los mensajes y descripciones de los SPs ("Comisión", "está") se dañan.
-- En SSMS hay que activar Query > SQLCMD Mode y abrirlo desde la raíz.
-- creaTablas.sql se detiene si la base ya tiene tablas: es para una base nueva.
-- Después de instalar, la carga de catálogos y la simulación se corren con
-- api/cargar.py (ver README.md).

:on error exit

PRINT '1/11 Base de datos';
:r sql/crearBase.sql
PRINT '2/11 Tablas';
:r sql/creaTablas.sql
PRINT '3/11 Trigger del primer estado de cuenta';
:r sql/trigger.sql
PRINT '4/11 Carga de catálogos';
:r sql/cargarXML.sql
PRINT '5/11 Aplicar movimiento';
:r sql/spAplicarMovimiento.sql
PRINT '6/11 Abrir y cerrar estados de cuenta';
:r sql/spAbrirCerrarCuenta.sql
PRINT '7/11 Procesar fecha';
:r sql/spFecha.sql
PRINT '8/11 Ejecutar simulación';
:r sql/spEjecutarSimulacion.sql
PRINT '9/11 Sesión: login, logout y acceso a cuentas';
:r sql/spLogin.sql
PRINT '10/11 Consultas del portal';
:r sql/spPortalConsultas.sql
PRINT '11/11 Beneficiarios';
:r sql/spBeneficiarios.sql
PRINT 'Instalación terminada.';
