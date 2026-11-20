# Plan de trabajo – Tercera Tarea Programada (entrega 20 de noviembre)

Estado de partida: los scripts SQL (tablas, trigger, SPs de movimientos,
estados de cuenta, simulación y consultas del portal) ya existen y están
instalados en `CuentaAhorrosDB` en la instancia local, pero la base está vacía.
Falta el portal web (Tres.2), la corrida de la simulación (Tres.1) y la verificación.

## Día 1 – 18 nov: conexión, datos y API ✅

- [x] API en Python (FastAPI) en `api/` conectada a SQL Server local
      (autenticación de Windows, driver ODBC con `pyodbc`).
- [x] `sql/spLogin.sql`: `sp_Login` y `sp_Logout` (los usuarios vienen en el XML de operaciones).
- [x] Script `python cargar.py`: carga `CatalogosTarea3.xml` y corre la simulación
      con `OperacionesTarea3.xml` (es repetible: no reprocesa fechas completas).
      Resultado: 122 fechas, 10 cuentas, 37 estados de cuenta, 161 movimientos, 10 usuarios.
- [x] Endpoints que llaman a los SPs del portal:
  - `POST /api/login`, `POST /api/logout`
  - `GET /api/cuentas` (sp_ListarCuentasUsuario)
  - `GET /api/cuentas/:numero/estados` (sp_ConsultarEstadosCuenta)
  - `GET /api/estados/:id` (sp_ConsultarMovimientosEstado)
  - El portal manda el IdUsuario del login en el header `X-Usuario-Id`.
- [x] Portal en Vite + TypeScript, con proxy `/api` → API para que el front no tenga problemas de CORS.

Para revisar en los días 2 y 3:
- El primer estado de una cuenta empieza con saldo 0, así que su `SaldoMinimo` queda en 0.
  Hay que confirmar si eso cobra la multa por saldo mínimo en el primer mes.
- `Monto` siempre es positivo. En el portal convendría mostrar si es débito o crédito
  (habría que agregar `TipoMovimiento.Accion` a `sp_ConsultarMovimientosEstado`).
- Las fechas llegan como ISO en UTC, así que en el front se deben mostrar solo como fecha.

## Día 2 – 19 nov: portal web (Tres.2)

- [x] Pantalla de login (sesión guardada en el front con el IdUsuario, en sessionStorage).
- [x] Selección de cuenta (el cliente puede tener varias).
- [x] Lista de estados de cuenta, del más reciente al más antiguo.
- Layout: en el login la imagen del banco cubre la pantalla y el formulario flota
  a la izquierda; en las demás pantallas la imagen se desvanece debajo de la barra
  superior. Las cuentas y los estados se muestran en un masonry grid.
  Código en `web/src/` (`layout.ts`, `masonry.ts`, `vistas/`).
- [x] Detalle del estado (`vistas/detalle.ts`): período, fecha de corte, saldo mínimo,
      saldo inicial/final, cantidad de operaciones ATM, cajero humano y Sinpe.
- [x] Tabla de movimientos en orden cronológico: fecha, descripción, monto (moneda de
      la cuenta, con + o − según cómo cambió el saldo) y nuevo saldo. En celular cada
      movimiento se muestra en dos líneas.
- [x] Logout, manejo de errores (sin sesión, estado ajeno o inexistente, API caída) y estilos.

## Día 3 – 20 nov: verificación y entrega

- [x] Revisar resultados de la simulación contra las reglas del enunciado:
      intereses (tasa anual / 12 sobre saldo mínimo), comisiones por exceso ATM y
      ventana, multa por saldo mínimo, cargo mensual, comisión Sinpe por exceso diario,
      comprobantes según `flagGeneraComprobante`.
- [x] Probar control del proceso masivo (Cuatro), en una base de prueba aparte:
      fecha ya procesada se rechaza (54001), fecha saltada se rechaza (54002),
      un movimiento inválido detiene la fecha y al corregirlo se retoma desde el
      siguiente movimiento sin repetir los aplicados, la simulación retoma desde la
      fecha pendiente y repetirla no agrega movimientos.
- [x] Probar que el trigger abre el primer estado de cuenta (Tres.3).
- [x] Script único de instalación (`sql/instalar.sql`), probado desde cero, y README.
- [x] Commit final. Falta la entrega.
