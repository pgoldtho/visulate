-- =============================================================================
-- Migration 006: Business Units Schema Cleanup & Portfolio Hierarchy FK
-- Subsystem: Security & Business Units (rnt_business_units)
-- Description:
--   1. Ensures parent_business_id self-referencing foreign key column and
--      covering index exist on rnt_business_units to support multi-tenant portfolio hierarchy.
--   2. Drops redundant/unused contact and address columns (tax_id, contact_name,
--      contact_phone, contact_email, address1, address2, city, state, zipcode)
--      which are normalized via rnt_people, rnt_people_bu, and rnt_bu_suppliers.
--   3. Recreates v_business_units_hierarchy view to ensure dependency resolution.
-- =============================================================================

-- 1. Ensure parent_business_id self-referencing foreign key and index exist
DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 
        FROM information_schema.columns 
        WHERE table_schema = current_schema() 
          AND table_name = 'rnt_business_units' 
          AND column_name = 'parent_business_id'
    ) THEN
        ALTER TABLE rnt_business_units
            ADD COLUMN parent_business_id BIGINT REFERENCES rnt_business_units(business_id) ON DELETE SET NULL;
    END IF;
END $$;

CREATE INDEX IF NOT EXISTS idx_rnt_business_units_parent 
ON rnt_business_units(parent_business_id);

COMMENT ON COLUMN rnt_business_units.parent_business_id IS 'Parent business unit ID for portfolio hierarchy and user context inheritance (NULL indicates root portfolio).';

-- 1b. Idempotently backfill parent_business_id for existing child business units
--     where records were loaded prior to the foreign key introduction.
UPDATE rnt_business_units child
SET parent_business_id = parent.business_id,
    updated_at = clock_timestamp()
FROM rnt_business_units parent
WHERE child.parent_business_id IS NULL
  AND child.business_id <> parent.business_id
  AND (
    (child.business_name LIKE '% Properties' AND parent.business_name = REPLACE(child.business_name, ' Properties', ' Root'))
    OR (child.business_name LIKE 'Ring - %' AND parent.business_name = 'Ring Properties')
    OR (child.business_name = 'Demo Properties' AND parent.business_name = 'Demo Investments')
    OR (child.business_name = 'Wiedmann Properties' AND parent.business_name = 'Wiedmann Investments')
    OR (child.business_name = 'Keys Enterprise - Tezel' AND parent.business_name = 'Tezel Investments')
    OR (child.business_name IN ('Goldthorp Mortgages', 'Goldthorp General business') AND parent.business_name = 'Goldthorp Properties')
    OR (child.business_name = 'Home Union Test' AND parent.business_name = 'Home Union')
    OR (child.business_name = 'Visulate -Retail Margate' AND parent.business_name = 'Strip centers Margate')
  );

-- 2. Drop redundant/unused contact and address columns
ALTER TABLE rnt_business_units DROP COLUMN IF EXISTS tax_id CASCADE;
ALTER TABLE rnt_business_units DROP COLUMN IF EXISTS contact_name CASCADE;
ALTER TABLE rnt_business_units DROP COLUMN IF EXISTS contact_phone CASCADE;
ALTER TABLE rnt_business_units DROP COLUMN IF EXISTS contact_email CASCADE;
ALTER TABLE rnt_business_units DROP COLUMN IF EXISTS address1 CASCADE;
ALTER TABLE rnt_business_units DROP COLUMN IF EXISTS address2 CASCADE;
ALTER TABLE rnt_business_units DROP COLUMN IF EXISTS city CASCADE;
ALTER TABLE rnt_business_units DROP COLUMN IF EXISTS state CASCADE;
ALTER TABLE rnt_business_units DROP COLUMN IF EXISTS zipcode CASCADE;

-- 3. Recreate v_business_units_hierarchy view to ensure proper compilation
CREATE OR REPLACE VIEW v_business_units_hierarchy AS
WITH RECURSIVE bu_tree AS (
    -- Root portfolios (Level 1: master portfolios / holding entities)
    SELECT 
        bu.business_id,
        bu.parent_business_id,
        bu.business_name,
        1 AS level_business,
        ARRAY[bu.business_id] AS hierarchy_path,
        bu.business_id AS root_portfolio_id,
        bu.business_name AS root_portfolio_name,
        bu.active_yn
    FROM rnt_business_units bu
    WHERE bu.parent_business_id IS NULL

    UNION ALL

    -- Child operational units (Level 2+: individual operating LLCs / property clusters)
    SELECT 
        child.business_id,
        child.parent_business_id,
        child.business_name,
        parent.level_business + 1,
        parent.hierarchy_path || child.business_id,
        parent.root_portfolio_id,
        parent.root_portfolio_name,
        child.active_yn
    FROM rnt_business_units child
    JOIN bu_tree parent ON child.parent_business_id = parent.business_id
    WHERE NOT (child.business_id = ANY(parent.hierarchy_path))
)
SELECT * FROM bu_tree;

COMMENT ON VIEW v_business_units_hierarchy IS 'Hierarchical business units tree for user context scoping and multi-tenant portfolio inheritance.';
