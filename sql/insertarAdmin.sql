USE [CuentaAhorrosDB];
GO
-- Crea un usuario administrador de prueba. Es repetible: si ya existe, no hace nada.
SET NOCOUNT ON;

DECLARE @documento  VARCHAR(32) = '100000001';      -- documento de la persona del admin
DECLARE @usuario    VARCHAR(30) = 'admin';
DECLARE @clave      VARCHAR(50) = 'CambiarEsta123*'; -- cámbiala antes de correr
DECLARE @idPersona  INT;

BEGIN TRANSACTION;

IF NOT EXISTS (SELECT 1 FROM dbo.Persona WHERE ValorDocumentoIdentidad = @documento)
    INSERT INTO dbo.Persona
        (IdTipoDocuIdentidad, ValorDocumentoIdentidad, Nombre, FechaNacimiento,
         Email, Telefono1, Telefono2)
    VALUES
        (1, @documento, 'Administrador del Portal', '1990-01-01',
         'admin@ejemplo.com', '80000000', '20000000');

SELECT @idPersona = Id
FROM dbo.Persona
WHERE ValorDocumentoIdentidad = @documento;

IF NOT EXISTS (SELECT 1 FROM dbo.Usuario WHERE NombreUsuario = @usuario)
    INSERT INTO dbo.Usuario (NombreUsuario, Clave, EsAdministrador, IdPersona)
    VALUES (@usuario, @clave, 1, @idPersona);

COMMIT TRANSACTION;

SELECT u.Id, u.NombreUsuario, u.EsAdministrador, p.Nombre
FROM dbo.Usuario AS u
INNER JOIN dbo.Persona AS p ON p.Id = u.IdPersona
WHERE u.NombreUsuario = @usuario;
GO