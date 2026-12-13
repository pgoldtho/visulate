-- =============================================================================
-- Migration 007: Clean Legacy Mobile Menus & Normalize Navigation Routes
-- Subsystem: Navigation & UI Hierarchy (rnt_menu_tabs, rnt_menu_roles, rnt_menus)
-- Description: 
--   1. Removes legacy 'mobi' tabs and submenus obsolete after moving to responsive design.
--   2. Promotes 'pc' child tabs to root level (parent_tab = NULL) and removes 'pc' container.
--   3. Normalizes legacy .php tab_href script references to modern responsive Nuxt routes.
-- =============================================================================

-- 1. Remove legacy mobile-specific menu tabs (no longer required with responsive UI)
DELETE FROM rnt_menu_tabs 
WHERE LOWER(tab_name) = 'mobi' 
   OR LOWER(parent_tab) = 'mobi' 
   OR LOWER(tab_name) LIKE 'mobi_%';

-- 2. Promote PC-contained root tabs to true Level 1 tabs
UPDATE rnt_menu_tabs 
SET parent_tab = NULL 
WHERE LOWER(parent_tab) = 'pc';

-- 3. Delete obsolete 'pc' wrapper tab
DELETE FROM rnt_menu_tabs 
WHERE LOWER(tab_name) = 'pc';

-- 4. Normalize legacy .php paths to modern Nuxt 3 routes
-- Business & Portfolio Summary
UPDATE rnt_menu_tabs SET tab_href = '/business/summary' 
WHERE tab_href IN ('property_home_summary.php', 'property_home_summary-others.php', 'property_home_summary-buyer.php');

UPDATE rnt_menu_tabs SET tab_href = '/content'
WHERE tab_href = 'dbcontent.php';

UPDATE rnt_menu_tabs SET tab_href = '/business/units' 
WHERE tab_href = 'property_business_units.php';

UPDATE rnt_menu_tabs SET tab_href = '/business/partners' 
WHERE tab_href IN ('property_partners.php', 'property_partners-partner.php', 'property_partners-search.php');

UPDATE rnt_menu_tabs SET tab_href = '/business/vendors' 
WHERE tab_href IN ('property_supplier.php', 'property_supplier-supplier.php', 'property_supplier-search.php');

UPDATE rnt_menu_tabs SET tab_href = '/business/section8' 
WHERE tab_href IN ('property_section8.php', 'property_section8-section8.php', 'property_section8-search.php');

UPDATE rnt_menu_tabs SET tab_href = '/business/reports' 
WHERE tab_href IN ('business_reports.php', 'city_data.php', 'city_data-data.php', 'city_data-description.php');

-- Properties & Estimates
UPDATE rnt_menu_tabs SET tab_href = '/properties' 
WHERE tab_href IN ('property_details.php', 'get_spreadsheet.php', 'save_as_spreadsheet.php');

UPDATE rnt_menu_tabs SET tab_href = '/search'
WHERE tab_href = 'visulate_search.php';

UPDATE rnt_menu_tabs SET tab_href = '/properties/summary' 
WHERE tab_href = 'property_summary.php';

UPDATE rnt_menu_tabs SET tab_href = '/properties/finance' 
WHERE tab_href = 'property_finance.php';

UPDATE rnt_menu_tabs SET tab_href = '/properties/estimates' 
WHERE tab_href IN ('property_estimates.php', 'calc.php');

UPDATE rnt_menu_tabs SET tab_href = '/properties/sales' 
WHERE tab_href = 'property_sales.php';

UPDATE rnt_menu_tabs SET tab_href = '/properties/expenses' 
WHERE tab_href = 'property_expence.php';

-- Tenants & Agreements
UPDATE rnt_menu_tabs SET tab_href = '/tenants' 
WHERE tab_href = 'tenant_tenants.php';

UPDATE rnt_menu_tabs SET tab_href = '/tenants/people' 
WHERE tab_href IN ('tenant_peoples.php', 'tenant_peoples-people.php', 'tenant_peoples-search.php');

UPDATE rnt_menu_tabs SET tab_href = '/tenants/agreements' 
WHERE tab_href = 'tenant_agreements.php';

UPDATE rnt_menu_tabs SET tab_href = '/tenants/actions' 
WHERE tab_href = 'tenant_actions.php';

-- Financials & Accounting
UPDATE rnt_menu_tabs SET tab_href = '/billing' 
WHERE tab_href = 'payment_receiveable.php';

UPDATE rnt_menu_tabs SET tab_href = '/financials/payables' 
WHERE tab_href = 'payment_payable.php';

UPDATE rnt_menu_tabs SET tab_href = '/financials/journal' 
WHERE tab_href = 'payment_journal.php';

UPDATE rnt_menu_tabs SET tab_href = '/accounting/trial-balance' 
WHERE tab_href = 'payment_ledger.php';

UPDATE rnt_menu_tabs SET tab_href = '/financials/accounts' 
WHERE tab_href = 'payment_accounts.php';

UPDATE rnt_menu_tabs SET tab_href = '/financials/rules' 
WHERE tab_href = 'payment_rules.php';

UPDATE rnt_menu_tabs SET tab_href = '/financials/reports' 
WHERE tab_href = 'payment_reports.php';

-- Advertising
UPDATE rnt_menu_tabs SET tab_href = '/advertise' 
WHERE tab_href = 'advertise.php';

UPDATE rnt_menu_tabs SET tab_href = '/advertise/properties' 
WHERE tab_href = 'advertise_properties.php';

UPDATE rnt_menu_tabs SET tab_href = '/advertise/agreements' 
WHERE tab_href = 'advertise_agreements.php';

-- System Administration
UPDATE rnt_menu_tabs SET tab_href = '/admin/users' 
WHERE tab_href = 'admin_users.php';

UPDATE rnt_menu_tabs SET tab_href = '/admin/assignments' 
WHERE tab_href = 'admin_assignments.php';

UPDATE rnt_menu_tabs SET tab_href = '/admin/business-units' 
WHERE tab_href = 'admin_business_units.php';

UPDATE rnt_menu_tabs SET tab_href = '/admin/messages' 
WHERE tab_href = 'admin_messages.php';

UPDATE rnt_menu_tabs SET tab_href = '/admin/menus' 
WHERE tab_href = 'admin_menus.php';
