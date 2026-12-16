/* =====================================================================
   Задание 2. Создание базы данных по ER-диаграмме
   Автор: студент группы ИСП9-31 Бобров Н.С.
   СУБД:  Microsoft SQL Server 2022 Express (localhost\SQLEXPRESS)

   Единый скрипт: создаёт базу ER_Studio, 14 таблиц, 16 связей,
   импортирует данные из «Заказчики.json» и выводит проверку.
   Этот файл собран из 01–04 и предназначен для запуска целиком (F5).
   ===================================================================== */

/* ==================== 01_create_database.sql ==================== */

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


/* ==================== 02_create_schema.sql ==================== */

/* =====================================================================
   Задание 2. Создание базы данных по ER-диаграмме
   Автор: студент группы ИСП9-31 Бобров Н.С.
   СУБД:  Microsoft SQL Server 2022 Express (localhost\SQLEXPRESS)

   Шаг 2 из 4. Таблицы, атрибуты, ключи и ограничения.

   Схема: 14 таблиц, 16 связей «один ко многим», 3-я нормальная форма.
   Соглашения:
     таблицы        — snake_case, единственное число, схема dbo;
     первичный ключ — <сущность>_id, INT IDENTITY;
     внешний ключ   — <ссылочная_сущность>_id;
     ограничения    — pk_ / fk_ / uq_ / ck_ / df_ / ix_ + таблица.

   Скрипт создаёт только отсутствующие таблицы, поэтому его можно
   запускать повторно.
   ===================================================================== */

USE [ER_Studio];
GO

SET NOCOUNT ON;
SET QUOTED_IDENTIFIER ON;
SET ANSI_NULLS ON;
GO

/* ---------------------------------------------------------------------
   1. Тип контрагента — справочник (поставщик, покупатель, изготовитель)
   --------------------------------------------------------------------- */
IF OBJECT_ID(N'dbo.counterparty_type', N'U') IS NULL
CREATE TABLE dbo.counterparty_type
(
    counterparty_type_id INT IDENTITY (1,1) NOT NULL,
    name                 NVARCHAR(200)      NOT NULL,
    CONSTRAINT pk_counterparty_type PRIMARY KEY (counterparty_type_id),
    CONSTRAINT uq_counterparty_type_name UNIQUE (name),
    CONSTRAINT ck_counterparty_type_name CHECK (LEN(LTRIM(RTRIM(name))) > 0)
);
GO

/* ---------------------------------------------------------------------
   2. Вид номенклатуры — справочник (материал, продукция, операция)
   --------------------------------------------------------------------- */
IF OBJECT_ID(N'dbo.nomenclature_kind', N'U') IS NULL
CREATE TABLE dbo.nomenclature_kind
(
    nomenclature_kind_id INT IDENTITY (1,1) NOT NULL,
    name                 NVARCHAR(200)      NOT NULL,
    CONSTRAINT pk_nomenclature_kind PRIMARY KEY (nomenclature_kind_id),
    CONSTRAINT uq_nomenclature_kind_name UNIQUE (name),
    CONSTRAINT ck_nomenclature_kind_name CHECK (LEN(LTRIM(RTRIM(name))) > 0)
);
GO

/* ---------------------------------------------------------------------
   3. Единица измерения — справочник
   --------------------------------------------------------------------- */
IF OBJECT_ID(N'dbo.unit_of_measure', N'U') IS NULL
CREATE TABLE dbo.unit_of_measure
(
    unit_of_measure_id INT IDENTITY (1,1) NOT NULL,
    name               NVARCHAR(50)       NOT NULL,
    CONSTRAINT pk_unit_of_measure PRIMARY KEY (unit_of_measure_id),
    CONSTRAINT uq_unit_of_measure_name UNIQUE (name),
    CONSTRAINT ck_unit_of_measure_name CHECK (LEN(LTRIM(RTRIM(name))) > 0)
);
GO

/* ---------------------------------------------------------------------
   4. Сотрудник — исполнитель заказов
   --------------------------------------------------------------------- */
