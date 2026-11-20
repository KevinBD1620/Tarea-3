USE [CuentaAhorrosDB];
GO
-- spPortalConsultas.sql
-- Consultas del portal del cliente. Un usuario ve solo las cuentas que tiene en
-- UsuarioPuedeVer (el administrador ve todas).
--   1. sp_ListarCuentasUsuario        -> elegir una cuenta
--   2. sp_ConsultarEstadosCuenta      -> estados de cuenta, del más reciente al más antiguo
--   3. sp_ConsultarMovimientosEstado  -> resumen del estado + movimientos cronológicos
-- Todos validan la sesión (sp_ValidarSesion) y el acceso (fn_UsuarioPuedeVerCuenta),
-- definidos en spLogin.sql. La edición de beneficiarios está en spBeneficiarios.sql.

CREATE OR ALTER PROCEDURE dbo.sp_ListarCuentasUsuario
    @inIdUsuario INT
AS
BEGIN
    SET NOCOUNT ON;

    EXEC dbo.sp_ValidarSesion @inIdUsuario;

    SELECT c.Id AS IdCuenta,
           c.NumeroCuenta,
           t.Nombre AS TipoCuenta,
           mo.Simbolo AS Moneda,
           c.Saldo
    FROM dbo.Cuenta AS c
    INNER JOIN dbo.TipoCuentaAhorro AS t ON t.Id = c.IdTipoCuentaAhorro
    INNER JOIN dbo.TipoMoneda AS mo ON mo.Id = t.IdTipoMoneda
    WHERE dbo.fn_UsuarioPuedeVerCuenta(@inIdUsuario, c.Id) = 1
    ORDER BY c.NumeroCuenta;
END
GO

-- Si la cuenta no existe o el usuario no la puede ver, lanza 50403.
CREATE OR ALTER PROCEDURE dbo.sp_ConsultarEstadosCuenta
    @inNumeroCuenta VARCHAR(20),
    @inIdUsuario    INT,
    @inIP           VARCHAR(45) = NULL
AS
BEGIN
    SET NOCOUNT ON;

    DECLARE @idCuenta INT;

    EXEC dbo.sp_ValidarSesion @inIdUsuario;

    SELECT @idCuenta = c.Id
    FROM dbo.Cuenta AS c
    WHERE c.NumeroCuenta = @inNumeroCuenta;

    IF @idCuenta IS NULL OR dbo.fn_UsuarioPuedeVerCuenta(@inIdUsuario, @idCuenta) = 0
        THROW 50403, 'No tiene acceso a esta cuenta.', 1;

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
    WHERE ec.IdCuenta = @idCuenta
    ORDER BY ec.FechaFin DESC;
END
GO

-- Si el estado no existe o no es de una cuenta del usuario, lanza 50404.
CREATE OR ALTER PROCEDURE dbo.sp_ConsultarMovimientosEstado
    @inIdEstadoCuenta   INT,
    @inIdUsuario        INT,
    @inIP               VARCHAR(45) = NULL
AS
BEGIN
    SET NOCOUNT ON;

    DECLARE @idCuenta INT;

    EXEC dbo.sp_ValidarSesion @inIdUsuario;

    SELECT @idCuenta = ec.IdCuenta
    FROM dbo.EstadoCuenta AS ec
    WHERE ec.Id = @inIdEstadoCuenta;

    IF @idCuenta IS NULL OR dbo.fn_UsuarioPuedeVerCuenta(@inIdUsuario, @idCuenta) = 0
        THROW 50404, 'El estado de cuenta no existe o no pertenece a una de sus cuentas.', 1;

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
    WHERE ec.Id = @inIdEstadoCuenta;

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
    INNER JOIN dbo.TipoMovimiento AS tm ON tm.Id = mv.IdTipoMovimiento
    WHERE mv.IdEstadoCuenta = @inIdEstadoCuenta
    ORDER BY mv.Fecha, mv.Id;
END
GO
