USE [CuentaAhorrosDB];
GO
-- 02_trigger_primer_estado_cuenta.sql
-- Al insertar una cuenta se abre automáticamente su primer estado de cuenta.
-- ajusta al último día cuando el mes siguiente es más corto (31 de marzo
-- cierra el 30 de abril). Los estados siguientes los abre el SP de cierre.

CREATE OR ALTER TRIGGER dbo.trg_Cuenta_AbrirPrimerEstadoCuenta
ON dbo.Cuenta
AFTER INSERT
AS
BEGIN
    SET NOCOUNT ON;

    INSERT INTO dbo.EstadoCuenta
        (IdCuenta, FechaInicio, FechaFin, SaldoInicial, SaldoFinal, SaldoMinimo)
    SELECT i.Id,
           i.FechaCreacion,
           DATEADD(MONTH, 1, i.FechaCreacion),
           i.Saldo,
           i.Saldo,
           i.Saldo
    FROM inserted AS i;
END
GO