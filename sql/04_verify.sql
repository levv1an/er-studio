/* =====================================================================
   Задание 2. Создание базы данных по ER-диаграмме
   Автор: студент группы ИСП9-31 Бобров Н.С.
   СУБД:  Microsoft SQL Server 2022 Express (localhost\SQLEXPRESS)

   Шаг 4 из 4. Проверка результата.
   Скрипт ничего не изменяет: показывает структуру, ограничения,
   импортированные данные и проверяет, что ограничения работают.
   ===================================================================== */

USE [ER_Studio];
GO

SET NOCOUNT ON;
SET QUOTED_IDENTIFIER ON;
SET ANSI_NULLS ON;
GO

PRINT N'===== 1. Таблицы и количество записей =====';

SELECT  t.name                                              AS [Таблица],
        (SELECT SUM(p.rows)
         FROM sys.partitions AS p
         WHERE p.object_id = t.object_id AND p.index_id IN (0, 1)) AS [Записей]
FROM sys.tables AS t
WHERE t.schema_id = SCHEMA_ID(N'dbo')
ORDER BY t.name;
GO

PRINT N'';
PRINT N'===== 2. Связи между таблицами =====';

SELECT  fk.name                                          AS [Ограничение],
        OBJECT_NAME(fk.parent_object_id)                 AS [Дочерняя таблица],
        COL_NAME(fkc.parent_object_id, fkc.parent_column_id)     AS [Поле],
        OBJECT_NAME(fk.referenced_object_id)             AS [Родительская таблица],
        COL_NAME(fkc.referenced_object_id, fkc.referenced_column_id) AS [Поле],
        fk.delete_referential_action_desc                AS [При удалении]
FROM sys.foreign_keys AS fk
JOIN sys.foreign_key_columns AS fkc ON fkc.constraint_object_id = fk.object_id
ORDER BY [Дочерняя таблица], fk.name;
GO

PRINT N'';
PRINT N'===== 3. Ограничения CHECK =====';

SELECT  OBJECT_NAME(parent_object_id) AS [Таблица],
        name                          AS [Ограничение],
        definition                    AS [Условие]
FROM sys.check_constraints
ORDER BY [Таблица], [Ограничение];
GO

PRINT N'';
PRINT N'===== 4. Импортированные контрагенты =====';

SELECT  c.counterparty_id AS [Код],
        ct.name           AS [Тип],
        c.name            AS [Наименование],
        c.inn             AS [ИНН],
        c.address         AS [Адрес],
        c.phone           AS [Телефон]
FROM dbo.counterparty AS c
JOIN dbo.counterparty_type AS ct ON ct.counterparty_type_id = c.counterparty_type_id
ORDER BY c.counterparty_id;
GO

PRINT N'';
PRINT N'===== 5. Проверка целостности данных =====';

SELECT  N'Контрагенты без типа' AS [Проверка],
        COUNT(*) AS [Найдено]
FROM dbo.counterparty AS c
LEFT JOIN dbo.counterparty_type AS t ON t.counterparty_type_id = c.counterparty_type_id
WHERE t.counterparty_type_id IS NULL
UNION ALL
SELECT  N'Пустые наименования контрагентов', COUNT(*)
FROM dbo.counterparty
WHERE LEN(LTRIM(RTRIM(name))) = 0
UNION ALL
SELECT  N'Повторяющиеся ИНН', COUNT(*)
FROM (SELECT inn FROM dbo.counterparty
      WHERE inn IS NOT NULL AND inn <> ''
      GROUP BY inn HAVING COUNT(*) > 1) AS d
UNION ALL
SELECT  N'Записи с нечисловым ИНН', COUNT(*)
FROM dbo.counterparty
WHERE inn IS NOT NULL AND inn <> '' AND inn LIKE '%[^0-9]%';
GO

PRINT N'';
PRINT N'===== 6. Проверка работы ограничений =====';

BEGIN TRANSACTION;

BEGIN TRY
    INSERT dbo.counterparty (counterparty_type_id, name)
    VALUES (999999, N'ООО «Проверка внешнего ключа»');
    PRINT N'ОШИБКА: внешний ключ не сработал.';
END TRY
BEGIN CATCH
    PRINT N'OK: внешний ключ отклонил вставку с несуществующим типом.';
END CATCH;

BEGIN TRY
    INSERT dbo.counterparty (counterparty_type_id, name, inn)
    SELECT TOP (1) counterparty_type_id, N'ООО «Проверка ИНН»', '12A45'
    FROM dbo.counterparty_type;
    PRINT N'ОШИБКА: ограничение ИНН не сработало.';
END TRY
BEGIN CATCH
    PRINT N'OK: ограничение CHECK отклонило ИНН с буквами.';
END CATCH;

ROLLBACK TRANSACTION;

PRINT N'';
PRINT N'Проверка завершена. Транзакция с тестовыми вставками отменена.';
GO
