-- =============================================================================
-- Migration 005: Role-Based Navigation & Dynamic Menu Structure
-- Subsystem: Navigation & UI Hierarchy (rnt_menu_tabs, rnt_menu_roles, rnt_menus, rnt_menu_pages, rnt_menu_links)
-- Description: Establishes the navigation menu tables, role access mappings,
--              contextual side menus, content pages, and external links for the
--              application shell and navigation service.
-- =============================================================================

CREATE TABLE IF NOT EXISTS rnt_menu_tabs (
    tab_name VARCHAR(64) PRIMARY KEY,
    tab_title VARCHAR(128) NOT NULL,
    parent_tab VARCHAR(64) REFERENCES rnt_menu_tabs(tab_name) ON DELETE CASCADE,
    display_seq NUMERIC DEFAULT 0,
    tab_href VARCHAR(256),
    created_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp()
);

CREATE INDEX IF NOT EXISTS idx_rnt_menu_tabs_parent ON rnt_menu_tabs(parent_tab);

DROP TRIGGER IF EXISTS trg_rnt_menu_tabs_updated_at ON rnt_menu_tabs;
CREATE TRIGGER trg_rnt_menu_tabs_updated_at
BEFORE UPDATE ON rnt_menu_tabs
FOR EACH ROW EXECUTE FUNCTION set_updated_at();

COMMENT ON TABLE rnt_menu_tabs IS 'Navigation menu tabs for Level 1 (top bar) and Level 2 (subtabs) application routing.';
COMMENT ON COLUMN rnt_menu_tabs.tab_name IS 'Unique identifier name for the menu tab.';
COMMENT ON COLUMN rnt_menu_tabs.tab_title IS 'Display label shown on the navigation bar.';
COMMENT ON COLUMN rnt_menu_tabs.parent_tab IS 'Parent L1 tab identifier (NULL for top-level tabs).';
COMMENT ON COLUMN rnt_menu_tabs.display_seq IS 'Display sort order sequence.';
COMMENT ON COLUMN rnt_menu_tabs.tab_href IS 'Target URL or client-side route path.';

CREATE TABLE IF NOT EXISTS rnt_menu_roles (
    tab_name VARCHAR(64) NOT NULL REFERENCES rnt_menu_tabs(tab_name) ON DELETE CASCADE,
    role_id BIGINT NOT NULL REFERENCES rnt_user_roles(role_id) ON DELETE CASCADE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp(),
    PRIMARY KEY (tab_name, role_id)
);

CREATE INDEX IF NOT EXISTS idx_rnt_menu_roles_role ON rnt_menu_roles(role_id);

COMMENT ON TABLE rnt_menu_roles IS 'Role-based access control mapping roles to navigation menu tabs.';
COMMENT ON COLUMN rnt_menu_roles.tab_name IS 'Foreign key referencing rnt_menu_tabs.';
COMMENT ON COLUMN rnt_menu_roles.role_id IS 'Foreign key referencing rnt_user_roles.';

CREATE TABLE IF NOT EXISTS rnt_menus (
    tab_name VARCHAR(64) NOT NULL REFERENCES rnt_menu_tabs(tab_name) ON DELETE CASCADE,
    menu_name VARCHAR(64) NOT NULL,
    parent_tab VARCHAR(64) REFERENCES rnt_menu_tabs(tab_name) ON DELETE SET NULL,
    menu_title VARCHAR(128) NOT NULL,
    display_seq NUMERIC DEFAULT 0,
    created_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp(),
    PRIMARY KEY (tab_name, menu_name)
);

CREATE INDEX IF NOT EXISTS idx_rnt_menus_parent_tab ON rnt_menus(parent_tab);

DROP TRIGGER IF EXISTS trg_rnt_menus_updated_at ON rnt_menus;
CREATE TRIGGER trg_rnt_menus_updated_at
BEFORE UPDATE ON rnt_menus
FOR EACH ROW EXECUTE FUNCTION set_updated_at();

COMMENT ON TABLE rnt_menus IS 'Level 3 contextual side navigation menus within application tabs.';
COMMENT ON COLUMN rnt_menus.tab_name IS 'Parent tab containing this menu.';
COMMENT ON COLUMN rnt_menus.menu_name IS 'Contextual identifier for the menu within the tab.';
COMMENT ON COLUMN rnt_menus.parent_tab IS 'Optional L1 parent tab reference.';
COMMENT ON COLUMN rnt_menus.menu_title IS 'Display title heading for the menu section.';
COMMENT ON COLUMN rnt_menus.display_seq IS 'Sort order sequence for menu rendering.';

