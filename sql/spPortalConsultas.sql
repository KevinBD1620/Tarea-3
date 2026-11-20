USE [CuentaAhorrosDB];
GO
-- spPortalConsultas.sql
-- Consultas del portal del cliente. Un usuario ve solo las cuentas que tiene en
-- UsuarioPuedeVer (el administrador ve todas).
--   1. sp_ListarCuentasUsuario        -> elegir una cuenta
--   2. sp_ConsultarEstadosCuenta      -> estados de cuenta, del más reciente al más antiguo
--   3. sp_ConsultarMovimientosEstado  -> resumen del estado + movimientos cronológicos
-- El login está en spLogin.sql y la edición de beneficiarios en spBeneficiarios.sql.

CREATE OR ALTER PROCEDURE dbo.sp_ListarCuentasUsuario
    @inIdUsuario INT
AS
BEGIN
    SET NOCOUNT ON;

    SELECT c.Id AS IdCuenta,
           c.NumeroCuenta,
           t.Nombre AS TipoCuenta,
           mo.Simbolo AS Moneda,
           c.Saldo
    FROM dbo.Cuenta AS c
    INNER JOIN dbo.TipoCuentaAhorro AS t ON t.Id = c.IdTipoCuentaAhorro
    INNER JOIN dbo.TipoMoneda AS mo ON mo.Id = t.IdTipoMoneda
    WHERE EXISTS (SELECT 1 FROM dbo.Usuario AS u
                  WHERE u.Id = @inIdUsuario AND u.EsAdministrador = 1)
        OR EXISTS (SELECT 1 FROM dbo.UsuarioPuedeVer AS uv
                   WHERE uv.IdUsuario = @inIdUsuario AND uv.IdCuenta = c.Id)
    ORDER BY c.NumeroCuenta;
END
GO

CREATE OR ALTER PROCEDURE dbo.sp_ConsultarEstadosCuenta
    @inNumeroCuenta VARCHAR(20),
    @inIdUsuario    INT,
    @inIP           VARCHAR(45) = NULL
AS
BEGIN
    SET NOCOUNT ON;

    INSERT INTO dbo.BitacoraEvento (IdUsuario, IdTipoOperacion, IP, FechaHora)
    SELECT @inIdUsuario, t.Id, @inIP, GETDATE()
    FROM dbo.TipoOperacion AS t
    WHERE t.Nombre = 'Consultar estado de cuenta';

    -- Además de los saldos, los acumuladores que pide la TP2 para cada línea.
    SELECT ec.Id AS IdEstadoCuenta,
           ec.FechaInicio,
           ec.FechaFin,
           ec.SaldoInicial,
           ec.SaldoFinal,
           ec.SaldoMinimo,
           ec.InteresesAcumulados,
           ec.CantRetiros,
           ec.CantDepositos,
           ec.CantSinpeEntrantes,
           ec.CantSinpeSalientes
    FROM dbo.EstadoCuenta AS ec
    INNER JOIN dbo.Cuenta AS c ON c.Id = ec.IdCuenta
    WHERE c.NumeroCuenta = @inNumeroCuenta
        AND (EXISTS (SELECT 1 FROM dbo.Usuario AS u
                     WHERE u.Id = @inIdUsuario AND u.EsAdministrador = 1)
             OR EXISTS (SELECT 1 FROM dbo.UsuarioPuedeVer AS uv
                        WHERE uv.IdUsuario = @inIdUsuario AND uv.IdCuenta = c.Id))
    ORDER BY ec.FechaFin DESC;
END
GO

CREATE OR ALTER PROCEDURE dbo.sp_ConsultarMovimientosEstado
    @inIdEstadoCuenta   INT,
    @inIdUsuario        INT,
    @inIP               VARCHAR(45) = NULL
AS
BEGIN
    SET NOCOUNT ON;

    INSERT INTO dbo.BitacoraEvento (IdUsuario, IdTipoOperacion, IP, FechaHora)
    SELECT @inIdUsuario, t.Id, @inIP, GETDATE()
    FROM dbo.TipoOperacion AS t
    WHERE t.Nombre = 'Consultar movimientos de estado de cuenta';

    -- Resultado 1: resumen del estado de cuenta
    SELECT ec.FechaInicio,
           ec.FechaFin,
           ec.SaldoMinimo,
           ec.SaldoInicial,
           ec.SaldoFinal,
           ec.CantOperacionesATM,
           ec.CantOperacionesHumano,
           ec.CantSinpeEntrantes + ec.CantSinpeSalientes AS CantOperacionesSinpe,
           mo.Simbolo AS Moneda
    FROM dbo.EstadoCuenta AS ec
    INNER JOIN dbo.Cuenta AS c ON c.Id = ec.IdCuenta
    INNER JOIN dbo.TipoCuentaAhorro AS t ON t.Id = c.IdTipoCuentaAhorro
    INNER JOIN dbo.TipoMoneda AS mo ON mo.Id = t.IdTipoMoneda
    WHERE ec.Id = @inIdEstadoCuenta
        AND (EXISTS (SELECT 1 FROM dbo.Usuario AS u
                     WHERE u.Id = @inIdUsuario AND u.EsAdministrador = 1)
             OR EXISTS (SELECT 1 FROM dbo.UsuarioPuedeVer AS uv
                        WHERE uv.IdUsuario = @inIdUsuario AND uv.IdCuenta = c.Id));

    -- Resultado 2: movimientos del estado, en orden cronológico.
    -- TipoMovimiento y Accion ('Credito'/'Debito') permiten mostrar el tipo
    -- aparte de la descripción y si el monto sumó o restó al saldo.
    SELECT mv.Fecha,
           tm.Nombre AS TipoMovimiento,
           tm.Accion,
           mv.Monto,
           mv.Descripcion,
           mv.NuevoSaldo
    FROM dbo.Movimiento AS mv
    INNER JOIN dbo.EstadoCuenta AS ec ON ec.Id = mv.IdEstadoCuenta
    INNER JOIN dbo.TipoMovimiento AS tm ON tm.Id = mv.IdTipoMovimiento
    WHERE mv.IdEstadoCuenta = @inIdEstadoCuenta
        AND (EXISTS (SELECT 1 FROM dbo.Usuario AS u
                     WHERE u.Id = @inIdUsuario AND u.EsAdministrador = 1)
             OR EXISTS (SELECT 1 FROM dbo.UsuarioPuedeVer AS uv
                        WHERE uv.IdUsuario = @inIdUsuario AND uv.IdCuenta = ec.IdCuenta))
    ORDER BY mv.Fecha, mv.Id;
END
GO