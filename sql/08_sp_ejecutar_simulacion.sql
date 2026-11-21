USE [CuentaAhorrosDB];
GO
-- 08_sp_ejecutar_simulacion.sql
-- Recorre TODAS las fechas, una por una y en orden ascendente, desde la primera
-- hasta la última del XML
-- Si una corrida anterior se cayó, retoma en la fecha incompleta; si ya terminó
-- todo, no hace nada (no se repite ninguna fecha).

CREATE OR ALTER PROCEDURE dbo.sp_EjecutarSimulacion
    @inOperacionesXml XML
AS
BEGIN
    SET NOCOUNT ON;
    SET XACT_ABORT ON;

    DECLARE @fecha      DATE;
    DECLARE @fechaMax   DATE;
    DECLARE @diaXml     XML;
    DECLARE @fechaTexto VARCHAR(10);

    SELECT @fecha    = MIN(CONVERT(DATE, N.value('(@Fecha)[1]', 'VARCHAR(10)'), 23)),
           @fechaMax = MAX(CONVERT(DATE, N.value('(@Fecha)[1]', 'VARCHAR(10)'), 23))
    FROM @inOperacionesXml.nodes('/Operaciones/FechaOperacion') AS X(N);

    -- Punto de arranque: fecha incompleta, o la siguiente a la última completa
    SELECT @fecha = COALESCE((SELECT MIN(Fecha) FROM dbo.ProcesoFecha WHERE FlagCompleta = 0),
                             (SELECT DATEADD(DAY, 1, MAX(Fecha)) FROM dbo.ProcesoFecha),
                             @fecha);

    WHILE @fecha <= @fechaMax
    BEGIN
        SET @fechaTexto = CONVERT(VARCHAR(10), @fecha, 23);
        SET @diaXml = @inOperacionesXml.query('/Operaciones/FechaOperacion[@Fecha=sql:variable("@fechaTexto")]');

        EXEC dbo.sp_ProcesarFecha @fecha, @diaXml;

        SET @fecha = DATEADD(DAY, 1, @fecha);
    END
END
GO
-- Resumen de lo que hay en la base después de la simulación.
-- Lo usan cargar.py (al terminar la carga) y /api/health (prueba de conexión).
CREATE OR ALTER PROCEDURE dbo.sp_ResumenSimulacion
AS
BEGIN
    SET NOCOUNT ON;

    SELECT DB_NAME() AS BaseDatos,
           (SELECT COUNT(*) FROM dbo.ProcesoFecha WHERE FlagCompleta = 1) AS FechasProcesadas,
           (SELECT COUNT(*) FROM dbo.Cuenta) AS Cuentas,
           (SELECT COUNT(*) FROM dbo.EstadoCuenta) AS EstadosCuenta,
           (SELECT COUNT(*) FROM dbo.Movimiento) AS Movimientos,
           (SELECT COUNT(*) FROM dbo.Usuario) AS Usuarios;
END
GO
