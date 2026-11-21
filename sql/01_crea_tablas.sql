-- Crear las tablas en CuentaAhorrosDB. Ejecutar después de 00_crear_base.sql.
-- TP3: continúa el modelo de la TP2; solo cambia lo que exigen los XML de la TP3
-- (ver los comentarios marcados con TP3).
USE [CuentaAhorrosDB];
GO
IF EXISTS (SELECT 1 FROM sys.tables)
BEGIN
    ;THROW 50900, 'CuentaAhorrosDB ya contiene tablas. Use una base vacia para esta instalacion.', 1;
END;
GO
SET ANSI_NULLS ON;
SET QUOTED_IDENTIFIER ON;
GO
-- Tablas de catálogo. PK sin identity: se inserta tal cual viene en el XML.

CREATE TABLE dbo.TipoDocuIdentidad
(
    Id      INT NOT NULL,
    Nombre  VARCHAR(30) NOT NULL,
    CONSTRAINT PK_TipoDocuIdentidad PRIMARY KEY (Id)
);

CREATE TABLE dbo.TipoMoneda
(
    Id      INT NOT NULL,
    Nombre  VARCHAR(20) NOT NULL,
    Simbolo NVARCHAR(3) NOT NULL,
    CONSTRAINT PK_TipoMoneda PRIMARY KEY (Id)
);

CREATE TABLE dbo.Parentezco
(
    Id      INT NOT NULL,
    Nombre  VARCHAR(32) NOT NULL,
    CONSTRAINT PK_Parentezco PRIMARY KEY (Id)
);

CREATE TABLE dbo.TipoOperacion
(
    Id      INT NOT NULL,
    Nombre  VARCHAR(50) NOT NULL,
    CONSTRAINT PK_TipoOperacion PRIMARY KEY (Id)
);

-- TP3: catálogo nuevo (Tipos_Movimiento del XML).
-- Accion indica si el movimiento suma ('Credito') o resta ('Debito') al saldo.
-- FlagGeneraComprobante = 1 genera un comprobante al email del dueño de la cuenta.
CREATE TABLE dbo.TipoMovimiento
(
    Id                      INT NOT NULL,
    Nombre                  VARCHAR(50) NOT NULL,
    Accion                  VARCHAR(7) NOT NULL,
    FlagGeneraComprobante   BIT NOT NULL,
    CONSTRAINT PK_TipoMovimiento PRIMARY KEY (Id),
    CONSTRAINT UQ_TipoMovimiento_Nombre UNIQUE (Nombre)
);

-- TP3: el XML trae CargoMensual (ya no CargoAnual), MontoMaxSinpeDiario,
-- ComisionSinpe y TasaInteresAnual (porcentaje; al cierre se divide entre 12).
-- Los montos están en la moneda del tipo de cuenta.
-- ComisionSinpeExceso se cobra por cada envío que supere MontoMaximoSinpeDiario.
CREATE TABLE dbo.TipoCuentaAhorro
(
    Id                      INT NOT NULL,
    Nombre                  VARCHAR(30) NOT NULL,
    IdTipoMoneda            INT NOT NULL,
    SaldoMinimo             MONEY NOT NULL,
    MultaSaldoMin           MONEY NOT NULL,
    CargoServicioMensual    MONEY NOT NULL,
    NumRetirosHumano        INT NOT NULL,
    NumRetirosAutomatico    INT NOT NULL,
    ComisionHumano          MONEY NOT NULL,
    ComisionAutomatico      MONEY NOT NULL,
    MontoMaximoSinpeDiario  MONEY NOT NULL,
    ComisionSinpeExceso     MONEY NOT NULL,
    TasaInteresAnual        DECIMAL(5, 2) NOT NULL,
    CONSTRAINT PK_TipoCuentaAhorro PRIMARY KEY (Id),
    CONSTRAINT FK_TipoCuentaAhorro_TipoMoneda
        FOREIGN KEY (IdTipoMoneda) REFERENCES dbo.TipoMoneda (Id)
);
GO
-- Persona (dueños y beneficiarios comparten esta tabla) y Cuenta.

CREATE TABLE dbo.Persona
(
    Id                          INT IDENTITY (1, 1) NOT NULL,
    IdTipoDocuIdentidad         INT NOT NULL,
    ValorDocumentoIdentidad     VARCHAR(32) NOT NULL,
    Nombre                      VARCHAR(64) NOT NULL,
    FechaNacimiento             DATE NOT NULL,
    Email                       VARCHAR(100) NOT NULL,
    Telefono1                   VARCHAR(20) NOT NULL,
    Telefono2                   VARCHAR(20) NOT NULL,
    CONSTRAINT PK_Persona PRIMARY KEY (Id),
    CONSTRAINT UQ_Persona_ValorDocumentoIdentidad
        UNIQUE (ValorDocumentoIdentidad),
    CONSTRAINT FK_Persona_TipoDocuIdentidad
        FOREIGN KEY (IdTipoDocuIdentidad) REFERENCES dbo.TipoDocuIdentidad (Id)
);

