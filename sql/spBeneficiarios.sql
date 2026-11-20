USE [CuentaAhorrosDB];
GO
-- spBeneficiarios.sql
-- Edición de beneficiarios desde el portal (requisito de la TP2):
--   sp_ListarCatalogosBeneficiario -> parentescos y tipos de documento para el formulario
--   sp_ListarBeneficiarios         -> beneficiarios activos de una cuenta
--   sp_AgregarBeneficiario         -> máximo 3 activos por cuenta
--   sp_ActualizarBeneficiario      -> nombre, parentesco o porcentaje
--   sp_EliminarBeneficiario        -> eliminación lógica (FlagActivo = 0 + fecha)
-- Toda la validación está aquí; la capa lógica solo reenvía los datos tal como
-- llegan. Por eso los números y la fecha se reciben como texto y se convierten
-- aquí con TRY_CONVERT: si no son válidos, el SP responde con su propio error.
-- Usan sp_ValidarSesion y fn_UsuarioPuedeVerCuenta, que están en spLogin.sql.
-- Cada cambio se registra en BitacoraEvento con el JSON de antes y de después,
-- en la misma transacción que el cambio.
--
-- Errores que lanzan (THROW):
--   50403 sin acceso a la cuenta        50404 beneficiario no encontrado
--   50410 nombre inválido               50411 parentesco inexistente
--   50412 porcentaje fuera de 1..100    50413 fecha de nacimiento inválida
--   50414 tipo de documento inexistente 50415 documento inválido
--   50416 email inválido                50417 teléfono inválido
--   50418 ya hay 3 beneficiarios        50419 la persona ya es beneficiaria

-- JSON con los datos de un beneficiario, para la bitácora (antes / después).
CREATE OR ALTER FUNCTION dbo.fn_BeneficiarioJson
(
    @inIdBeneficiario INT
)
RETURNS NVARCHAR(MAX)
AS
BEGIN
    RETURN
    (
        SELECT b.Id AS IdBeneficiario,
               c.NumeroCuenta,
               p.ValorDocumentoIdentidad,
               p.Nombre,
               pa.Nombre AS Parentesco,
               b.Porcentaje,
               b.FlagActivo,
               b.FechaDesactivacion
        FROM dbo.Beneficiario AS b
        INNER JOIN dbo.Cuenta AS c ON c.Id = b.IdCuenta
        INNER JOIN dbo.Persona AS p ON p.Id = b.IdPersona
        INNER JOIN dbo.Parentezco AS pa ON pa.Id = b.IdParentezco
        WHERE b.Id = @inIdBeneficiario
        FOR JSON PATH, WITHOUT_ARRAY_WRAPPER
    );
END
GO

-- Catálogos para el formulario: resultado 1 parentescos, resultado 2 tipos de documento.
CREATE OR ALTER PROCEDURE dbo.sp_ListarCatalogosBeneficiario
AS
BEGIN
    SET NOCOUNT ON;

    SELECT pa.Id, pa.Nombre
    FROM dbo.Parentezco AS pa
    ORDER BY pa.Id;

    SELECT td.Id, td.Nombre
    FROM dbo.TipoDocuIdentidad AS td
    ORDER BY td.Id;
END
GO

CREATE OR ALTER PROCEDURE dbo.sp_ListarBeneficiarios
    @inNumeroCuenta VARCHAR(20),
    @inIdUsuario    INT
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

    SELECT b.Id AS IdBeneficiario,
           p.Nombre,
           b.IdParentezco,
           pa.Nombre AS Parentesco,
           b.Porcentaje,
           p.IdTipoDocuIdentidad,
           td.Nombre AS TipoDocumento,
           p.ValorDocumentoIdentidad,
           p.FechaNacimiento,
           p.Email,
           p.Telefono1,
           p.Telefono2
    FROM dbo.Beneficiario AS b
    INNER JOIN dbo.Persona AS p ON p.Id = b.IdPersona
    INNER JOIN dbo.Parentezco AS pa ON pa.Id = b.IdParentezco
    INNER JOIN dbo.TipoDocuIdentidad AS td ON td.Id = p.IdTipoDocuIdentidad
    WHERE b.IdCuenta = @idCuenta
        AND b.FlagActivo = 1
    ORDER BY b.Id;
END
GO

