USE [CuentaAhorrosDB];
GO
-- 04_sp_aplicar_movimiento.sql
-- Aplica UN movimiento a una cuenta, todo en una transacción: actualiza el saldo de la cuenta, el estado de cuenta que cubre la fecha,
-- Si es un Retiro Sinpe que hace superar el monto máximo diario sin comisión,también se aplica un movimiento 'Comision Sinpe'

CREATE OR ALTER PROCEDURE dbo.sp_AplicarMovimiento
    @inFecha            DATE,
    @inNumeroCuenta     VARCHAR(20),
    @inTipoMovimiento   VARCHAR(50),
    @inMonto            MONEY,
    @inDescripcion      VARCHAR(100)
AS
BEGIN
    SET NOCOUNT ON;
    SET XACT_ABORT ON;

    DECLARE @idCuenta           INT;
    DECLARE @idTipoCuenta       INT;
    DECLARE @saldo              MONEY;
    DECLARE @email              VARCHAR(100);
    DECLARE @idEstadoCuenta     INT;
    DECLARE @idTipoMovimiento   INT;
    DECLARE @accion             VARCHAR(7);
    DECLARE @flagComprobante    BIT;
    DECLARE @nuevoSaldo         MONEY;
    DECLARE @idMovimiento       INT;
    DECLARE @limiteSinpe        MONEY;
    DECLARE @comisionSinpe      MONEY;
    DECLARE @acumuladoSinpe     MONEY;
    DECLARE @flagCobrarSinpe    BIT = 0;

    SELECT @idCuenta     = c.Id,
           @idTipoCuenta = c.IdTipoCuentaAhorro,
           @saldo        = c.Saldo,
           @email        = p.Email
    FROM dbo.Cuenta AS c
    INNER JOIN dbo.Persona AS p ON p.Id = c.IdPersonaDueno
    WHERE c.NumeroCuenta = @inNumeroCuenta;

    IF @idCuenta IS NULL
        THROW 53002, 'La cuenta indicada no existe.', 1;

    SELECT @idTipoMovimiento = t.Id,
           @accion           = t.Accion,
           @flagComprobante  = t.FlagGeneraComprobante
    FROM dbo.TipoMovimiento AS t
    WHERE t.Nombre = @inTipoMovimiento;

    IF @idTipoMovimiento IS NULL
        THROW 53004, 'El tipo de movimiento no existe.', 1;

    SELECT @idEstadoCuenta = ec.Id
    FROM dbo.EstadoCuenta AS ec
    WHERE ec.IdCuenta = @idCuenta
        AND ec.FechaInicio <= @inFecha
        AND ec.FechaFin >= @inFecha;

    IF @idEstadoCuenta IS NULL
        THROW 53005, 'No hay un estado de cuenta que cubra esa fecha.', 1;

    -- se toma en cuenta si supera el limite
    IF @inTipoMovimiento = 'Retiro Sinpe'
    BEGIN
        SELECT @limiteSinpe   = t.MontoMaximoSinpeDiario,
               @comisionSinpe = t.ComisionSinpeExceso
        FROM dbo.TipoCuentaAhorro AS t
        WHERE t.Id = @idTipoCuenta;

        SELECT @acumuladoSinpe = ISNULL(SUM(m.Monto), 0)
        FROM dbo.Movimiento AS m
        WHERE m.IdCuenta = @idCuenta
            AND m.IdTipoMovimiento = @idTipoMovimiento
            AND m.Fecha = @inFecha;

        IF @acumuladoSinpe + @inMonto > @limiteSinpe
            SET @flagCobrarSinpe = 1;
    END

    BEGIN TRANSACTION;

    SET @nuevoSaldo = CASE
                          WHEN @accion = 'Credito' THEN @saldo + @inMonto
                          ELSE @saldo - @inMonto
                      END;

    UPDATE dbo.Cuenta
    SET Saldo = @nuevoSaldo
    WHERE Id = @idCuenta;

    UPDATE dbo.EstadoCuenta
    SET SaldoFinal            = @nuevoSaldo,
        SaldoMinimo           = CASE WHEN @nuevoSaldo < SaldoMinimo THEN @nuevoSaldo ELSE SaldoMinimo END,
        InteresesAcumulados   = InteresesAcumulados
                                + CASE WHEN @inTipoMovimiento = 'Intereses Mensuales' THEN @inMonto ELSE 0 END,
        CantRetiros           = CantRetiros
                                + CASE WHEN @inTipoMovimiento IN ('Retiro ATM', 'Retiro Ventana') THEN 1 ELSE 0 END,
        CantDepositos         = CantDepositos
                                + CASE WHEN @inTipoMovimiento IN ('Deposito ATM', 'Deposito Ventana') THEN 1 ELSE 0 END,
        CantSinpeEntrantes    = CantSinpeEntrantes
                                + CASE WHEN @inTipoMovimiento = 'Deposito Sinpe' THEN 1 ELSE 0 END,
        CantSinpeSalientes    = CantSinpeSalientes
                                + CASE WHEN @inTipoMovimiento = 'Retiro Sinpe' THEN 1 ELSE 0 END,
        CantOperacionesATM    = CantOperacionesATM
                                + CASE WHEN @inTipoMovimiento IN ('Retiro ATM', 'Deposito ATM') THEN 1 ELSE 0 END,
        CantOperacionesHumano = CantOperacionesHumano
                                + CASE WHEN @inTipoMovimiento IN ('Retiro Ventana', 'Deposito Ventana') THEN 1 ELSE 0 END
    WHERE Id = @idEstadoCuenta;

    INSERT INTO dbo.Movimiento
        (IdCuenta, IdEstadoCuenta, IdTipoMovimiento, Fecha, Monto, Descripcion, NuevoSaldo)
    VALUES
        (@idCuenta, @idEstadoCuenta, @idTipoMovimiento, @inFecha, @inMonto,
         @inDescripcion, @nuevoSaldo);

    SET @idMovimiento = SCOPE_IDENTITY();

    IF @flagComprobante = 1
        INSERT INTO dbo.Comprobante (IdMovimiento, EmailDestino, Fecha)
        VALUES (@idMovimiento, @email, @inFecha);

    IF @flagCobrarSinpe = 1
        EXEC dbo.sp_AplicarMovimiento @inFecha, @inNumeroCuenta, 'Comision Sinpe',
             @comisionSinpe, 'Comisión por exceso del límite diario Sinpe';

    COMMIT TRANSACTION;
END
GO