# Daily Savings Simulation with XML — SQL Server

Simulation of **daily savings-account activity over a 4-month period**, exchanging and processing data through **XML**, built on **Microsoft SQL Server**. Academic project for *Bases de Datos I* at Instituto Tecnológico de Costa Rica (TEC).

> 🇪🇸 Simulación diaria de cuentas de ahorro durante 4 meses, procesando datos mediante XML en SQL Server.

## Overview

The project simulates how a set of savings accounts behaves day by day across roughly four months, generating and processing the activity through **XML** as the data-exchange format. The emphasis is on **accurate data generation, source-to-target consistency and data quality** across the simulation.

## What it does

- Simulates **daily operations** (deposits, interest, movements) on savings accounts over a ~4-month horizon.
- Uses **XML** to import/export and exchange the simulation data.
- Validates **data consistency and integrity** between the generated data and what is stored.
- Produces the resulting datasets for analysis.

## Tech stack

- **Microsoft SQL Server** — relational engine and XML processing (T-SQL)
- **XML** — data generation and exchange format

## Highlights

- Shredding and generating **XML** inside SQL Server.
- **Data validation** to keep the simulated activity consistent over time.
- Handling a time-series-style dataset across many simulated days.

## How to run

1. Open the project in **SQL Server Management Studio (SSMS)**.
2. Run the schema script to create the tables.
3. Run the simulation / XML-processing scripts to generate and load the daily activity.
4. Query the results to review the 4-month simulation.

## Context

- **Course:** Bases de Datos I — TEC
- **Type:** Team project (2 members)
- **Focus:** XML in SQL Server, data generation, validation and consistency.

## Author

**Kevin Barrantes Delgado** — Computer Engineering student, TEC
[LinkedIn](https://www.linkedin.com/in/kevin-barrantes-delgado-a64463252/) · [GitHub](https://github.com/KevinBD1620)