-- Agrega un beneficiario. Si la persona ya existe (mismo documento) se reutiliza
-- tal como está, porque sus datos son compartidos con otras cuentas; si no existe
-- se crea con los datos recibidos.
-- Los parámetros de texto son más largos que las columnas para poder detectar
-- valores demasiado largos en vez de que SQL Server los recorte sin avisar.
CREATE OR ALTER PROCEDURE dbo.sp_AgregarBeneficiario
    @inIdUsuario                INT,
    @inIP                       VARCHAR(45),
    @inNumeroCuenta             VARCHAR(20),
    @inNombre                   VARCHAR(200),
    @inIdParentezco             VARCHAR(50),
    @inPorcentaje               VARCHAR(50),
    @inFechaNacimiento          VARCHAR(50),
    @inIdTipoDocuIdentidad      VARCHAR(50),
    @inValorDocumentoIdentidad  VARCHAR(200),
    @inEmail                    VARCHAR(200),
    @inTelefono1                VARCHAR(200),
    @inTelefono2                VARCHAR(200)
AS
BEGIN
    SET NOCOUNT ON;
    SET XACT_ABORT ON;

    DECLARE @idCuenta           INT;
    DECLARE @idPersona          INT;
    DECLARE @idBeneficiario     INT;
    DECLARE @idParentezco       INT = TRY_CONVERT(INT, @inIdParentezco);
    DECLARE @porcentaje         INT = TRY_CONVERT(INT, @inPorcentaje);
    DECLARE @fechaNacimiento    DATE = TRY_CONVERT(DATE, @inFechaNacimiento, 23);
    DECLARE @idTipoDocumento    INT = TRY_CONVERT(INT, @inIdTipoDocuIdentidad);

    EXEC dbo.sp_ValidarSesion @inIdUsuario;

    SET @inNombre = LTRIM(RTRIM(@inNombre));
    SET @inValorDocumentoIdentidad = LTRIM(RTRIM(@inValorDocumentoIdentidad));
    SET @inEmail = LTRIM(RTRIM(@inEmail));
    SET @inTelefono1 = LTRIM(RTRIM(@inTelefono1));
    SET @inTelefono2 = LTRIM(RTRIM(@inTelefono2));

    SELECT @idCuenta = c.Id
    FROM dbo.Cuenta AS c
    WHERE c.NumeroCuenta = @inNumeroCuenta;

    IF @idCuenta IS NULL OR dbo.fn_UsuarioPuedeVerCuenta(@inIdUsuario, @idCuenta) = 0
        THROW 50403, 'No tiene acceso a esta cuenta.', 1;

    IF @inNombre IS NULL OR @inNombre = '' OR LEN(@inNombre) > 64
        THROW 50410, 'El nombre es obligatorio y puede tener hasta 64 caracteres.', 1;

    IF NOT EXISTS (SELECT 1 FROM dbo.Parentezco WHERE Id = @idParentezco)
        THROW 50411, 'El parentesco seleccionado no existe.', 1;

    IF @porcentaje IS NULL OR @porcentaje < 1 OR @porcentaje > 100
        THROW 50412, 'El porcentaje debe ser un entero entre 1 y 100.', 1;

    IF @fechaNacimiento IS NULL OR @fechaNacimiento > CAST(GETDATE() AS DATE)
        THROW 50413, 'La fecha de nacimiento es obligatoria, debe ser una fecha válida (AAAA-MM-DD) y no puede ser futura.', 1;

    IF NOT EXISTS (SELECT 1 FROM dbo.TipoDocuIdentidad WHERE Id = @idTipoDocumento)
        THROW 50414, 'El tipo de documento seleccionado no existe.', 1;

    IF @inValorDocumentoIdentidad IS NULL OR @inValorDocumentoIdentidad = ''
        OR LEN(@inValorDocumentoIdentidad) > 32
        OR @inValorDocumentoIdentidad LIKE '%[^0-9]%'
        THROW 50415, 'El documento de identidad debe tener solo números, hasta 32 dígitos.', 1;

    IF @inEmail IS NULL OR LEN(@inEmail) > 100
        OR @inEmail NOT LIKE '%_@_%._%' OR @inEmail LIKE '% %'
        THROW 50416, 'El email no tiene un formato válido.', 1;

    IF @inTelefono1 IS NULL OR @inTelefono1 = '' OR LEN(@inTelefono1) > 20 OR @inTelefono1 LIKE '%[^0-9]%'
        OR @inTelefono2 IS NULL OR @inTelefono2 = '' OR LEN(@inTelefono2) > 20 OR @inTelefono2 LIKE '%[^0-9]%'
        THROW 50417, 'Los dos teléfonos son obligatorios y deben tener solo números.', 1;

    IF (SELECT COUNT(*) FROM dbo.Beneficiario
        WHERE IdCuenta = @idCuenta AND FlagActivo = 1) >= 3
        THROW 50418, 'La cuenta ya tiene 3 beneficiarios activos.', 1;

    SELECT @idPersona = p.Id
    FROM dbo.Persona AS p
    WHERE p.ValorDocumentoIdentidad = @inValorDocumentoIdentidad;

    IF @idPersona IS NOT NULL AND EXISTS (SELECT 1 FROM dbo.Beneficiario
                                         WHERE IdCuenta = @idCuenta
                                             AND IdPersona = @idPersona
                                             AND FlagActivo = 1)
        THROW 50419, 'Esa persona ya es beneficiaria de esta cuenta.', 1;

    BEGIN TRANSACTION;

    IF @idPersona IS NULL
    BEGIN
        INSERT INTO dbo.Persona
            (IdTipoDocuIdentidad, ValorDocumentoIdentidad, Nombre, FechaNacimiento,
             Email, Telefono1, Telefono2)
        VALUES
            (@idTipoDocumento, @inValorDocumentoIdentidad, @inNombre, @fechaNacimiento,
             @inEmail, @inTelefono1, @inTelefono2);

        SET @idPersona = SCOPE_IDENTITY();
    END

    INSERT INTO dbo.Beneficiario (IdCuenta, IdPersona, IdParentezco, Porcentaje)
    VALUES (@idCuenta, @idPersona, @idParentezco, @porcentaje);

    SET @idBeneficiario = SCOPE_IDENTITY();

    INSERT INTO dbo.BitacoraEvento (IdUsuario, IdTipoOperacion, IP, FechaHora, DatosAntes, DatosDespues)
    SELECT @inIdUsuario, t.Id, @inIP, GETDATE(), NULL, dbo.fn_BeneficiarioJson(@idBeneficiario)
    FROM dbo.TipoOperacion AS t
    WHERE t.Nombre = 'Agregar beneficiario';

    COMMIT TRANSACTION;

    SELECT @idBeneficiario AS IdBeneficiario;
