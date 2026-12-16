/* =====================================================================
   Задание 2. Создание базы данных по ER-диаграмме
   Автор: студент группы ИСП9-31 Бобров Н.С.
   СУБД:  Microsoft SQL Server 2022 Express (localhost\SQLEXPRESS)

   Шаг 1 из 4. Создание пустой базы данных.
   Скрипт можно запускать повторно: существующая база не удаляется.
   ===================================================================== */

USE [master];
GO

IF DB_ID(N'ER_Studio') IS NULL
BEGIN
    CREATE DATABASE [ER_Studio]
        COLLATE Cyrillic_General_CI_AS;
    PRINT N'База данных ER_Studio создана.';
END
ELSE
    PRINT N'База данных ER_Studio уже существует — создание пропущено.';
GO

ALTER DATABASE [ER_Studio] SET RECOVERY SIMPLE;
GO

USE [ER_Studio];
GO

PRINT N'Текущая база данных: ' + DB_NAME();
GO
