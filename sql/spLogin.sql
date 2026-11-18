USE [CuentaAhorrosDB];
GO
-- 10_sp_login.sql
-- Login y logout del portal. Ambos dejan registro en BitacoraEvento.
-- sp_Login devuelve el usuario si la clave coincide; si no, lanza error 50401.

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

    INSERT INTO dbo.BitacoraEvento (IdUsuario, IdTipoOperacion, IP, FechaHora)
    SELECT u.Id, t.Id, @inIP, GETDATE()
    FROM dbo.Usuario AS u
    CROSS JOIN dbo.TipoOperacion AS t
    WHERE u.Id = @inIdUsuario
        AND t.Nombre = 'Logout';
END
GO