END
GO

-- Actualiza nombre, parentesco o porcentaje. El nombre es de la persona, así que
-- el cambio se ve en todas las cuentas donde aparece.
-- En la bitácora se registra como "Actualizar porcentaje de beneficiario" si
-- solo cambió el porcentaje, o como "Actualizar beneficiario" en otro caso.
-- Si no cambió nada, no se modifica ni se registra nada.
CREATE OR ALTER PROCEDURE dbo.sp_ActualizarBeneficiario
    @inIdUsuario        INT,
    @inIP               VARCHAR(45),
    @inIdBeneficiario   INT,
    @inNombre           VARCHAR(200),
    @inIdParentezco     VARCHAR(50),
    @inPorcentaje       VARCHAR(50)
AS
BEGIN
    SET NOCOUNT ON;
    SET XACT_ABORT ON;

    DECLARE @idCuenta           INT;
    DECLARE @idPersona          INT;
    DECLARE @nombreActual       VARCHAR(64);
    DECLARE @parentezcoActual   INT;
    DECLARE @porcentajeActual   INT;
    DECLARE @datosAntes         NVARCHAR(MAX);
    DECLARE @tipoOperacion      VARCHAR(50);
    DECLARE @idParentezco       INT = TRY_CONVERT(INT, @inIdParentezco);
    DECLARE @porcentaje         INT = TRY_CONVERT(INT, @inPorcentaje);

    EXEC dbo.sp_ValidarSesion @inIdUsuario;

    SET @inNombre = LTRIM(RTRIM(@inNombre));

    SELECT @idCuenta         = b.IdCuenta,
           @idPersona        = b.IdPersona,
           @nombreActual     = p.Nombre,
           @parentezcoActual = b.IdParentezco,
           @porcentajeActual = b.Porcentaje
    FROM dbo.Beneficiario AS b
    INNER JOIN dbo.Persona AS p ON p.Id = b.IdPersona
    WHERE b.Id = @inIdBeneficiario
        AND b.FlagActivo = 1;

    IF @idCuenta IS NULL OR dbo.fn_UsuarioPuedeVerCuenta(@inIdUsuario, @idCuenta) = 0
        THROW 50404, 'El beneficiario no existe o no pertenece a una de sus cuentas.', 1;

    IF @inNombre IS NULL OR @inNombre = '' OR LEN(@inNombre) > 64
        THROW 50410, 'El nombre es obligatorio y puede tener hasta 64 caracteres.', 1;

    IF NOT EXISTS (SELECT 1 FROM dbo.Parentezco WHERE Id = @idParentezco)
        THROW 50411, 'El parentesco seleccionado no existe.', 1;

    IF @porcentaje IS NULL OR @porcentaje < 1 OR @porcentaje > 100
        THROW 50412, 'El porcentaje debe ser un entero entre 1 y 100.', 1;

    IF @inNombre = @nombreActual
        AND @idParentezco = @parentezcoActual
        AND @porcentaje = @porcentajeActual
        RETURN;

    SET @tipoOperacion = CASE
                             WHEN @inNombre = @nombreActual AND @idParentezco = @parentezcoActual
                             THEN 'Actualizar porcentaje de beneficiario'
                             ELSE 'Actualizar beneficiario'
                         END;

    SET @datosAntes = dbo.fn_BeneficiarioJson(@inIdBeneficiario);

    BEGIN TRANSACTION;

    UPDATE dbo.Persona
    SET Nombre = @inNombre
    WHERE Id = @idPersona
        AND Nombre <> @inNombre;

    UPDATE dbo.Beneficiario
    SET IdParentezco = @idParentezco,
        Porcentaje   = @porcentaje
    WHERE Id = @inIdBeneficiario;

    INSERT INTO dbo.BitacoraEvento (IdUsuario, IdTipoOperacion, IP, FechaHora, DatosAntes, DatosDespues)
    SELECT @inIdUsuario, t.Id, @inIP, GETDATE(), @datosAntes, dbo.fn_BeneficiarioJson(@inIdBeneficiario)
    FROM dbo.TipoOperacion AS t
    WHERE t.Nombre = @tipoOperacion;

    COMMIT TRANSACTION;