IF OBJECT_ID(N'dbo.employee', N'U') IS NULL
CREATE TABLE dbo.employee
(
    employee_id INT IDENTITY (1,1) NOT NULL,
    full_name   NVARCHAR(200)      NOT NULL,
    CONSTRAINT pk_employee PRIMARY KEY (employee_id),
    CONSTRAINT ck_employee_full_name CHECK (LEN(LTRIM(RTRIM(full_name))) > 0)
);
GO

/* ---------------------------------------------------------------------
   5. Подразделение — исполнитель производственного заказа
   --------------------------------------------------------------------- */
IF OBJECT_ID(N'dbo.department', N'U') IS NULL
CREATE TABLE dbo.department
(
    department_id INT IDENTITY (1,1) NOT NULL,
    name          NVARCHAR(200)      NOT NULL,
    CONSTRAINT pk_department PRIMARY KEY (department_id),
    CONSTRAINT uq_department_name UNIQUE (name),
    CONSTRAINT ck_department_name CHECK (LEN(LTRIM(RTRIM(name))) > 0)
);
GO

/* ---------------------------------------------------------------------
   6. Номенклатура — материалы, готовая продукция и операции
   --------------------------------------------------------------------- */
IF OBJECT_ID(N'dbo.nomenclature', N'U') IS NULL
CREATE TABLE dbo.nomenclature
(
    nomenclature_id      INT IDENTITY (1,1) NOT NULL,
    nomenclature_kind_id INT                 NOT NULL,
    unit_of_measure_id   INT                 NOT NULL,
    sku                  VARCHAR(40)         NULL,
    name                 NVARCHAR(200)       NOT NULL,
    CONSTRAINT pk_nomenclature PRIMARY KEY (nomenclature_id),
    CONSTRAINT ck_nomenclature_name CHECK (LEN(LTRIM(RTRIM(name))) > 0),
    CONSTRAINT ck_nomenclature_sku CHECK (sku IS NULL OR LEN(LTRIM(RTRIM(sku))) > 0),
    CONSTRAINT fk_nomenclature_nomenclature_kind FOREIGN KEY (nomenclature_kind_id)
        REFERENCES dbo.nomenclature_kind (nomenclature_kind_id),
    CONSTRAINT fk_nomenclature_unit_of_measure FOREIGN KEY (unit_of_measure_id)
        REFERENCES dbo.unit_of_measure (unit_of_measure_id)
);
GO

IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'ux_nomenclature_sku' AND object_id = OBJECT_ID(N'dbo.nomenclature'))
    CREATE UNIQUE INDEX ux_nomenclature_sku ON dbo.nomenclature (sku)
        WHERE sku IS NOT NULL AND sku <> '';
GO

IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'ix_nomenclature_nomenclature_kind' AND object_id = OBJECT_ID(N'dbo.nomenclature'))
    CREATE INDEX ix_nomenclature_nomenclature_kind ON dbo.nomenclature (nomenclature_kind_id);
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'ix_nomenclature_unit_of_measure' AND object_id = OBJECT_ID(N'dbo.nomenclature'))
    CREATE INDEX ix_nomenclature_unit_of_measure ON dbo.nomenclature (unit_of_measure_id);
GO

/* ---------------------------------------------------------------------
   7. Контрагент — покупатели, поставщики, изготовители
      Данные загружаются из файла «Заказчики.json» (шаг 3).
   --------------------------------------------------------------------- */
IF OBJECT_ID(N'dbo.counterparty', N'U') IS NULL
CREATE TABLE dbo.counterparty
(
    counterparty_id      INT IDENTITY (1,1) NOT NULL,
    counterparty_type_id INT                 NOT NULL,
    name                 NVARCHAR(200)       NOT NULL,
    inn                  VARCHAR(12)         NULL,
    address              NVARCHAR(300)       NULL,
    phone                NVARCHAR(30)        NULL,
    CONSTRAINT pk_counterparty PRIMARY KEY (counterparty_id),
    CONSTRAINT ck_counterparty_name CHECK (LEN(LTRIM(RTRIM(name))) > 0),
    CONSTRAINT ck_counterparty_inn CHECK (inn IS NULL OR inn = '' OR inn NOT LIKE '%[^0-9]%'),
    CONSTRAINT fk_counterparty_counterparty_type FOREIGN KEY (counterparty_type_id)
        REFERENCES dbo.counterparty_type (counterparty_type_id)
);
GO

IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'ix_counterparty_counterparty_type' AND object_id = OBJECT_ID(N'dbo.counterparty'))
    CREATE INDEX ix_counterparty_counterparty_type ON dbo.counterparty (counterparty_type_id);
GO

/* ИНН не должен повторяться; пустые значения в проверку не попадают. */
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'ux_counterparty_inn' AND object_id = OBJECT_ID(N'dbo.counterparty'))
    CREATE UNIQUE INDEX ux_counterparty_inn ON dbo.counterparty (inn)
        WHERE inn IS NOT NULL AND inn <> '';
GO

/* ---------------------------------------------------------------------
   8. Спецификация — состав изделия у конкретного изготовителя
   --------------------------------------------------------------------- */
IF OBJECT_ID(N'dbo.specification', N'U') IS NULL
CREATE TABLE dbo.specification
(
    specification_id INT IDENTITY (1,1) NOT NULL,
    nomenclature_id  INT                 NOT NULL,
    counterparty_id  INT                 NOT NULL,
    name             NVARCHAR(200)       NOT NULL,
    CONSTRAINT pk_specification PRIMARY KEY (specification_id),
    CONSTRAINT ck_specification_name CHECK (LEN(LTRIM(RTRIM(name))) > 0),
    CONSTRAINT fk_specification_nomenclature FOREIGN KEY (nomenclature_id)
        REFERENCES dbo.nomenclature (nomenclature_id),
    CONSTRAINT fk_specification_counterparty FOREIGN KEY (counterparty_id)
        REFERENCES dbo.counterparty (counterparty_id)
);
GO

IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'ix_specification_nomenclature' AND object_id = OBJECT_ID(N'dbo.specification'))
    CREATE INDEX ix_specification_nomenclature ON dbo.specification (nomenclature_id);
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'ix_specification_counterparty' AND object_id = OBJECT_ID(N'dbo.specification'))
    CREATE INDEX ix_specification_counterparty ON dbo.specification (counterparty_id);
GO

/* ---------------------------------------------------------------------
   9. Цена — история цен номенклатуры
      На одну номенклатуру на одну дату — не больше одной цены.
   --------------------------------------------------------------------- */
IF OBJECT_ID(N'dbo.price', N'U') IS NULL
CREATE TABLE dbo.price
(
    price_id        INT IDENTITY (1,1) NOT NULL,
    nomenclature_id INT                 NOT NULL,
    price           DECIMAL(15, 2)      NOT NULL,
    set_date        DATE                NOT NULL CONSTRAINT df_price_set_date DEFAULT (CAST(GETDATE() AS DATE)),
    CONSTRAINT pk_price PRIMARY KEY (price_id),
    CONSTRAINT uq_price_nomenclature_set_date UNIQUE (nomenclature_id, set_date),
    CONSTRAINT ck_price_value CHECK (price >= 0),
    CONSTRAINT fk_price_nomenclature FOREIGN KEY (nomenclature_id)
        REFERENCES dbo.nomenclature (nomenclature_id)
);
GO

IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'ix_price_nomenclature' AND object_id = OBJECT_ID(N'dbo.price'))
    CREATE INDEX ix_price_nomenclature ON dbo.price (nomenclature_id);
GO

/* ---------------------------------------------------------------------
   10. Заказ на производство
   --------------------------------------------------------------------- */
IF OBJECT_ID(N'dbo.production_order', N'U') IS NULL
CREATE TABLE dbo.production_order
(
    production_order_id INT IDENTITY (1,1) NOT NULL,
    department_id       INT                 NOT NULL,
    employee_id         INT                 NOT NULL,
    number              VARCHAR(30)         NOT NULL,
    order_date          DATE                NOT NULL CONSTRAINT df_production_order_order_date DEFAULT (CAST(GETDATE() AS DATE)),
    start_date          DATE                NULL,
    CONSTRAINT pk_production_order PRIMARY KEY (production_order_id),
    CONSTRAINT uq_production_order_number UNIQUE (number),
    CONSTRAINT ck_production_order_dates CHECK (start_date IS NULL OR start_date >= order_date),
    CONSTRAINT fk_production_order_department FOREIGN KEY (department_id)
        REFERENCES dbo.department (department_id),
    CONSTRAINT fk_production_order_employee FOREIGN KEY (employee_id)
        REFERENCES dbo.employee (employee_id)
);
GO

IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'ix_production_order_department' AND object_id = OBJECT_ID(N'dbo.production_order'))
    CREATE INDEX ix_production_order_department ON dbo.production_order (department_id);
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'ix_production_order_employee' AND object_id = OBJECT_ID(N'dbo.production_order'))
    CREATE INDEX ix_production_order_employee ON dbo.production_order (employee_id);
GO

/* ---------------------------------------------------------------------
   11. Заказ покупателя
   --------------------------------------------------------------------- */
IF OBJECT_ID(N'dbo.customer_order', N'U') IS NULL
CREATE TABLE dbo.customer_order
(
    customer_order_id INT IDENTITY (1,1) NOT NULL,
    employee_id       INT                 NOT NULL,
    counterparty_id   INT                 NOT NULL,
    number            VARCHAR(30)         NOT NULL,
    order_date        DATE                NOT NULL CONSTRAINT df_customer_order_order_date DEFAULT (CAST(GETDATE() AS DATE)),
    CONSTRAINT pk_customer_order PRIMARY KEY (customer_order_id),
    CONSTRAINT uq_customer_order_number UNIQUE (number),
    CONSTRAINT fk_customer_order_employee FOREIGN KEY (employee_id)
        REFERENCES dbo.employee (employee_id),
    CONSTRAINT fk_customer_order_counterparty FOREIGN KEY (counterparty_id)
        REFERENCES dbo.counterparty (counterparty_id)
);
GO

IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'ix_customer_order_employee' AND object_id = OBJECT_ID(N'dbo.customer_order'))
    CREATE INDEX ix_customer_order_employee ON dbo.customer_order (employee_id);
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'ix_customer_order_counterparty' AND object_id = OBJECT_ID(N'dbo.customer_order'))
    CREATE INDEX ix_customer_order_counterparty ON dbo.customer_order (counterparty_id);
GO

/* ---------------------------------------------------------------------
   12. Состав спецификации — материалы и технологические операции.
       Строки удаляются вместе со спецификацией (ON DELETE CASCADE).
   --------------------------------------------------------------------- */
IF OBJECT_ID(N'dbo.specification_item', N'U') IS NULL
CREATE TABLE dbo.specification_item
(
    specification_item_id INT IDENTITY (1,1) NOT NULL,
    specification_id      INT                 NOT NULL,
    nomenclature_id       INT                 NOT NULL,
    quantity              DECIMAL(15, 3)      NOT NULL,
    time_norm             DECIMAL(10, 2)      NULL,
    CONSTRAINT pk_specification_item PRIMARY KEY (specification_item_id),
    CONSTRAINT ck_specification_item_quantity CHECK (quantity > 0),
    CONSTRAINT ck_specification_item_time_norm CHECK (time_norm IS NULL OR time_norm >= 0),
    CONSTRAINT fk_specification_item_specification FOREIGN KEY (specification_id)
        REFERENCES dbo.specification (specification_id) ON DELETE CASCADE,
    CONSTRAINT fk_specification_item_nomenclature FOREIGN KEY (nomenclature_id)
        REFERENCES dbo.nomenclature (nomenclature_id)
);
GO

IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'ix_specification_item_specification' AND object_id = OBJECT_ID(N'dbo.specification_item'))
    CREATE INDEX ix_specification_item_specification ON dbo.specification_item (specification_id);
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'ix_specification_item_nomenclature' AND object_id = OBJECT_ID(N'dbo.specification_item'))
    CREATE INDEX ix_specification_item_nomenclature ON dbo.specification_item (nomenclature_id);
GO