CREATE TABLE dbo.Cuenta
(
    Id                  INT IDENTITY (1, 1) NOT NULL,
    NumeroCuenta        VARCHAR(20) NOT NULL,
    IdPersonaDueno      INT NOT NULL,
    IdTipoCuentaAhorro  INT NOT NULL,
    FechaCreacion       DATE NOT NULL,
    Saldo               MONEY NOT NULL,
    CONSTRAINT PK_Cuenta PRIMARY KEY (Id),
    CONSTRAINT UQ_Cuenta_NumeroCuenta UNIQUE (NumeroCuenta),
    CONSTRAINT FK_Cuenta_Persona
        FOREIGN KEY (IdPersonaDueno) REFERENCES dbo.Persona (Id),
    CONSTRAINT FK_Cuenta_TipoCuentaAhorro
        FOREIGN KEY (IdTipoCuentaAhorro) REFERENCES dbo.TipoCuentaAhorro (Id)
);
GO
-- FlagActivo/FechaDesactivacion implementan la eliminación lógica que pide la spec.

CREATE TABLE dbo.Beneficiario
(
    Id                  INT IDENTITY (1, 1) NOT NULL,
    IdCuenta            INT NOT NULL,
    IdPersona           INT NOT NULL,
    IdParentezco        INT NOT NULL,
    Porcentaje          INT NOT NULL,
    FlagActivo          BIT NOT NULL DEFAULT 1,
    FechaDesactivacion  DATE NULL,
    CONSTRAINT PK_Beneficiario PRIMARY KEY (Id),
    CONSTRAINT FK_Beneficiario_Cuenta
        FOREIGN KEY (IdCuenta) REFERENCES dbo.Cuenta (Id),
    CONSTRAINT FK_Beneficiario_Persona
        FOREIGN KEY (IdPersona) REFERENCES dbo.Persona (Id),
    CONSTRAINT FK_Beneficiario_Parentezco
        FOREIGN KEY (IdParentezco) REFERENCES dbo.Parentezco (Id)
);
GO
-- Estados de cuenta. FechaFin es la fecha de cierre (el estado cubre FechaInicio..FechaFin).
-- TP3: SaldoFinal y SaldoMinimo se mantienen durante el período; al abrir el
-- estado SaldoFinal = SaldoInicial. Se agregan los contadores por canal
-- (ATM y cajero humano) que usa el cobro por exceso y que muestra el portal;
-- las operaciones Sinpe son CantSinpeEntrantes + CantSinpeSalientes.

CREATE TABLE dbo.EstadoCuenta
(
    Id                      INT IDENTITY (1, 1) NOT NULL,
    IdCuenta                INT NOT NULL,
    FechaInicio             DATE NOT NULL,
    FechaFin                DATE NOT NULL,
    SaldoInicial            MONEY NOT NULL,
    SaldoFinal              MONEY NOT NULL,
    SaldoMinimo             MONEY NOT NULL DEFAULT 0,
    InteresesAcumulados     MONEY NOT NULL DEFAULT 0,
    CantRetiros             INT NOT NULL DEFAULT 0,
    CantDepositos           INT NOT NULL DEFAULT 0,
    CantSinpeEntrantes      INT NOT NULL DEFAULT 0,
    CantSinpeSalientes      INT NOT NULL DEFAULT 0,
    CantOperacionesATM      INT NOT NULL DEFAULT 0,
    CantOperacionesHumano   INT NOT NULL DEFAULT 0,
    CONSTRAINT PK_EstadoCuenta PRIMARY KEY (Id),
    CONSTRAINT FK_EstadoCuenta_Cuenta
        FOREIGN KEY (IdCuenta) REFERENCES dbo.Cuenta (Id)
);
GO
-- Usuario, UsuarioPuedeVer (N:N sin acotar en tiempo)
-- y BitacoraEvento (login, logout, altas/bajas/cambios de beneficiarios, consultas).
-- TP3: Usuario apunta a Persona porque los nodos Usuario del XML traen ValorDocId.