END
GO

-- Eliminación lógica: FlagActivo = 0 y se guarda la fecha de desactivación.
CREATE OR ALTER PROCEDURE dbo.sp_EliminarBeneficiario
    @inIdUsuario        INT,
    @inIP               VARCHAR(45),
    @inIdBeneficiario   INT
AS
BEGIN
    SET NOCOUNT ON;
    SET XACT_ABORT ON;

    DECLARE @idCuenta   INT;
    DECLARE @datosAntes NVARCHAR(MAX);

    EXEC dbo.sp_ValidarSesion @inIdUsuario;

    SELECT @idCuenta = b.IdCuenta
    FROM dbo.Beneficiario AS b
    WHERE b.Id = @inIdBeneficiario
        AND b.FlagActivo = 1;

    IF @idCuenta IS NULL OR dbo.fn_UsuarioPuedeVerCuenta(@inIdUsuario, @idCuenta) = 0
        THROW 50404, 'El beneficiario no existe o no pertenece a una de sus cuentas.', 1;

    SET @datosAntes = dbo.fn_BeneficiarioJson(@inIdBeneficiario);

    BEGIN TRANSACTION;

    UPDATE dbo.Beneficiario
    SET FlagActivo         = 0,
        FechaDesactivacion = CAST(GETDATE() AS DATE)
    WHERE Id = @inIdBeneficiario;

    INSERT INTO dbo.BitacoraEvento (IdUsuario, IdTipoOperacion, IP, FechaHora, DatosAntes, DatosDespues)
    SELECT @inIdUsuario, t.Id, @inIP, GETDATE(), @datosAntes, dbo.fn_BeneficiarioJson(@inIdBeneficiario)
    FROM dbo.TipoOperacion AS t
    WHERE t.Nombre = 'Eliminar beneficiario';

    COMMIT TRANSACTION;
END
GO
