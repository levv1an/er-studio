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
