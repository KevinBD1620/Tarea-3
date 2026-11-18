USE [CuentaAhorrosDB];
GO
-- 07_sp_procesar_fecha.sql
-- Procesa UNA fecha de la simulación. Recibe el nodo <FechaOperacion> del día
-- Orden: Persona, Cuenta (el trigger abre el primer estado), Beneficiario,
-- Usuario, UsuarioPuedeVer, Movimientos (orden del XML) y cierres de estado.

CREATE OR ALTER PROCEDURE dbo.sp_ProcesarFecha
    @inFecha    DATE,
    @inDiaXml   XML
AS
BEGIN
    SET NOCOUNT ON;
    SET XACT_ABORT ON;

    DECLARE @flagCompleta   BIT;
    DECLARE @ultimaSec      INT = 0;
    DECLARE @sec            INT;
    DECLARE @numeroCuenta   VARCHAR(20);
    DECLARE @tipo           VARCHAR(50);
    DECLARE @monto          MONEY;
    DECLARE @descripcion    VARCHAR(100);
    DECLARE @idCuenta       INT;

    SELECT @flagCompleta = p.FlagCompleta,
           @ultimaSec    = p.UltimaSecProcesada
    FROM dbo.ProcesoFecha AS p
    WHERE p.Fecha = @inFecha;

    IF @flagCompleta = 1
        THROW 54001, 'La fecha ya fue procesada; no se puede repetir.', 1;

    -- La fecha previa debe estar completa (salvo la primera fecha de la simulación)
    IF EXISTS (SELECT 1 FROM dbo.ProcesoFecha WHERE Fecha < @inFecha)
        AND NOT EXISTS (SELECT 1 FROM dbo.ProcesoFecha
                        WHERE Fecha = DATEADD(DAY, -1, @inFecha) AND FlagCompleta = 1)
        THROW 54002, 'La fecha anterior no está completa; debe procesarse primero.', 1;

    IF @flagCompleta IS NULL
    BEGIN
        INSERT INTO dbo.ProcesoFecha (Fecha) VALUES (@inFecha);
        SET @ultimaSec = 0;
    END

    -- 1. Personas, cuentas, beneficiarios, usuarios
    BEGIN TRANSACTION;

    INSERT INTO dbo.Persona
        (IdTipoDocuIdentidad, ValorDocumentoIdentidad, Nombre, FechaNacimiento,
         Email, Telefono1, Telefono2)
    SELECT N.value('(@TipoDocuIdentidad)[1]', 'INT'),
           N.value('(@ValorDocumentoIdentidad)[1]', 'VARCHAR(32)'),
           N.value('(@Nombre)[1]', 'VARCHAR(64)'),
           N.value('(@FechaNacimiento)[1]', 'DATE'),
           N.value('(@Email)[1]', 'VARCHAR(100)'),
           N.value('(@telefono1)[1]', 'VARCHAR(20)'),
           N.value('(@telefono2)[1]', 'VARCHAR(20)')
    FROM @inDiaXml.nodes('/FechaOperacion/Persona') AS X(N)
    WHERE NOT EXISTS
    (
        SELECT 1
        FROM dbo.Persona AS p
        WHERE p.ValorDocumentoIdentidad = N.value('(@ValorDocumentoIdentidad)[1]', 'VARCHAR(32)')
    );

    INSERT INTO dbo.Cuenta (NumeroCuenta, IdPersonaDueno, IdTipoCuentaAhorro, FechaCreacion, Saldo)
    SELECT N.value('(@NumeroCuenta)[1]', 'VARCHAR(20)'),
           p.Id,
           N.value('(@TipoCuentaId)[1]', 'INT'),
           N.value('(@FechaCreacion)[1]', 'DATE'),
           N.value('(@Saldo)[1]', 'MONEY')
    FROM @inDiaXml.nodes('/FechaOperacion/Cuenta') AS X(N)
    INNER JOIN dbo.Persona AS p
        ON p.ValorDocumentoIdentidad = N.value('(@ValorDocumentoIdentidadDelCliente)[1]', 'VARCHAR(32)')
    WHERE NOT EXISTS
    (
        SELECT 1
        FROM dbo.Cuenta AS c
        WHERE c.NumeroCuenta = N.value('(@NumeroCuenta)[1]', 'VARCHAR(20)')
    );

    INSERT INTO dbo.Beneficiario (IdCuenta, IdPersona, IdParentezco, Porcentaje)
    SELECT c.Id,
           p.Id,
           N.value('(@IdParentezco)[1]', 'INT'),
           N.value('(@Porcentaje)[1]', 'INT')
    FROM @inDiaXml.nodes('/FechaOperacion/Beneficiario') AS X(N)
    INNER JOIN dbo.Cuenta AS c
        ON c.NumeroCuenta = N.value('(@NumeroCuenta)[1]', 'VARCHAR(20)')
    INNER JOIN dbo.Persona AS p
        ON p.ValorDocumentoIdentidad = N.value('(@ValorDocumentoIdentidadBeneficiario)[1]', 'VARCHAR(32)')
    WHERE NOT EXISTS
    (
        SELECT 1
        FROM dbo.Beneficiario AS b
        WHERE b.IdCuenta = c.Id
            AND b.IdPersona = p.Id
    );

    INSERT INTO dbo.Usuario (NombreUsuario, Clave, EsAdministrador, IdPersona)
    SELECT N.value('(@User)[1]', 'VARCHAR(30)'),
           N.value('(@Pass)[1]', 'VARCHAR(50)'),
           N.value('(@EsAdministrador)[1]', 'BIT'),
           p.Id
    FROM @inDiaXml.nodes('/FechaOperacion/Usuario') AS X(N)
    INNER JOIN dbo.Persona AS p
        ON p.ValorDocumentoIdentidad = N.value('(@ValorDocId)[1]', 'VARCHAR(32)')
    WHERE NOT EXISTS
    (
        SELECT 1
        FROM dbo.Usuario AS u
        WHERE u.NombreUsuario = N.value('(@User)[1]', 'VARCHAR(30)')
    );

    INSERT INTO dbo.UsuarioPuedeVer (IdUsuario, IdCuenta)
    SELECT u.Id,
           c.Id
    FROM @inDiaXml.nodes('/FechaOperacion/UsuarioPuedeVer') AS X(N)
    INNER JOIN dbo.Usuario AS u
        ON u.NombreUsuario = N.value('(@User)[1]', 'VARCHAR(30)')
    INNER JOIN dbo.Cuenta AS c
        ON c.NumeroCuenta = N.value('(@NumeroCuenta)[1]', 'VARCHAR(20)')
    WHERE NOT EXISTS
    (
        SELECT 1
        FROM dbo.UsuarioPuedeVer AS uv
        WHERE uv.IdUsuario = u.Id
            AND uv.IdCuenta = c.Id
    );

    COMMIT TRANSACTION;

    -- 2. Movimientos, en el orden del XML; cada uno avanza UltimaSecProcesada
    --    en la misma transacción en que se aplica.
    DECLARE cMov CURSOR LOCAL FAST_FORWARD FOR
        SELECT N.value('for $i in . return count(../Movimientos[. << $i]) + 1', 'INT') AS Sec,
               LTRIM(RTRIM(N.value('(@CodigoCuenta)[1]', 'VARCHAR(20)'))),
               LTRIM(RTRIM(N.value('(@Tipo)[1]', 'VARCHAR(50)'))),
               N.value('(@Monto)[1]', 'MONEY'),
               N.value('(@Descripcion)[1]', 'VARCHAR(100)')
        FROM @inDiaXml.nodes('/FechaOperacion/Movimientos') AS X(N)
        ORDER BY Sec;

    OPEN cMov;
    FETCH NEXT FROM cMov INTO @sec, @numeroCuenta, @tipo, @monto, @descripcion;

    WHILE @@FETCH_STATUS = 0
    BEGIN
        IF @sec > @ultimaSec
        BEGIN
            BEGIN TRANSACTION;

            EXEC dbo.sp_AplicarMovimiento @inFecha, @numeroCuenta, @tipo, @monto, @descripcion;

            UPDATE dbo.ProcesoFecha
            SET UltimaSecProcesada = @sec
            WHERE Fecha = @inFecha;

            COMMIT TRANSACTION;
        END

        FETCH NEXT FROM cMov INTO @sec, @numeroCuenta, @tipo, @monto, @descripcion;
    END

    CLOSE cMov;
    DEALLOCATE cMov;

    -- 3. Cierre de los estados de cuenta que vencen hoy
    DECLARE cCierre CURSOR LOCAL FAST_FORWARD FOR
        SELECT ec.IdCuenta
        FROM dbo.EstadoCuenta AS ec
        WHERE ec.FechaFin = @inFecha
        ORDER BY ec.IdCuenta;

    OPEN cCierre;
    FETCH NEXT FROM cCierre INTO @idCuenta;

    WHILE @@FETCH_STATUS = 0
    BEGIN
        EXEC dbo.sp_CerrarEstadoCuenta @inFecha, @idCuenta;

        FETCH NEXT FROM cCierre INTO @idCuenta;
    END

    CLOSE cCierre;
    DEALLOCATE cCierre;

    -- 4. Fecha completa
    UPDATE dbo.ProcesoFecha
    SET FlagCompleta = 1,
        FechaHoraFin = GETDATE()
    WHERE Fecha = @inFecha;
END
GO