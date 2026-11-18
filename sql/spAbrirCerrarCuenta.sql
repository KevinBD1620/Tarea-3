USE [CuentaAhorrosDB];
GO
-- 06_sp_abrir_cerrar_estado_cuenta.sql
-- Un estado de cuenta va del día siguiente a la fecha de cierre anterior hasta
-- el mismo día del mes siguiente respecto de la fecha de creación de la cuenta
-- El primero lo abre el trigger.

CREATE OR ALTER PROCEDURE dbo.sp_AbrirEstadoCuenta
    @inIdCuenta     INT,
    @inFechaCierre  DATE
AS
BEGIN
    SET NOCOUNT ON;

    DECLARE @fechaCreacion  DATE;
    DECLARE @saldo          MONEY;

    SELECT @fechaCreacion = c.FechaCreacion,
           @saldo         = c.Saldo
    FROM dbo.Cuenta AS c
    WHERE c.Id = @inIdCuenta;

    INSERT INTO dbo.EstadoCuenta
        (IdCuenta, FechaInicio, FechaFin, SaldoInicial, SaldoFinal, SaldoMinimo)
    VALUES
        (@inIdCuenta,
         DATEADD(DAY, 1, @inFechaCierre),
         DATEADD(MONTH, DATEDIFF(MONTH, @fechaCreacion, @inFechaCierre) + 1, @fechaCreacion),
         @saldo, @saldo, @saldo);
END
GO

-- Cierra el estado de cuenta que vence en @inFecha (si lo hay), genera sus
-- movimientos y abre el del mes siguiente, todo en una transacción:
--   Intereses Mensuales      = SaldoMinimo * TasaInteresAnual / 12 / 100
--   Comision Exceso ATM      = (operaciones ATM - NumRetirosAutomatico) * ComisionAutomatico
--   Comision Exceso Ventana  = (operaciones humano - NumRetirosHumano) * ComisionHumano
--   Multa Saldo Minimo       = si SaldoMinimo del mes < SaldoMinimo del tipo de cuenta
--   Cargo Servicio Mensual
CREATE OR ALTER PROCEDURE dbo.sp_CerrarEstadoCuenta
    @inFecha        DATE,
    @inIdCuenta     INT
AS
BEGIN
    SET NOCOUNT ON;
    SET XACT_ABORT ON;

    DECLARE @numeroCuenta   VARCHAR(20);
    DECLARE @saldoMinimo    MONEY;
    DECLARE @opsATM         INT;
    DECLARE @opsHumano      INT;
    DECLARE @intereses      MONEY = 0;
    DECLARE @cobroATM       MONEY = 0;
    DECLARE @cobroHumano    MONEY = 0;
    DECLARE @multa          MONEY = 0;
    DECLARE @cargo          MONEY;

    SELECT @numeroCuenta = c.NumeroCuenta,
           @saldoMinimo  = ec.SaldoMinimo,
           @opsATM       = ec.CantOperacionesATM,
           @opsHumano    = ec.CantOperacionesHumano,
           @cargo        = t.CargoServicioMensual,
           @intereses    = CASE
                               WHEN ec.SaldoMinimo > 0
                               THEN CONVERT(MONEY, CONVERT(DECIMAL(18, 4), ec.SaldoMinimo) * t.TasaInteresAnual / 12 / 100)
                               ELSE 0
                           END,
           @cobroATM     = CASE
                               WHEN ec.CantOperacionesATM > t.NumRetirosAutomatico
                               THEN (ec.CantOperacionesATM - t.NumRetirosAutomatico) * t.ComisionAutomatico
                               ELSE 0
                           END,
           @cobroHumano  = CASE
                               WHEN ec.CantOperacionesHumano > t.NumRetirosHumano
                               THEN (ec.CantOperacionesHumano - t.NumRetirosHumano) * t.ComisionHumano
                               ELSE 0
                           END,
           @multa        = CASE
                               WHEN ec.SaldoMinimo < t.SaldoMinimo THEN t.MultaSaldoMin
                               ELSE 0
                           END
    FROM dbo.EstadoCuenta AS ec
    INNER JOIN dbo.Cuenta AS c ON c.Id = ec.IdCuenta
    INNER JOIN dbo.TipoCuentaAhorro AS t ON t.Id = c.IdTipoCuentaAhorro
    WHERE ec.IdCuenta = @inIdCuenta
        AND ec.FechaFin = @inFecha;

    IF @numeroCuenta IS NULL
        RETURN;

    BEGIN TRANSACTION;

    IF @intereses > 0
        EXEC dbo.sp_AplicarMovimiento @inFecha, @numeroCuenta, 'Intereses Mensuales',
             @intereses, 'Intereses del mes';

    IF @cobroATM > 0
        EXEC dbo.sp_AplicarMovimiento @inFecha, @numeroCuenta, 'Comision Exceso ATM',
             @cobroATM, 'Comisión por exceso de operaciones en cajero automático';

    IF @cobroHumano > 0
        EXEC dbo.sp_AplicarMovimiento @inFecha, @numeroCuenta, 'Comision Exceso Ventana',
             @cobroHumano, 'Comisión por exceso de operaciones en cajero humano';

    IF @multa > 0
        EXEC dbo.sp_AplicarMovimiento @inFecha, @numeroCuenta, 'Multa Saldo Minimo',
             @multa, 'Multa por saldo mínimo';

    IF @cargo > 0
        EXEC dbo.sp_AplicarMovimiento @inFecha, @numeroCuenta, 'Cargo Servicio Mensual',
             @cargo, 'Cargo por servicio mensual';

    EXEC dbo.sp_AbrirEstadoCuenta @inIdCuenta, @inFecha;

    COMMIT TRANSACTION;
END
GO