/* ---------------------------------------------------------------------
   13. Позиция заказа покупателя.
       Сумма по строке не хранится: Кол-во * Цена * (1 - Скидка/100).
   --------------------------------------------------------------------- */
IF OBJECT_ID(N'dbo.customer_order_item', N'U') IS NULL
CREATE TABLE dbo.customer_order_item
(
    customer_order_item_id INT IDENTITY (1,1) NOT NULL,
    customer_order_id      INT                 NOT NULL,
    nomenclature_id        INT                 NOT NULL,
    quantity               DECIMAL(15, 3)      NOT NULL,
    price                  DECIMAL(15, 2)      NOT NULL,
    discount_percent       DECIMAL(5, 2)       NOT NULL CONSTRAINT df_customer_order_item_discount DEFAULT (0),
    CONSTRAINT pk_customer_order_item PRIMARY KEY (customer_order_item_id),
    CONSTRAINT ck_customer_order_item_quantity CHECK (quantity > 0),
    CONSTRAINT ck_customer_order_item_price CHECK (price >= 0),
    CONSTRAINT ck_customer_order_item_discount CHECK (discount_percent BETWEEN 0 AND 100),
    CONSTRAINT fk_customer_order_item_customer_order FOREIGN KEY (customer_order_id)
        REFERENCES dbo.customer_order (customer_order_id) ON DELETE CASCADE,
    CONSTRAINT fk_customer_order_item_nomenclature FOREIGN KEY (nomenclature_id)
        REFERENCES dbo.nomenclature (nomenclature_id)
);
GO

IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'ix_customer_order_item_customer_order' AND object_id = OBJECT_ID(N'dbo.customer_order_item'))
    CREATE INDEX ix_customer_order_item_customer_order ON dbo.customer_order_item (customer_order_id);
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'ix_customer_order_item_nomenclature' AND object_id = OBJECT_ID(N'dbo.customer_order_item'))
    CREATE INDEX ix_customer_order_item_nomenclature ON dbo.customer_order_item (nomenclature_id);
GO

/* ---------------------------------------------------------------------
   14. Позиция заказа на производство
   --------------------------------------------------------------------- */
IF OBJECT_ID(N'dbo.production_order_item', N'U') IS NULL
CREATE TABLE dbo.production_order_item
(
    production_order_item_id INT IDENTITY (1,1) NOT NULL,
    production_order_id      INT                 NOT NULL,
    specification_id         INT                 NOT NULL,
    quantity                 DECIMAL(15, 3)      NOT NULL,
    CONSTRAINT pk_production_order_item PRIMARY KEY (production_order_item_id),
    CONSTRAINT ck_production_order_item_quantity CHECK (quantity > 0),
    CONSTRAINT fk_production_order_item_production_order FOREIGN KEY (production_order_id)
        REFERENCES dbo.production_order (production_order_id) ON DELETE CASCADE,
    CONSTRAINT fk_production_order_item_specification FOREIGN KEY (specification_id)
        REFERENCES dbo.specification (specification_id)
);
GO

IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'ix_production_order_item_production_order' AND object_id = OBJECT_ID(N'dbo.production_order_item'))
    CREATE INDEX ix_production_order_item_production_order ON dbo.production_order_item (production_order_id);
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'ix_production_order_item_specification' AND object_id = OBJECT_ID(N'dbo.production_order_item'))
    CREATE INDEX ix_production_order_item_specification ON dbo.production_order_item (specification_id);
GO

/* ---------------------------------------------------------------------
   Итоговая проверка структуры
   --------------------------------------------------------------------- */
DECLARE @table_count INT = (SELECT COUNT(*) FROM sys.tables WHERE schema_id = SCHEMA_ID(N'dbo'));
DECLARE @fk_count    INT = (SELECT COUNT(*) FROM sys.foreign_keys);

PRINT N'Таблиц в схеме dbo: ' + CAST(@table_count AS VARCHAR(10));
PRINT N'Внешних ключей:      ' + CAST(@fk_count AS VARCHAR(10));
GO


/* ==================== 03_import_customers.sql ==================== */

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


/* ==================== 04_verify.sql ==================== */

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

