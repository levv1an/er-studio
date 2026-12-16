/* =====================================================================
   Задание 2. Создание базы данных по ER-диаграмме
   Автор: студент группы ИСП9-31 Бобров Н.С.
   СУБД:  Microsoft SQL Server 2022 Express (localhost\SQLEXPRESS)

   Шаг 3 из 4. Импорт данных из файла «Заказчики.json».

   Файл — массив JSON-объектов:
     id      -> counterparty.counterparty_id (код сохраняется как в файле)
     name    -> counterparty.name
     inn     -> counterparty.inn          (пустая строка -> NULL)
     addres  -> counterparty.address      (в исходнике опечатка в имени поля;
     address -> counterparty.address       поддержаны оба варианта)
     phone   -> counterparty.phone
     type    -> counterparty_type.name    (справочник дополняется сам)

   Разбор выполняет встроенная функция SQL Server OPENJSON, поэтому
   никакие внешние программы и промежуточные CSV не нужны.
   Скрипт идемпотентен: повторный запуск обновляет существующие записи,
   а не создаёт дубликаты.
   ===================================================================== */

USE [ER_Studio];
GO

SET NOCOUNT ON;
SET XACT_ABORT ON;
SET QUOTED_IDENTIFIER ON;
SET ANSI_NULLS ON;
GO

DECLARE @json NVARCHAR(MAX) = N'[
	{
		"id": "000000001",
		"name": "ООО \"Поставка\"",
		"inn": "",
		"addres": "г.Пятигорск",
		"phone": "+79198634592",
		"type": "Поставщик"
	},
	{
		"id": "000000002",
		"name": "ООО \"Кинотеатр Квант\"",
		"inn": "26320045123",
		"addres": "г. Железноводск, ул. Мира, 123",
		"phone": "+79884581555",
		"type": "Покупатель"
	},
	{
		"id": "000000008",
		"name": "ООО \"Новый JDTO\"",
		"inn": "26320045111",
		"addres": "г. Железноводсу",
		"phone": "+79884581555",
		"type": "Покупатель"
	},
	{
		"id": "000000003",
		"name": "ООО \"Ромашка\"",
		"inn": "4140784214",
		"addres": "г. Омск, ул. Строителей, 294",
		"phone": "+79882584546",
		"type": "Поставщик"
	},
	{
		"id": "000000009",
		"name": "ООО \"Ипподром\"",
		"inn": "5874045632",
		"addres": "г. Уфа, ул. Набережная,  37",
		"phone": "+79627486389",
		"type": "Поставщик"
	},
	{
		"id": "000000010",
		"name": "ООО \"Ассоль\"",
		"inn": "2629011278",
		"addres": "г. Калуга, ул. Пушкина, 94",
		"phone": "+79184572398",
		"type": "Покупатель"
	}
]';

/* ----------------------- 1. Проверка и разбор JSON ---------------------- */
IF ISJSON(@json) = 0
    THROW 50001, N'Файл не является корректным JSON.', 1;

DECLARE @src TABLE
(
    external_id    INT            NOT NULL PRIMARY KEY,
    name           NVARCHAR(200)  NULL,
    inn            VARCHAR(12)    NULL,
    address        NVARCHAR(300)  NULL,
    phone          NVARCHAR(30)   NULL,
    type_name      NVARCHAR(200)  NULL
);

INSERT INTO @src (external_id, name, inn, address, phone, type_name)
SELECT  j.external_id,
        NULLIF(LTRIM(RTRIM(j.name)), N''),
        NULLIF(LTRIM(RTRIM(j.inn)), ''),
        NULLIF(LTRIM(RTRIM(COALESCE(j.address, j.legacy_address))), N''),
        NULLIF(LTRIM(RTRIM(j.phone)), N''),
        NULLIF(LTRIM(RTRIM(j.type_name)), N'')
FROM OPENJSON(@json) WITH
(
    external_id     INT            '$.id',
    name            NVARCHAR(200)  '$.name',
    inn             VARCHAR(12)    '$.inn',
    address         NVARCHAR(300)  '$.address',
    legacy_address  NVARCHAR(300)  '$.addres',
    phone           NVARCHAR(30)   '$.phone',
    type_name       NVARCHAR(200)  '$.type'
) AS j;

IF EXISTS (SELECT 1 FROM @src WHERE name IS NULL OR type_name IS NULL)
    THROW 50002, N'В файле есть записи без обязательных полей name или type.', 1;

IF EXISTS (SELECT 1 FROM @src GROUP BY external_id HAVING COUNT(*) > 1)
    THROW 50003, N'В файле повторяются значения id.', 1;

/* ------------- 2. Дополнение справочника типов контрагентов ------------ */
INSERT INTO dbo.counterparty_type (name)
SELECT DISTINCT s.type_name
FROM @src AS s
WHERE NOT EXISTS (SELECT 1 FROM dbo.counterparty_type AS t WHERE t.name = s.type_name);

/* ------------------- 3. Загрузка самих контрагентов -------------------- */
DECLARE @actions TABLE (action NVARCHAR(10) NOT NULL);

BEGIN TRY
    SET IDENTITY_INSERT dbo.counterparty ON;

    MERGE dbo.counterparty AS tgt
    USING
    (
        SELECT s.external_id,
               ct.counterparty_type_id,
               s.name,
               s.inn,
               s.address,
               s.phone
        FROM @src AS s
        JOIN dbo.counterparty_type AS ct ON ct.name = s.type_name
    ) AS src
        ON tgt.counterparty_id = src.external_id
    WHEN MATCHED THEN
        UPDATE SET counterparty_type_id = src.counterparty_type_id,
                   name                 = src.name,
                   inn                  = src.inn,
                   address              = src.address,
                   phone                = src.phone
    WHEN NOT MATCHED BY TARGET THEN
        INSERT (counterparty_id, counterparty_type_id, name, inn, address, phone)
        VALUES (src.external_id, src.counterparty_type_id, src.name, src.inn, src.address, src.phone)
    OUTPUT $action INTO @actions (action);

    SET IDENTITY_INSERT dbo.counterparty OFF;
END TRY
BEGIN CATCH
    IF @@TRANCOUNT > 0 ROLLBACK;
    IF OBJECTPROPERTY(OBJECT_ID(N'dbo.counterparty'), N'TableHasIdentity') = 1
        SET IDENTITY_INSERT dbo.counterparty OFF;
    THROW;
END CATCH;

/* ------------------------- 4. Результат импорта ------------------------ */
DECLARE @in_file   INT = (SELECT COUNT(*) FROM @src);
DECLARE @inserted  INT = (SELECT COUNT(*) FROM @actions WHERE action = N'INSERT');
DECLARE @updated   INT = (SELECT COUNT(*) FROM @actions WHERE action = N'UPDATE');

PRINT N'Записей в файле: ' + CAST(@in_file AS VARCHAR(10));
PRINT N'Добавлено:        ' + CAST(@inserted AS VARCHAR(10));
PRINT N'Обновлено:        ' + CAST(@updated AS VARCHAR(10));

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