CREATE TABLE dbo.Usuario
(
    Id              INT IDENTITY (1, 1) NOT NULL,
    NombreUsuario   VARCHAR(30) NOT NULL,
    Clave           VARCHAR(50) NOT NULL,
    EsAdministrador BIT NOT NULL,
    IdPersona       INT NOT NULL,
    CONSTRAINT PK_Usuario PRIMARY KEY (Id),
    CONSTRAINT UQ_Usuario_NombreUsuario UNIQUE (NombreUsuario),
    CONSTRAINT FK_Usuario_Persona
        FOREIGN KEY (IdPersona) REFERENCES dbo.Persona (Id)
);

CREATE TABLE dbo.UsuarioPuedeVer
(
    IdUsuario   INT NOT NULL,
    IdCuenta    INT NOT NULL,
    CONSTRAINT PK_UsuarioPuedeVer PRIMARY KEY (IdUsuario, IdCuenta),
    CONSTRAINT FK_UsuarioPuedeVer_Usuario
        FOREIGN KEY (IdUsuario) REFERENCES dbo.Usuario (Id),
    CONSTRAINT FK_UsuarioPuedeVer_Cuenta
        FOREIGN KEY (IdCuenta) REFERENCES dbo.Cuenta (Id)
);

CREATE TABLE dbo.BitacoraEvento
(
    Id                  INT IDENTITY (1, 1) NOT NULL,
    IdUsuario           INT NOT NULL,
    IdTipoOperacion     INT NOT NULL,
    IP                  VARCHAR(45) NULL,
    FechaHora           DATETIME NOT NULL DEFAULT GETDATE(),
    DatosAntes          NVARCHAR(MAX) NULL,
    DatosDespues        NVARCHAR(MAX) NULL,
    CONSTRAINT PK_BitacoraEvento PRIMARY KEY (Id),
    CONSTRAINT FK_BitacoraEvento_Usuario
        FOREIGN KEY (IdUsuario) REFERENCES dbo.Usuario (Id),
    CONSTRAINT FK_BitacoraEvento_TipoOperacion
        FOREIGN KEY (IdTipoOperacion) REFERENCES dbo.TipoOperacion (Id)
);
GO
-- TP3: tablas de la simulación.
-- Movimiento: Monto siempre es positivo; el signo lo da TipoMovimiento.Accion.
-- NuevoSaldo es el saldo de la cuenta después de aplicar el movimiento.

CREATE TABLE dbo.Movimiento
(
    Id                  INT IDENTITY (1, 1) NOT NULL,
    IdCuenta            INT NOT NULL,
    IdEstadoCuenta      INT NOT NULL,
    IdTipoMovimiento    INT NOT NULL,
    Fecha               DATE NOT NULL,
    Monto               MONEY NOT NULL,
    Descripcion         VARCHAR(100) NOT NULL,
    NuevoSaldo          MONEY NOT NULL,
    CONSTRAINT PK_Movimiento PRIMARY KEY (Id),
    CONSTRAINT FK_Movimiento_Cuenta
        FOREIGN KEY (IdCuenta) REFERENCES dbo.Cuenta (Id),
    CONSTRAINT FK_Movimiento_EstadoCuenta
        FOREIGN KEY (IdEstadoCuenta) REFERENCES dbo.EstadoCuenta (Id),
    CONSTRAINT FK_Movimiento_TipoMovimiento
        FOREIGN KEY (IdTipoMovimiento) REFERENCES dbo.TipoMovimiento (Id)
);

-- Simula el envío del comprobante por email (la base no envía correos reales).
CREATE TABLE dbo.Comprobante
(
    Id              INT IDENTITY (1, 1) NOT NULL,
    IdMovimiento    INT NOT NULL,
    EmailDestino    VARCHAR(100) NOT NULL,
    Fecha           DATE NOT NULL,
    CONSTRAINT PK_Comprobante PRIMARY KEY (Id),
    CONSTRAINT UQ_Comprobante_Movimiento UNIQUE (IdMovimiento),
    CONSTRAINT FK_Comprobante_Movimiento
        FOREIGN KEY (IdMovimiento) REFERENCES dbo.Movimiento (Id)
);

-- Control del proceso masivo (una fila por fecha procesada).
-- FlagCompleta = 1 impide volver a correr esa fecha.
-- UltimaSecProcesada permite reiniciar a partir de la última operación procesada.
CREATE TABLE dbo.ProcesoFecha
(
    Fecha               DATE NOT NULL,
    FlagCompleta        BIT NOT NULL DEFAULT 0,
    UltimaSecProcesada  INT NOT NULL DEFAULT 0,
    FechaHoraInicio     DATETIME NOT NULL DEFAULT GETDATE(),
    FechaHoraFin        DATETIME NULL,
    CONSTRAINT PK_ProcesoFecha PRIMARY KEY (Fecha)
);
GO