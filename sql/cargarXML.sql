USE [CuentaAhorrosDB];
GO
-- 03_sp_cargar_catalogos.sql
-- Carga los catálogos desde el XML (CatalogosTarea3.xml).
-- Es repetible: cada fila se inserta solo si su Id todavía no existe.
-- Requiere 01_crear_tablas.sql.
--
-- Cómo ejecutarlo (el archivo debe estar en la PC donde corre SQL Server):
--
--   DECLARE @xml XML;
--
--   SELECT @xml = CONVERT(XML, x.BulkColumn)
--   FROM OPENROWSET(
--       BULK 'C:\ruta\CatalogosTarea3.xml', SINGLE_BLOB
--   ) AS x;
--
--   EXEC dbo.sp_CargarCatalogos @inCatalogosXml = @xml;
--
-- Se lee como binario (SINGLE_BLOB) porque el archivo declara encoding="UTF-8".
-- Pasar ese texto como NVARCHAR falla con "unable to switch the encoding".
-- Desde una aplicación, quitar la declaración <?xml ...?> antes de enviarlo.

CREATE OR ALTER PROCEDURE dbo.sp_CargarCatalogos
    @inCatalogosXml XML
AS
BEGIN
    SET NOCOUNT ON;

    IF @inCatalogosXml IS NULL
        OR @inCatalogosXml.exist('/Catalogos') = 0
        THROW 50400, 'El XML debe tener el nodo raíz <Catalogos>.', 1;

    -- Hay varias escrituras: se usa una sola transacción
    BEGIN TRY
        BEGIN TRANSACTION;

        INSERT INTO dbo.TipoDocuIdentidad (Id, Nombre)
        SELECT N.value('(@Id)[1]', 'INT'),
               N.value('(@Nombre)[1]', 'VARCHAR(30)')
        FROM @inCatalogosXml.nodes('/Catalogos/Tipo_Doc/TipoDocuIdentidad') AS X(N)
        WHERE NOT EXISTS (
            SELECT 1
            FROM dbo.TipoDocuIdentidad AS t
            WHERE t.Id = N.value('(@Id)[1]', 'INT')
        );

        INSERT INTO dbo.TipoMoneda (Id, Nombre, Simbolo)
        SELECT N.value('(@Id)[1]', 'INT'),
               N.value('(@Nombre)[1]', 'VARCHAR(20)'),
               N.value('(@Simbolo)[1]', 'NVARCHAR(3)')
        FROM @inCatalogosXml.nodes('/Catalogos/Tipo_Moneda/TipoMoneda') AS X(N)
        WHERE NOT EXISTS (
            SELECT 1
            FROM dbo.TipoMoneda AS t
            WHERE t.Id = N.value('(@Id)[1]', 'INT')
        );

        INSERT INTO dbo.Parentezco (Id, Nombre)
        SELECT N.value('(@Id)[1]', 'INT'),
               N.value('(@Nombre)[1]', 'VARCHAR(32)')
        FROM @inCatalogosXml.nodes('/Catalogos/Parentezcos/Parentezco') AS X(N)
        WHERE NOT EXISTS (
            SELECT 1
            FROM dbo.Parentezco AS p
            WHERE p.Id = N.value('(@Id)[1]', 'INT')
        );

        INSERT INTO dbo.TipoOperacion (Id, Nombre)
        SELECT N.value('(@Id)[1]', 'INT'),
               N.value('(@Nombre)[1]', 'VARCHAR(50)')
        FROM @inCatalogosXml.nodes('/Catalogos/TipoOperacionesBitacora/TipoOperacion') AS X(N)
        WHERE NOT EXISTS (
            SELECT 1
            FROM dbo.TipoOperacion AS t
            WHERE t.Id = N.value('(@Id)[1]', 'INT')
        );

        INSERT INTO dbo.TipoMovimiento (Id, Nombre, Accion, FlagGeneraComprobante)
        SELECT N.value('(@Id)[1]', 'INT'),
               N.value('(@Nombre)[1]', 'VARCHAR(50)'),
               N.value('(@Accion)[1]', 'VARCHAR(7)'),
               N.value('(@flagGeneraComprobante)[1]', 'BIT')
        FROM @inCatalogosXml.nodes('/Catalogos/Tipos_Movimiento/TipoMovimiento') AS X(N)
        WHERE NOT EXISTS (
            SELECT 1
            FROM dbo.TipoMovimiento AS t
            WHERE t.Id = N.value('(@Id)[1]', 'INT')
        );

        -- Depende de TipoMoneda, por eso va después.
        -- Columnas con los nombres de la TP2; los atributos son los del XML:
        -- CargoMensual -> CargoServicioMensual, MontoMaxSinpeDiario ->
        -- MontoMaximoSinpeDiario y ComisionSinpe -> ComisionSinpeExceso.
        INSERT INTO dbo.TipoCuentaAhorro
            (Id, Nombre, IdTipoMoneda, SaldoMinimo, MultaSaldoMin,
             CargoServicioMensual, NumRetirosHumano, NumRetirosAutomatico,
             ComisionHumano, ComisionAutomatico, MontoMaximoSinpeDiario,
             ComisionSinpeExceso, TasaInteresAnual)
        SELECT N.value('(@Id)[1]', 'INT'),
               N.value('(@Nombre)[1]', 'VARCHAR(30)'),
               N.value('(@IdTipoMoneda)[1]', 'INT'),
               N.value('(@SaldoMinimo)[1]', 'MONEY'),
               N.value('(@MultaSaldoMin)[1]', 'MONEY'),
               N.value('(@CargoMensual)[1]', 'MONEY'),
               N.value('(@NumRetirosHumano)[1]', 'INT'),
               N.value('(@NumRetirosAutomatico)[1]', 'INT'),
               N.value('(@ComisionHumano)[1]', 'MONEY'),
               N.value('(@ComisionAutomatico)[1]', 'MONEY'),
               N.value('(@MontoMaxSinpeDiario)[1]', 'MONEY'),
               N.value('(@ComisionSinpe)[1]', 'MONEY'),
               N.value('(@TasaInteresAnual)[1]', 'DECIMAL(5,2)')
        FROM @inCatalogosXml.nodes('/Catalogos/Tipo_Cuenta_Ahorros/TipoCuentaAhorro') AS X(N)
        WHERE NOT EXISTS (
            SELECT 1
            FROM dbo.TipoCuentaAhorro AS t
            WHERE t.Id = N.value('(@Id)[1]', 'INT')
        );

        COMMIT TRANSACTION;
    END TRY
    BEGIN CATCH
        IF @@TRANCOUNT > 0
            ROLLBACK TRANSACTION;

        THROW;
    END CATCH
END
GO