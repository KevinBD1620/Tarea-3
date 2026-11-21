-- Crea la base de datos para la tarea 3. Ejecutar primero, conectado a la instancia local.
IF DB_ID(N'CuentaAhorrosDB') IS NULL
    CREATE DATABASE [CuentaAhorrosDB];
GO