CREATE TABLE IF NOT EXISTS rnt_menu_pages (
    tab_name VARCHAR(64) NOT NULL,
    menu_name VARCHAR(64) NOT NULL,
    page_name VARCHAR(64) NOT NULL,
    sub_page VARCHAR(32) NOT NULL DEFAULT '1',
    page_title VARCHAR(128) NOT NULL,
    display_seq NUMERIC DEFAULT 0,
    header_content TEXT,
    body_content TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp(),
    PRIMARY KEY (tab_name, menu_name, page_name, sub_page),
    CONSTRAINT fk_rnt_menu_pages_menu FOREIGN KEY (tab_name, menu_name) 
        REFERENCES rnt_menus(tab_name, menu_name) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_rnt_menu_pages_menu ON rnt_menu_pages(tab_name, menu_name);

DROP TRIGGER IF EXISTS trg_rnt_menu_pages_updated_at ON rnt_menu_pages;
CREATE TRIGGER trg_rnt_menu_pages_updated_at
BEFORE UPDATE ON rnt_menu_pages
FOR EACH ROW EXECUTE FUNCTION set_updated_at();

COMMENT ON TABLE rnt_menu_pages IS 'Content pages and sub-page definitions associated with navigation menus.';
COMMENT ON COLUMN rnt_menu_pages.page_name IS 'Unique page identifier within the menu.';
COMMENT ON COLUMN rnt_menu_pages.sub_page IS 'Sub-page sequence number or code.';
COMMENT ON COLUMN rnt_menu_pages.page_title IS 'Display title of the page.';
COMMENT ON COLUMN rnt_menu_pages.header_content IS 'Header XML, metadata, or layout configurations.';
COMMENT ON COLUMN rnt_menu_pages.body_content IS 'HTML or text body content rendered for the page.';

CREATE TABLE IF NOT EXISTS rnt_menu_links (
    tab_name VARCHAR(64) NOT NULL,
    menu_name VARCHAR(64) NOT NULL,
    link_title VARCHAR(128) NOT NULL,
    link_url VARCHAR(256) NOT NULL,
    display_seq NUMERIC DEFAULT 0,
    created_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp(),
    PRIMARY KEY (tab_name, menu_name, link_title),
    CONSTRAINT fk_rnt_menu_links_menu FOREIGN KEY (tab_name, menu_name) 
        REFERENCES rnt_menus(tab_name, menu_name) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_rnt_menu_links_menu ON rnt_menu_links(tab_name, menu_name);

DROP TRIGGER IF EXISTS trg_rnt_menu_links_updated_at ON rnt_menu_links;
CREATE TRIGGER trg_rnt_menu_links_updated_at
BEFORE UPDATE ON rnt_menu_links
FOR EACH ROW EXECUTE FUNCTION set_updated_at();

COMMENT ON TABLE rnt_menu_links IS 'Hypertext navigation links associated with contextual menus.';
COMMENT ON COLUMN rnt_menu_links.link_title IS 'Display title for the navigation link.';
COMMENT ON COLUMN rnt_menu_links.link_url IS 'Hypertext link target URL.';
COMMENT ON COLUMN rnt_menu_links.display_seq IS 'Sort order for link rendering.';

-- Ensure existing menu tables allow fractional sequence values (NUMERIC)
DO $$
BEGIN
    IF EXISTS (
        SELECT 1 FROM information_schema.columns 
        WHERE table_schema = current_schema() 
          AND table_name = 'rnt_menu_tabs' 
          AND column_name = 'display_seq' 
          AND data_type IN ('integer', 'smallint', 'bigint')
    ) THEN
        ALTER TABLE rnt_menu_tabs ALTER COLUMN display_seq TYPE NUMERIC;
    END IF;
    IF EXISTS (
        SELECT 1 FROM information_schema.columns 
        WHERE table_schema = current_schema() 
          AND table_name = 'rnt_menus' 
          AND column_name = 'display_seq' 
          AND data_type IN ('integer', 'smallint', 'bigint')
    ) THEN
        ALTER TABLE rnt_menus ALTER COLUMN display_seq TYPE NUMERIC;
    END IF;
    IF EXISTS (
        SELECT 1 FROM information_schema.columns 
        WHERE table_schema = current_schema() 
          AND table_name = 'rnt_menu_pages' 
          AND column_name = 'display_seq' 
          AND data_type IN ('integer', 'smallint', 'bigint')
    ) THEN
        ALTER TABLE rnt_menu_pages ALTER COLUMN display_seq TYPE NUMERIC;
    END IF;
    IF EXISTS (
        SELECT 1 FROM information_schema.columns 
        WHERE table_schema = current_schema() 
          AND table_name = 'rnt_menu_links' 
          AND column_name = 'display_seq' 
          AND data_type IN ('integer', 'smallint', 'bigint')
    ) THEN
        ALTER TABLE rnt_menu_links ALTER COLUMN display_seq TYPE NUMERIC;
    END IF;
END $$;

