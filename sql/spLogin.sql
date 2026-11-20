USE [CuentaAhorrosDB];
GO
-- spLogin.sql
-- Sesión y acceso del portal:
--   sp_Login / sp_Logout       -> entrar y salir; ambos dejan registro en BitacoraEvento
--   sp_ValidarSesion           -> lanza 50401 si el IdUsuario no corresponde a un usuario
--   fn_UsuarioPuedeVerCuenta   -> 1 si el usuario es administrador o tiene la cuenta asignada
-- Se instala antes de los demás SPs del portal porque todos usan estos dos últimos.

CREATE OR ALTER PROCEDURE dbo.sp_ValidarSesion
    @inIdUsuario INT
AS
BEGIN
    SET NOCOUNT ON;

    IF @inIdUsuario IS NULL
        OR NOT EXISTS (SELECT 1 FROM dbo.Usuario WHERE Id = @inIdUsuario)
        THROW 50401, 'Debe iniciar sesión.', 1;
END
GO

CREATE OR ALTER FUNCTION dbo.fn_UsuarioPuedeVerCuenta
(
    @inIdUsuario    INT,
    @inIdCuenta     INT
)
RETURNS BIT
AS
BEGIN
    RETURN CASE
               WHEN EXISTS (SELECT 1 FROM dbo.Usuario AS u
                            WHERE u.Id = @inIdUsuario AND u.EsAdministrador = 1)
                 OR EXISTS (SELECT 1 FROM dbo.UsuarioPuedeVer AS uv
                            WHERE uv.IdUsuario = @inIdUsuario AND uv.IdCuenta = @inIdCuenta)
               THEN 1
               ELSE 0
           END;
END
GO

-- Devuelve el usuario si la clave coincide (sensible a mayúsculas); si no, lanza 50401.
CREATE OR ALTER PROCEDURE dbo.sp_Login
    @inNombreUsuario    VARCHAR(30),
    @inClave            VARCHAR(50),
    @inIP               VARCHAR(45) = NULL
AS
BEGIN
    SET NOCOUNT ON;

    DECLARE @idUsuario INT;

    SELECT @idUsuario = u.Id
    FROM dbo.Usuario AS u
    WHERE u.NombreUsuario = @inNombreUsuario
        AND u.Clave = @inClave COLLATE Latin1_General_CS_AS;

    IF @idUsuario IS NULL
        THROW 50401, 'Usuario o clave incorrectos.', 1;

    INSERT INTO dbo.BitacoraEvento (IdUsuario, IdTipoOperacion, IP, FechaHora)
    SELECT @idUsuario, t.Id, @inIP, GETDATE()
    FROM dbo.TipoOperacion AS t
    WHERE t.Nombre = 'Login';

    SELECT u.Id AS IdUsuario,
           u.NombreUsuario,
           u.EsAdministrador,
           p.Nombre
    FROM dbo.Usuario AS u
    INNER JOIN dbo.Persona AS p ON p.Id = u.IdPersona
    WHERE u.Id = @idUsuario;
END
GO

CREATE OR ALTER PROCEDURE dbo.sp_Logout
    @inIdUsuario    INT,
    @inIP           VARCHAR(45) = NULL
AS
BEGIN
    SET NOCOUNT ON;

    EXEC dbo.sp_ValidarSesion @inIdUsuario;

    INSERT INTO dbo.BitacoraEvento (IdUsuario, IdTipoOperacion, IP, FechaHora)
    SELECT @inIdUsuario, t.Id, @inIP, GETDATE()
    FROM dbo.TipoOperacion AS t
    WHERE t.Nombre = 'Logout';
END
GO
