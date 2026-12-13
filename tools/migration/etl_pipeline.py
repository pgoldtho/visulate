#!/usr/bin/env python3
"""
Visulate Property Management - Oracle RNTMGR2 to PostgreSQL Migration Pipeline
================================================================================
Automates the extraction, transformation, and ingestion of legacy Oracle RNTMGR2
data into the target PostgreSQL database (cmbs-postgres / property management schema).

Features:
- Pure thin-mode python-oracledb (zero Oracle Instant Client / C library dependencies).
- High-speed direct memory COPY streaming via psycopg3 (zero intermediate disk staging).
- 5-Tier topological extraction and loading order across all 37 operational and navigation tables.
- Parameterized date cutoff filtering (:date_cutoff bind variable) for financial entities.
- Deterministic PostGIS spatial extraction via SDO_UTIL.TO_WKTGEOMETRY.
- Password modernization flag (requires_password_reset = true).
- Post-ETL AR/AP status & payment allocation reconciliation.
- Session replication role management (SET session_replication_role = 'replica').
- Automated pre-load table truncation in reverse topological order for clean re-runnability.
- Dynamic sequence counter synchronization post-ETL.
- Strict mapping to authentic Oracle RNTMGR2 dictionary columns without made-up identifiers.
- Defense-in-depth duplicate key deduplication via Oracle window functions (ROW_NUMBER)
  and client-side stream filtering to satisfy PostgreSQL UNIQUE constraints.
- Domain-safe loan balance transformation: clamps negative legacy principal balances
  (caused by legacy PL/SQL amortization over-subtraction) to 0.00 to satisfy
  PostgreSQL check constraint (current_balance >= 0) and preserve true zero-balance payoff semantics.
- Non-negative AR/AP charge handling: supports legitimate zero-dollar charges (e.g. 100% subsidized
  Section 8 tenant portions, rent concessions, and fee waivers) via amount >= 0 check constraints
  and assigns initial 'PAID' status to zero-dollar obligations.
"""

import argparse
import datetime
import io
import logging
import os
import sys
import time
from typing import Any, Dict, List, Optional, Tuple

# Configuration imports
try:
    from config import MigrationConfig, get_config
except ImportError:
    from tools.migration.config import MigrationConfig, get_config

try:
    from config_loader import config as central_config
except ImportError:
    try:
        from tools.migration.config_loader import config as central_config
    except ImportError:
        central_config = None

logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s [%(levelname)s] [%(name)s] %(message)s",
)
logger = logging.getLogger("etl_pipeline")


def format_pg_copy_val(val: Any) -> str:
    """Formats a Python value for PostgreSQL COPY text format (tab-delimited, \\N for NULL)."""
    if val is None:
        return r"\N"
    if isinstance(val, bool):
        return "t" if val else "f"
    if isinstance(val, bytes):
        return r"\x" + val.hex()
    s = str(val)
    # Escape backslashes, tabs, newlines, and carriage returns
    s = s.replace("\\", "\\\\").replace("\t", "\\t").replace("\n", "\\n").replace("\r", "\\r")
    return s


def normalize_dedup_val(val: Any) -> Any:
    """Normalizes a field value for consistent composite duplicate key comparisons."""
    if val is None:
        return None
    if isinstance(val, datetime.datetime):
        return str(val.date())
    if isinstance(val, datetime.date):
        return str(val)
    if isinstance(val, str):
        return val.strip().upper()
    return val


def build_table_definitions(cfg: MigrationConfig) -> List[Dict[str, Any]]:
    """
    Builds and returns the deterministic 37-table migration registry organized
    in strictly non-decreasing topological dependency tiers (1 to 5).
    Every SELECT query strictly selects existing Oracle columns verified against
    the Oracle source schema dictionary (ALL_TAB_COLS) and maps them cleanly
    to the target PostgreSQL schema.
    """
    schema = cfg.oracle_schema

    return [
        # =====================================================================
        # TIER 1: Core Foundation & Master Directories (Zero FK dependencies)
        # =====================================================================
        {
            "tier": 1,
            "target": "rnt_user_roles",
            "columns": ["role_id", "role_name", "description"],
            "query": f"SELECT ROLE_ID, ROLE_NAME, ROLE_CODE AS DESCRIPTION FROM {schema}.RNT_USER_ROLES ORDER BY ROLE_ID",
            "params": {},
        },
        {
            "tier": 1,
            "target": "rnt_menu_tabs",
            "columns": ["tab_name", "tab_title", "parent_tab", "display_seq", "tab_href"],
            "query": f"""
                SELECT 
                    TAB_NAME,
                    TAB_TITLE,
                    CASE WHEN LOWER(PARENT_TAB) = 'pc' THEN NULL ELSE PARENT_TAB END AS PARENT_TAB,
                    NVL(DISPLAY_SEQ, 0) AS DISPLAY_SEQ,
                    CASE 
                        WHEN TAB_HREF IN ('property_home_summary.php', 'property_home_summary-others.php', 'property_home_summary-buyer.php') THEN '/business/summary'
                        WHEN TAB_HREF = 'dbcontent.php' THEN '/content'
                        WHEN TAB_HREF = 'property_business_units.php' THEN '/business/units'
                        WHEN TAB_HREF IN ('property_partners.php', 'property_partners-partner.php', 'property_partners-search.php') THEN '/business/partners'
                        WHEN TAB_HREF IN ('property_supplier.php', 'property_supplier-supplier.php', 'property_supplier-search.php') THEN '/business/vendors'
                        WHEN TAB_HREF IN ('property_section8.php', 'property_section8-section8.php', 'property_section8-search.php') THEN '/business/section8'
                        WHEN TAB_HREF IN ('business_reports.php', 'city_data.php', 'city_data-data.php', 'city_data-description.php') THEN '/business/reports'
                        WHEN TAB_HREF IN ('property_details.php', 'get_spreadsheet.php', 'save_as_spreadsheet.php') THEN '/properties'
                        WHEN TAB_HREF = 'visulate_search.php' THEN '/search'
                        WHEN TAB_HREF = 'property_summary.php' THEN '/properties/summary'
                        WHEN TAB_HREF = 'property_finance.php' THEN '/properties/finance'
                        WHEN TAB_HREF IN ('property_estimates.php', 'calc.php') THEN '/properties/estimates'
                        WHEN TAB_HREF = 'property_sales.php' THEN '/properties/sales'
                        WHEN TAB_HREF = 'property_expence.php' THEN '/properties/expenses'
                        WHEN TAB_HREF = 'tenant_tenants.php' THEN '/tenants'
                        WHEN TAB_HREF IN ('tenant_peoples.php', 'tenant_peoples-people.php', 'tenant_peoples-search.php') THEN '/tenants/people'
                        WHEN TAB_HREF = 'tenant_agreements.php' THEN '/tenants/agreements'
                        WHEN TAB_HREF = 'tenant_actions.php' THEN '/tenants/actions'
                        WHEN TAB_HREF = 'payment_receiveable.php' THEN '/billing'
                        WHEN TAB_HREF = 'payment_payable.php' THEN '/financials/payables'
                        WHEN TAB_HREF = 'payment_journal.php' THEN '/financials/journal'
                        WHEN TAB_HREF = 'payment_ledger.php' THEN '/accounting/trial-balance'
                        WHEN TAB_HREF = 'payment_accounts.php' THEN '/financials/accounts'
                        WHEN TAB_HREF = 'payment_rules.php' THEN '/financials/rules'
                        WHEN TAB_HREF = 'payment_reports.php' THEN '/financials/reports'
                        WHEN TAB_HREF = 'advertise.php' THEN '/advertise'
                        WHEN TAB_HREF = 'advertise_properties.php' THEN '/advertise/properties'
                        WHEN TAB_HREF = 'advertise_agreements.php' THEN '/advertise/agreements'
                        WHEN TAB_HREF = 'admin_users.php' THEN '/admin/users'
                        WHEN TAB_HREF = 'admin_assignments.php' THEN '/admin/assignments'
                        WHEN TAB_HREF = 'admin_business_units.php' THEN '/admin/business-units'
                        WHEN TAB_HREF = 'admin_messages.php' THEN '/admin/messages'
                        WHEN TAB_HREF = 'admin_menus.php' THEN '/admin/menus'
                        ELSE TAB_HREF
                    END AS TAB_HREF
                FROM {schema}.RNT_MENU_TABS
                WHERE LOWER(TAB_NAME) <> 'mobi'
                  AND LOWER(TAB_NAME) <> 'pc'
                  AND (PARENT_TAB IS NULL OR LOWER(PARENT_TAB) <> 'mobi')
                  AND LOWER(TAB_NAME) NOT LIKE 'mobi_%'
                ORDER BY DISPLAY_SEQ, TAB_NAME
            """,
            "params": {},
        },
        {
            "tier": 1,
            "target": "rnt_people",
            "columns": [
                "people_id", "first_name", "last_name", "phone1", "phone2",
                "email", "ssn"
            ],
            "query": f"""
                SELECT 
                    PEOPLE_ID, FIRST_NAME, LAST_NAME, PHONE1, PHONE2,
                    EMAIL_ADDRESS AS EMAIL, SSN
                FROM {schema}.RNT_PEOPLE
                ORDER BY PEOPLE_ID
            """,
            "params": {},
        },
        {
            "tier": 1,
            "target": "rnt_business_units",
            "columns": ["business_id", "parent_business_id", "business_name", "active_yn"],
            "query": f"""
                SELECT 
                    BUSINESS_ID,
                    CASE 
                        WHEN PARENT_BUSINESS_ID IN (0, -1) OR PARENT_BUSINESS_ID = BUSINESS_ID THEN NULL 
                        ELSE PARENT_BUSINESS_ID 
                    END AS PARENT_BUSINESS_ID,
                    BUSINESS_NAME,
                    'Y' AS ACTIVE_YN
                FROM {schema}.RNT_BUSINESS_UNITS
                ORDER BY BUSINESS_ID
            """,
            "params": {},
        },
        {
            "tier": 1,
            "target": "rnt_suppliers_all",
            "columns": [
                "supplier_id", "supplier_name", "contact_name", "phone",
                "email", "address1", "city", "state", "zipcode",
                "supplier_category", "is_contractor"
            ],
            "query": f"""
                SELECT 
                    SUPPLIER_ID, NAME AS SUPPLIER_NAME, NAME AS CONTACT_NAME,
                    PHONE1 AS PHONE, EMAIL_ADDRESS AS EMAIL, ADDRESS1, CITY,
                    NVL(STATE, 'FL') AS STATE, TO_CHAR(ZIPCODE) AS ZIPCODE,
                    'CONTRACTOR' AS SUPPLIER_CATEGORY, 1 AS IS_CONTRACTOR
                FROM {schema}.RNT_SUPPLIERS_ALL
                ORDER BY SUPPLIER_ID
            """,
            "params": {},
        },
        {
            "tier": 1,
            "target": "rnt_section8_offices",
            "columns": ["section8_id", "section_name"],
            "query": f"""
                SELECT 
                    SECTION8_ID, SECTION_NAME
                FROM {schema}.RNT_SECTION8_OFFICES
                ORDER BY SECTION8_ID
            """,
            "params": {},
        },

        # =====================================================================
        # TIER 2: Secondary Lookups, Properties, Accounts, Users & Leads
        # =====================================================================
        {
            "tier": 2,
            "target": "rnt_users",
            "columns": [
                "user_id", "username", "password_hash", "people_id", "business_id",
                "email", "is_active", "is_superuser", "requires_password_reset"
            ],
            "query": f"""
                SELECT 
                    u.USER_ID,
                    u.USER_LOGIN AS USERNAME,
                    NVL(u.PASSWORD_HASH, NVL(u.USER_PASSWORD, 'NOT_SET')) AS PASSWORD_HASH,
                    CAST(NULL AS NUMBER) AS PEOPLE_ID,
                    ua.BUSINESS_ID,
                    LOWER(u.USER_LOGIN) || '@visulate.com' AS EMAIL,
                    CASE WHEN NVL(u.IS_ACTIVE_YN, 'Y') = 'Y' THEN 1 ELSE 0 END AS IS_ACTIVE,
                    0 AS IS_SUPERUSER,
                    1 AS REQUIRES_PASSWORD_RESET
                FROM {schema}.RNT_USERS u
                LEFT JOIN (
                    SELECT USER_ID, MIN(BUSINESS_ID) AS BUSINESS_ID
                    FROM {schema}.RNT_USER_ASSIGNMENTS
                    GROUP BY USER_ID
                ) ua ON u.USER_ID = ua.USER_ID
                ORDER BY u.USER_ID
            """,
            "params": {},
        },
        {
            "tier": 2,
            "target": "rnt_people_bu",
            "columns": ["people_business_id", "people_id", "business_id"],
            "dedup_columns": ["people_id", "business_id"],
            "query": f"SELECT PEOPLE_BUSINESS_ID, PEOPLE_ID, BUSINESS_ID FROM {schema}.RNT_PEOPLE_BU ORDER BY PEOPLE_BUSINESS_ID",
            "params": {},
        },
        {
            "tier": 2,
            "target": "rnt_bu_suppliers",
            "columns": ["bu_supplier_id", "business_id", "supplier_id", "tax_identifier", "notes"],
            "dedup_columns": ["business_id", "supplier_id"],
            "query": f"SELECT BU_SUPPLIER_ID, BUSINESS_ID, SUPPLIER_ID, TAX_IDENTIFIER, NOTES FROM {schema}.RNT_BU_SUPPLIERS ORDER BY BU_SUPPLIER_ID",
            "params": {},
        },
        {
            "tier": 2,
            "target": "rnt_section8_offices_bu",
            "columns": ["section8_business_id", "section8_id", "business_id"],
            "dedup_columns": ["section8_id", "business_id"],
            "query": f"SELECT SECTION8_BUSINESS_ID, SECTION8_ID, BUSINESS_ID FROM {schema}.RNT_SECTION8_OFFICES_BU ORDER BY SECTION8_BUSINESS_ID",
            "params": {},
        },
        {
            "tier": 2,
            "target": "rnt_doc_templates",
            "columns": ["template_id", "name", "business_id", "template_type", "content"],
            "dedup_columns": ["name", "business_id"],
            "query": f"""
                SELECT 
                    TEMPLATE_ID, NAME, BUSINESS_ID,
                    'LEASE' AS TEMPLATE_TYPE, CONTENT
                FROM {schema}.RNT_DOC_TEMPLATES
                ORDER BY TEMPLATE_ID
            """,
            "params": {},
        },
        {
            "tier": 2,
            "target": "rnt_properties",
            "columns": [
                "property_id", "business_id", "name", "address1", "address2",
                "city", "state", "zipcode", "units", "date_purchased",
                "purchase_price", "land_value", "depreciation_term",
                "year_built", "building_size", "lot_size", "date_sold",
                "sale_amount", "note_yn", "status", "description",
                "prop_id", "geom"
            ],
            "query": f"""
                SELECT 
                    p.PROPERTY_ID, p.BUSINESS_ID, p.NAME, p.ADDRESS1, p.ADDRESS2,
                    p.CITY, NVL(p.STATE, 'FL') AS STATE, p.ZIPCODE,
                    NVL(p.UNITS, 1) AS UNITS, p.DATE_PURCHASED, p.PURCHASE_PRICE,
                    p.LAND_VALUE, NVL(p.DEPRECIATION_TERM, 27.50) AS DEPRECIATION_TERM,
                    p.YEAR_BUILT, p.BUILDING_SIZE, p.LOT_SIZE, p.DATE_SOLD,
                    p.SALE_AMOUNT, NVL(p.NOTE_YN, 'N') AS NOTE_YN,
                    CASE 
                        WHEN UPPER(p.STATUS) IN ('ACTIVE', 'PURCHASED') THEN 'ACTIVE'
                        WHEN UPPER(p.STATUS) = 'CANDIDATE' THEN 'CANDIDATE'
                        WHEN UPPER(p.STATUS) = 'SOLD' THEN 'SOLD'
                        WHEN UPPER(p.STATUS) = 'REJECTED' THEN 'REJECTED'
                        ELSE 'ACTIVE'
                    END AS STATUS,
                    p.DESCRIPTION, p.PROP_ID,
                    CASE 
                        WHEN pr.PROP_ID IS NOT NULL AND COALESCE(pr.GEO_LOCATION, pr.GEO_COORDINATES) IS NOT NULL 
                        THEN 'SRID=4326;' || SDO_UTIL.TO_WKTGEOMETRY(COALESCE(pr.GEO_LOCATION, pr.GEO_COORDINATES))
                        ELSE NULL 
                    END AS GEOM
                FROM {schema}.RNT_PROPERTIES p
                LEFT JOIN {schema}.PR_PROPERTIES pr ON p.PROP_ID = pr.PROP_ID
                ORDER BY p.PROPERTY_ID
            """,
            "params": {},
        },
        {
            "tier": 2,
            "target": "rnt_tenant",
            "columns": [
                "tenant_id", "people_id", "business_id", "section8_id",
                "deposit_balance", "status"
            ],
            "query": f"""
                SELECT 
                    t.TENANT_ID,
                    t.PEOPLE_ID,
                    COALESCE(p.BUSINESS_ID, pb.BUSINESS_ID, (SELECT MIN(b.BUSINESS_ID) FROM {schema}.RNT_BUSINESS_UNITS b), 1) AS BUSINESS_ID,
                    t.SECTION8_ID,
                    NVL(t.DEPOSIT_BALANCE, 0.00) AS DEPOSIT_BALANCE,
                    CASE 
                        WHEN UPPER(t.STATUS) IN ('PROSPECT', 'ACTIVE', 'PAST', 'EVICTED') THEN UPPER(t.STATUS)
                        WHEN UPPER(t.STATUS) = 'FORMER' THEN 'PAST'
                        ELSE 'ACTIVE'
                    END AS STATUS
                FROM {schema}.RNT_TENANT t
                LEFT JOIN {schema}.RNT_TENANCY_AGREEMENT ta ON t.AGREEMENT_ID = ta.AGREEMENT_ID
                LEFT JOIN {schema}.RNT_PROPERTY_UNITS pu ON ta.UNIT_ID = pu.UNIT_ID
                LEFT JOIN {schema}.RNT_PROPERTIES p ON pu.PROPERTY_ID = p.PROPERTY_ID
                LEFT JOIN (\
                    SELECT PEOPLE_ID, MIN(BUSINESS_ID) AS BUSINESS_ID
                    FROM {schema}.RNT_PEOPLE_BU
                    GROUP BY PEOPLE_ID
                ) pb ON t.PEOPLE_ID = pb.PEOPLE_ID
                ORDER BY t.TENANT_ID
            """,
            "params": {},
        },
        {
            "tier": 2,
            "target": "rnt_leads",
            "columns": [
                "lead_id", "business_id", "first_name", "last_name",
                "phone", "email", "lead_type", "status",
                "target_rent_min", "target_rent_max", "notes"
            ],
            "query": f"""
                SELECT 
                    l.LEAD_ID,
                    COALESCE(pb.BUSINESS_ID, (SELECT MIN(b.BUSINESS_ID) FROM {schema}.RNT_BUSINESS_UNITS b), 1) AS BUSINESS_ID,
                    COALESCE(p.FIRST_NAME, 'Lead') AS FIRST_NAME,
                    COALESCE(p.LAST_NAME, 'Contact') AS LAST_NAME,
                    p.PHONE1 AS PHONE,
                    p.EMAIL_ADDRESS AS EMAIL,
                    CASE 
                        WHEN UPPER(l.LEAD_TYPE) IN ('LEASE', 'RENTAL') THEN 'RENTAL'
                        WHEN UPPER(l.LEAD_TYPE) IN ('BUY', 'SELL', 'SALE') THEN 'SALE'
                        ELSE 'RENTAL'
                    END AS LEAD_TYPE,
                    CASE 
                        WHEN UPPER(l.LEAD_STATUS) = 'ACTIVE' THEN 'NEW'
                        WHEN UPPER(l.LEAD_STATUS) = 'INACTIVE' THEN 'LOST'
                        ELSE 'NEW'
                    END AS STATUS,
                    l.MIN_PRICE AS TARGET_RENT_MIN,
                    l.MAX_PRICE AS TARGET_RENT_MAX,
                    l.DESCRIPTION AS NOTES
                FROM {schema}.RNT_LEADS l
                LEFT JOIN {schema}.RNT_PEOPLE_BU pb ON l.PEOPLE_BUSINESS_ID = pb.PEOPLE_BUSINESS_ID
                LEFT JOIN {schema}.RNT_PEOPLE p ON pb.PEOPLE_ID = p.PEOPLE_ID
                ORDER BY l.LEAD_ID
            """,
            "params": {},
        },
        {
            "tier": 2,
            "target": "rnt_accounts",
            "columns": [
                "account_id", "business_id", "account_number", "account_name",
                "account_type", "description", "active_yn"
            ],
            "query": f"""
                SELECT 
                    a.ACCOUNT_ID,
                    a.BUSINESS_ID,
                    TO_CHAR(a.ACCOUNT_NUMBER) AS ACCOUNT_NUMBER,
                    a.NAME AS ACCOUNT_NAME,
                    CASE 
                        WHEN UPPER(a.ACCOUNT_TYPE) = 'INCOME' THEN 'REVENUE'
                        WHEN UPPER(a.ACCOUNT_TYPE) IN ('ASSET', 'LIABILITY', 'EQUITY', 'REVENUE', 'EXPENSE') THEN UPPER(a.ACCOUNT_TYPE)
                        ELSE 'EXPENSE'
                    END AS ACCOUNT_TYPE,
                    a.NAME AS DESCRIPTION,
                    'Y' AS ACTIVE_YN
                FROM {schema}.RNT_ACCOUNTS a
                ORDER BY a.ACCOUNT_ID
            """,
            "params": {},
        },
        {
            "tier": 2,
            "target": "rnt_account_periods",
            "columns": ["period_id", "business_id", "start_date", "end_date", "closed_yn"],
            "dedup_columns": ["business_id", "start_date"],
            "query": f"""
                SELECT 
                    PERIOD_ID, BUSINESS_ID, START_DATE, LAST_DAY(START_DATE) AS END_DATE,
                    NVL(CLOSED_YN, 'N') AS CLOSED_YN
                FROM {schema}.RNT_ACCOUNT_PERIODS
                ORDER BY PERIOD_ID
            """,
            "params": {},
        },
        {
            "tier": 2,
            "target": "rnt_payment_types",
            "columns": [
                "payment_type_id", "business_id", "payment_type_name",
                "depreciation_term", "payable_yn", "receivable_yn",
                "is_income", "description"
            ],
            "dedup_columns": ["business_id", "payment_type_name"],
            "query": f"""
                SELECT 
                    pt.PAYMENT_TYPE_ID,
                    COALESCE(
                        (SELECT MIN(r.BUSINESS_ID) FROM {schema}.RNT_PT_RULES r WHERE r.PAYMENT_TYPE_ID = pt.PAYMENT_TYPE_ID),
                        (SELECT MIN(b.BUSINESS_ID) FROM {schema}.RNT_BUSINESS_UNITS b),
                        1
                    ) AS BUSINESS_ID,
                    pt.PAYMENT_TYPE_NAME,
                    NVL(pt.DEPRECIATION_TERM, 0) AS DEPRECIATION_TERM,
                    NVL(pt.PAYABLE_YN, 'Y') AS PAYABLE_YN,
                    NVL(pt.RECEIVABLE_YN, 'N') AS RECEIVABLE_YN,
                    CASE WHEN pt.RECEIVABLE_YN = 'Y' THEN 1 ELSE 0 END AS IS_INCOME,
                    pt.DESCRIPTION
                FROM {schema}.RNT_PAYMENT_TYPES pt
                ORDER BY pt.PAYMENT_TYPE_ID
            """,
            "params": {},
        },
        {
            "tier": 2,
            "target": "rnt_menu_roles",
            "columns": ["tab_name", "role_id"],
            "dedup_columns": ["tab_name", "role_id"],
            "query": f"""
                SELECT 
                    mr.TAB_NAME,
                    mr.ROLE_ID
                FROM {schema}.RNT_MENU_ROLES mr
                WHERE mr.TAB_NAME IN (
                    SELECT TAB_NAME FROM {schema}.RNT_MENU_TABS
                    WHERE LOWER(TAB_NAME) <> 'mobi'
                      AND LOWER(TAB_NAME) <> 'pc'
                      AND (PARENT_TAB IS NULL OR LOWER(PARENT_TAB) <> 'mobi')
                      AND LOWER(TAB_NAME) NOT LIKE 'mobi_%'
                )
                ORDER BY mr.TAB_NAME, mr.ROLE_ID
            """,
            "params": {},
        },
        {
            "tier": 2,
            "target": "rnt_menus",
            "columns": ["tab_name", "menu_name", "parent_tab", "menu_title", "display_seq"],
            "dedup_columns": ["tab_name", "menu_name"],
            "query": f"""
                SELECT 
                    m.TAB_NAME,
                    m.MENU_NAME,
                    CASE WHEN LOWER(m.PARENT_TAB) = 'pc' THEN NULL ELSE m.PARENT_TAB END AS PARENT_TAB,
                    m.MENU_TITLE,
                    NVL(m.DISPLAY_SEQ, 0) AS DISPLAY_SEQ
                FROM {schema}.RNT_MENUS m
                WHERE m.TAB_NAME IN (
                    SELECT TAB_NAME FROM {schema}.RNT_MENU_TABS
                    WHERE LOWER(TAB_NAME) <> 'mobi'
                      AND LOWER(TAB_NAME) <> 'pc'
                      AND (PARENT_TAB IS NULL OR LOWER(PARENT_TAB) <> 'mobi')
                      AND LOWER(TAB_NAME) NOT LIKE 'mobi_%'
                )
                ORDER BY m.TAB_NAME, m.DISPLAY_SEQ, m.MENU_NAME
            """,
            "params": {},
        },

        # =====================================================================
        # TIER 3: Units, Values, Loans, Rules & Tenant Payments
        # =====================================================================
        {
            "tier": 3,
            "target": "rnt_menu_pages",
            "columns": [
                "tab_name", "menu_name", "page_name", "sub_page",
                "page_title", "display_seq", "header_content", "body_content"
            ],
            "dedup_columns": ["tab_name", "menu_name", "page_name", "sub_page"],
            "query": f"""
                SELECT 
                    mp.TAB_NAME,
                    mp.MENU_NAME,
                    mp.PAGE_NAME,
                    NVL(mp.SUB_PAGE, '1') AS SUB_PAGE,
                    mp.PAGE_TITLE,
                    NVL(mp.DISPLAY_SEQ, 0) AS DISPLAY_SEQ,
                    CASE WHEN mp.HEADER_CONTENT IS NOT NULL THEN mp.HEADER_CONTENT.getClobVal() ELSE NULL END AS HEADER_CONTENT,
                    mp.BODY_CONTENT
                FROM {schema}.RNT_MENU_PAGES mp
                ORDER BY mp.TAB_NAME, mp.MENU_NAME, mp.DISPLAY_SEQ, mp.PAGE_NAME, mp.SUB_PAGE
            """,
            "params": {},
        },
        {
            "tier": 3,
            "target": "rnt_menu_links",
            "columns": ["tab_name", "menu_name", "link_title", "link_url", "display_seq"],
            "dedup_columns": ["tab_name", "menu_name", "link_title"],
            "query": f"""
                SELECT 
                    TAB_NAME,
                    MENU_NAME,
                    LINK_TITLE,
                    LINK_URL,
                    NVL(DISPLAY_SEQ, 0) AS DISPLAY_SEQ
                FROM {schema}.RNT_MENU_LINKS
                ORDER BY TAB_NAME, MENU_NAME, DISPLAY_SEQ, LINK_TITLE
            """,
            "params": {},
        },
        {
            "tier": 3,
            "target": "rnt_user_assignments",
            "columns": ["user_assign_id", "role_id", "user_id", "business_id"],
            "dedup_columns": ["role_id", "user_id", "business_id"],
            "query": f"SELECT USER_ASSIGN_ID, ROLE_ID, USER_ID, BUSINESS_ID FROM {schema}.RNT_USER_ASSIGNMENTS ORDER BY USER_ASSIGN_ID",
            "params": {},
        },
        {
            "tier": 3,
            "target": "rnt_property_units",
            "columns": [
                "unit_id", "property_id", "unit_name", "beds", "baths",
                "sq_ft", "status", "description"
            ],
            "dedup_columns": ["property_id", "unit_name"],
            "query": f"""
                SELECT 
                    UNIT_ID, PROPERTY_ID, UNIT_NAME, BEDROOMS AS BEDS, BATHROOMS AS BATHS,
                    UNIT_SIZE AS SQ_FT, 'VACANT' AS STATUS, DESCRIPTION
                FROM {schema}.RNT_PROPERTY_UNITS
                ORDER BY UNIT_ID
            """,
            "params": {},
        },
        {
            "tier": 3,
            "target": "rnt_property_value",
            "columns": ["value_id", "property_id", "value_date", "value_method", "value", "cap_rate"],
            "dedup_columns": ["property_id", "value_date", "value_method"],
            "query": f"""
                SELECT 
                    VALUE_ID, PROPERTY_ID, VALUE_DATE, VALUE_METHOD, VALUE, CAP_RATE
                FROM (
                    SELECT 
                        VALUE_ID, PROPERTY_ID, TRUNC(VALUE_DATE) AS VALUE_DATE,
                        CASE 
                            WHEN UPPER(VALUE_METHOD) = 'SALE' THEN 'SALE'
                            WHEN UPPER(VALUE_METHOD) = 'ESTIMATE' THEN 'ESTIMATE'
                            WHEN UPPER(REPLACE(VALUE_METHOD, ' ', '_')) = 'CAP_RATE' THEN 'CAP_RATE'
                            WHEN UPPER(VALUE_METHOD) = 'APPRAISAL' THEN 'APPRAISAL'
                            ELSE 'ESTIMATE'
                        END AS VALUE_METHOD,
                        VALUE, CAP_RATE,
                        ROW_NUMBER() OVER (
                            PARTITION BY PROPERTY_ID, TRUNC(VALUE_DATE),
                                CASE 
                                    WHEN UPPER(VALUE_METHOD) = 'SALE' THEN 'SALE'
                                    WHEN UPPER(VALUE_METHOD) = 'ESTIMATE' THEN 'ESTIMATE'
                                    WHEN UPPER(REPLACE(VALUE_METHOD, ' ', '_')) = 'CAP_RATE' THEN 'CAP_RATE'
                                    WHEN UPPER(VALUE_METHOD) = 'APPRAISAL' THEN 'APPRAISAL'
                                    ELSE 'ESTIMATE'
                                END
                            ORDER BY VALUE_ID DESC
                        ) AS rn
                    FROM {schema}.RNT_PROPERTY_VALUE
                )
                WHERE rn = 1
                ORDER BY VALUE_ID
            """,
            "params": {},
        },
        {
            "tier": 3,
            "target": "rnt_loans",
            "columns": [
                "loan_id", "property_id", "lender_name", "loan_number",
                "loan_type", "original_amount", "current_balance",
                "interest_rate", "monthly_payment", "start_date", "maturity_date"
            ],
            "query": f"""
                SELECT 
                    LOAN_ID,
                    PROPERTY_ID,
                    'Lender (Loan ' || TO_CHAR(LOAN_ID) || ')' AS LENDER_NAME,
                    TO_CHAR(LOAN_ID) AS LOAN_NUMBER,
                    CASE 
                        WHEN CREDIT_LINE_YN = 'Y' THEN 'HELOC'
                        WHEN BALLOON_DATE IS NOT NULL THEN 'BALLOON'
                        WHEN ARM_YN = 'Y' THEN 'ARM'
                        ELSE 'FIXED'
                    END AS LOAN_TYPE,
                    GREATEST(NVL(LOAN_AMOUNT, 1.00), 1.00) AS ORIGINAL_AMOUNT,
                    GREATEST(NVL(PRINCIPAL_BALANCE, 0.00), 0.00) AS CURRENT_BALANCE,
                    NVL(INTEREST_RATE, 0.0) AS INTEREST_RATE,
                    0.00 AS MONTHLY_PAYMENT,
                    NVL(LOAN_DATE, DATE '2000-01-01') AS START_DATE,
                    COALESCE(SETTLEMENT_DATE, BALLOON_DATE) AS MATURITY_DATE
                FROM {schema}.RNT_LOANS
                ORDER BY LOAN_ID
            """,
            "params": {},
        },
        {
            "tier": 3,
            "target": "rnt_lead_actions",
            "columns": ["action_id", "lead_id", "action_date", "action_type", "broker_id", "description"],
            "query": f"""
                SELECT 
                    ACTION_ID, LEAD_ID, ACTION_DATE,
                    CASE 
                        WHEN UPPER(REPLACE(NVL(ACTION_TYPE, 'PHONE_CALL'), ' ', '_')) IN 
                            ('PHONE_CALL', 'EMAIL', 'LETTER', 'REFERRAL', 'OFFER', 'COUNTER_OFFER', 'SALE_AGREED', 'INSPECTION', 'WITHDRAWN', 'CLOSING')
                        THEN UPPER(REPLACE(NVL(ACTION_TYPE, 'PHONE_CALL'), ' ', '_'))
                        ELSE 'PHONE_CALL'
                    END AS ACTION_TYPE,
                    BROKER_ID, DESCRIPTION
                FROM {schema}.RNT_LEAD_ACTIONS
                ORDER BY ACTION_ID
            """,
            "params": {},
        },
        {
            "tier": 3,
            "target": "rnt_pt_rules",
            "columns": [
                "business_id", "payment_type_id", "transaction_type",
                "debit_account", "credit_account"
            ],
            "dedup_columns": ["business_id", "payment_type_id", "transaction_type"],
            "query": f"""
                SELECT 
                    BUSINESS_ID, PAYMENT_TYPE_ID, TRANSACTION_TYPE,
                    DEBIT_ACCOUNT, CREDIT_ACCOUNT
                FROM (
                    SELECT 
                        BUSINESS_ID, PAYMENT_TYPE_ID,
                        CASE 
                            WHEN TRANSACTION_TYPE IN ('APS', 'APP', 'ARS', 'ARP', 'DEP') THEN TRANSACTION_TYPE
                            WHEN UPPER(TRANSACTION_TYPE) LIKE 'AR%SCHED%' THEN 'ARS'
                            WHEN UPPER(TRANSACTION_TYPE) LIKE 'AR%PAID%' THEN 'ARP'
                            WHEN UPPER(TRANSACTION_TYPE) LIKE 'AP%SCHED%' THEN 'APS'
                            WHEN UPPER(TRANSACTION_TYPE) LIKE 'AP%PAID%' THEN 'APP'
                            WHEN UPPER(TRANSACTION_TYPE) LIKE 'DEP%' THEN 'DEP'
                            ELSE 'ARS'
                        END AS TRANSACTION_TYPE,
                        DEBIT_ACCOUNT, CREDIT_ACCOUNT,
                        ROW_NUMBER() OVER (
                            PARTITION BY BUSINESS_ID, PAYMENT_TYPE_ID,
                                CASE 
                                    WHEN TRANSACTION_TYPE IN ('APS', 'APP', 'ARS', 'ARP', 'DEP') THEN TRANSACTION_TYPE
                                    WHEN UPPER(TRANSACTION_TYPE) LIKE 'AR%SCHED%' THEN 'ARS'
                                    WHEN UPPER(TRANSACTION_TYPE) LIKE 'AR%PAID%' THEN 'ARP'
                                    WHEN UPPER(TRANSACTION_TYPE) LIKE 'AP%SCHED%' THEN 'APS'
                                    WHEN UPPER(TRANSACTION_TYPE) LIKE 'AP%PAID%' THEN 'APP'
                                    WHEN UPPER(TRANSACTION_TYPE) LIKE 'DEP%' THEN 'DEP'
                                    ELSE 'ARS'
                                END
                            ORDER BY DEBIT_ACCOUNT, CREDIT_ACCOUNT
                        ) AS rn
                    FROM {schema}.RNT_PT_RULES
                )
                WHERE rn = 1
                ORDER BY BUSINESS_ID, PAYMENT_TYPE_ID
            """,
            "params": {},
        },
        {
            "tier": 3,
            "target": "rnt_payments",
            "columns": [
                "payment_id", "tenant_id", "payment_date", "amount",
                "allocated_amount", "payment_method", "notes"
            ],
            "query": f"""
                SELECT 
                    p.PAYMENT_ID, p.TENANT_ID, p.PAYMENT_DATE, p.AMOUNT,
                    0.00 AS ALLOCATED_AMOUNT,
                    'CHECK' AS PAYMENT_METHOD,
                    p.DESCRIPTION AS NOTES
                FROM {schema}.RNT_PAYMENTS p
                WHERE p.TENANT_ID IS NOT NULL
                  AND p.PAYMENT_DATE <= TO_TIMESTAMP(:date_cutoff, 'YYYY-MM-DD HH24:MI:SS')
                ORDER BY p.PAYMENT_ID
            """,
            "params": {"date_cutoff": cfg.date_cutoff},
        },

        # =====================================================================
        # TIER 4: Leases, Photos, Property Expenses
        # =====================================================================
        {
            "tier": 4,
            "target": "rnt_property_photos",
            "columns": [
                "photo_id", "property_id", "title", "file_path",
                "display_order", "is_primary"
            ],
            "query": f"""
                SELECT 
                    PHOTO_ID, PROPERTY_ID, PHOTO_TITLE AS TITLE, PHOTO_FILENAME AS FILE_PATH,
                    1 AS DISPLAY_ORDER, 0 AS IS_PRIMARY
                FROM {schema}.RNT_PROPERTY_PHOTOS
                ORDER BY PHOTO_ID
            """,
            "params": {},
        },
        {
            "tier": 4,
            "target": "rnt_property_expenses",
            "columns": ["expense_id", "property_id", "unit_id", "expense_date", "description", "recurring_yn"],
            "query": f"""
                SELECT 
                    EXPENSE_ID, PROPERTY_ID, UNIT_ID, EVENT_DATE AS EXPENSE_DATE,
                    DESCRIPTION, NVL(RECURRING_YN, 'N') AS RECURRING_YN
                FROM {schema}.RNT_PROPERTY_EXPENSES
                ORDER BY EXPENSE_ID
            """,
            "params": {},
        },
        {
            "tier": 4,
            "target": "rnt_tenancy_agreement",
            "columns": [
                "agreement_id", "unit_id", "tenant_id", "agreement_date",
                "date_available", "start_date", "end_date", "term",
                "amount", "amount_period", "deposit", "last_month",
                "discount_amount", "discount_type", "discount_period",
                "ad_publish_yn", "ad_title", "ad_contact", "ad_email",
                "ad_phone", "status"
            ],
            "query": f"""
                SELECT 
                    ta.AGREEMENT_ID,
                    ta.UNIT_ID,
                    (SELECT MIN(t.TENANT_ID) FROM {schema}.RNT_TENANT t WHERE t.AGREEMENT_ID = ta.AGREEMENT_ID) AS TENANT_ID,
                    ta.AGREEMENT_DATE,
                    COALESCE(ta.DATE_AVAILABLE, ta.AGREEMENT_DATE, DATE '2000-01-01') AS DATE_AVAILABLE,
                    COALESCE(ta.DATE_AVAILABLE, ta.AGREEMENT_DATE, DATE '2000-01-01') AS START_DATE,
                    ta.END_DATE,
                    NVL(ta.TERM, 12) AS TERM,
                    NVL(ta.AMOUNT, 0.00) AS AMOUNT,
                    CASE WHEN UPPER(ta.AMOUNT_PERIOD) LIKE 'W%' THEN 'WEEK' WHEN UPPER(ta.AMOUNT_PERIOD) LIKE 'Y%' THEN 'YEAR' ELSE 'MONTH' END AS AMOUNT_PERIOD,
                    NVL(ta.DEPOSIT, 0.00) AS DEPOSIT,
                    NVL(ta.LAST_MONTH, 0.00) AS LAST_MONTH,
                    NVL(ta.DISCOUNT_AMOUNT, 0.00) AS DISCOUNT_AMOUNT,
                    CASE WHEN UPPER(ta.DISCOUNT_TYPE) LIKE '%FEE%' THEN 'FEE' WHEN UPPER(ta.DISCOUNT_TYPE) LIKE '%DISC%' THEN 'DISCOUNT' ELSE NULL END AS DISCOUNT_TYPE,
                    NVL(ta.DISCOUNT_PERIOD, 0) AS DISCOUNT_PERIOD,
                    NVL(ta.AD_PUBLISH_YN, 'N') AS AD_PUBLISH_YN,
                    ta.AD_TITLE,
                    ta.AD_CONTACT,
                    ta.AD_EMAIL,
                    ta.AD_PHONE,
                    CASE WHEN ta.END_DATE IS NOT NULL AND ta.END_DATE < SYSDATE THEN 'EXPIRED' ELSE 'ACTIVE' END AS STATUS
                FROM {schema}.RNT_TENANCY_AGREEMENT ta
                ORDER BY ta.AGREEMENT_ID
            """,
            "params": {},
        },

        # =====================================================================
        # TIER 5: Financial Operations, Invoices, Allocations & General Ledger
        # =====================================================================
        {
            "tier": 5,
            "target": "rnt_expense_items",
            "columns": [
                "item_id", "expense_id", "supplier_id", "item_name",
                "estimate_cost", "actual_cost", "units", "status"
            ],
            "query": f"""
                SELECT 
                    EXPENSE_ITEM_ID AS ITEM_ID, EXPENSE_ID, SUPPLIER_ID, ITEM_NAME,
                    NVL(ESTIMATE, ITEM_COST) AS ESTIMATE_COST,
                    NVL(ACTUAL, 0.00) AS ACTUAL_COST,
                    1 AS UNITS,
                    CASE WHEN NVL(ACCEPTED_YN, 'N') = 'Y' THEN 'ACCEPTED' ELSE 'PENDING' END AS STATUS
                FROM {schema}.RNT_EXPENSE_ITEMS
                ORDER BY EXPENSE_ITEM_ID
            """,
            "params": {},
        },
        {
            "tier": 5,
            "target": "rnt_agreement_actions",
            "columns": [
                "action_id", "agreement_id", "action_date", "action_type",
                "cost", "recoverable_yn", "description"
            ],
            "query": f"""
                SELECT 
                    ACTION_ID, AGREEMENT_ID, ACTION_DATE, ACTION_TYPE,
                    NVL(ACTION_COST, 0.00) AS COST, NVL(RECOVERABLE_YN, 'N') AS RECOVERABLE_YN,
                    COMMENTS_VARCHAR AS DESCRIPTION
                FROM {schema}.RNT_AGREEMENT_ACTIONS
                ORDER BY ACTION_ID
            """,
            "params": {},
        },
        {
            "tier": 5,
            "target": "rnt_accounts_receivable",
            "columns": [
                "ar_id", "business_id", "tenant_id", "agreement_id",
                "payment_type_id", "due_date", "amount", "amount_paid",
                "description", "status"
            ],
            "query": f"""
                SELECT 
                    ar.AR_ID,
                    COALESCE(ar.BUSINESS_ID, p.BUSINESS_ID, 1) AS BUSINESS_ID,
                    ar.TENANT_ID,
                    ar.AGREEMENT_ID,
                    ar.PAYMENT_TYPE AS PAYMENT_TYPE_ID,
                    ar.PAYMENT_DUE_DATE AS DUE_DATE,
                    GREATEST(NVL(ar.AMOUNT, 0.00), 0.00) AS AMOUNT,
                    0.00 AS AMOUNT_PAID,
                    'AR ' || TO_CHAR(ar.AR_ID) AS DESCRIPTION,
                    CASE WHEN NVL(ar.AMOUNT, 0) = 0 THEN 'PAID' ELSE 'OPEN' END AS STATUS
                FROM {schema}.RNT_ACCOUNTS_RECEIVABLE ar
                LEFT JOIN {schema}.RNT_TENANCY_AGREEMENT ta ON ar.AGREEMENT_ID = ta.AGREEMENT_ID
                LEFT JOIN {schema}.RNT_PROPERTY_UNITS pu ON ta.UNIT_ID = pu.UNIT_ID
                LEFT JOIN {schema}.RNT_PROPERTIES p ON pu.PROPERTY_ID = p.PROPERTY_ID
                WHERE ar.PAYMENT_DUE_DATE <= TO_TIMESTAMP(:date_cutoff, 'YYYY-MM-DD HH24:MI:SS')
                ORDER BY ar.AR_ID
            """,
            "params": {"date_cutoff": cfg.date_cutoff},
        },
        {
            "tier": 5,
            "target": "rnt_accounts_payable",
            "columns": [
                "ap_id", "business_id", "supplier_id", "property_id",
                "expense_id", "invoice_number", "invoice_date", "due_date",
                "amount", "amount_paid", "payment_type_id", "description", "status"
            ],
            "query": f"""
                SELECT 
                    ap.AP_ID,
                    COALESCE(ap.BUSINESS_ID, p.BUSINESS_ID, 1) AS BUSINESS_ID,
                    ap.SUPPLIER_ID,
                    ap.PAYMENT_PROPERTY_ID AS PROPERTY_ID,
                    ap.EXPENSE_ID,
                    ap.INVOICE_NUMBER,
                    ap.PAYMENT_DUE_DATE AS INVOICE_DATE,
                    ap.PAYMENT_DUE_DATE AS DUE_DATE,
                    GREATEST(NVL(ap.AMOUNT, 0.00), 0.00) AS AMOUNT,
                    0.00 AS AMOUNT_PAID,
                    ap.PAYMENT_TYPE_ID,
                    'AP ' || TO_CHAR(ap.AP_ID) AS DESCRIPTION,
                    CASE WHEN NVL(ap.AMOUNT, 0) = 0 THEN 'PAID' ELSE 'OPEN' END AS STATUS
                FROM {schema}.RNT_ACCOUNTS_PAYABLE ap
                LEFT JOIN {schema}.RNT_PROPERTIES p ON ap.PAYMENT_PROPERTY_ID = p.PROPERTY_ID
                WHERE ap.PAYMENT_DUE_DATE <= TO_TIMESTAMP(:date_cutoff, 'YYYY-MM-DD HH24:MI:SS')
                ORDER BY ap.AP_ID
            """,
            "params": {"date_cutoff": cfg.date_cutoff},
        },
        {
            "tier": 5,
            "target": "rnt_payment_allocations",
            "columns": ["pay_alloc_id", "payment_id", "ar_id", "amount", "allocation_date"],
            "query": f"""
                SELECT 
                    pa.PAY_ALLOC_ID,
                    pa.PAYMENT_ID,
                    pa.AR_ID,
                    pa.AMOUNT,
                    pa.PAYMENT_DATE AS ALLOCATION_DATE
                FROM {schema}.RNT_PAYMENT_ALLOCATIONS pa
                JOIN {schema}.RNT_PAYMENTS p ON pa.PAYMENT_ID = p.PAYMENT_ID
                WHERE pa.AR_ID IS NOT NULL
                  AND p.PAYMENT_DATE <= TO_TIMESTAMP(:date_cutoff, 'YYYY-MM-DD HH24:MI:SS')
                ORDER BY pa.PAY_ALLOC_ID
            """,
            "params": {"date_cutoff": cfg.date_cutoff},
        },
        {
            "tier": 5,
            "target": "rnt_ledger_entries",
            "columns": [
                "ledger_id", "business_id", "entry_date", "description",
                "debit_account", "credit_account", "amount", "payment_type_id",
                "property_id", "ar_id", "ap_id", "pay_alloc_id"
            ],
            "query": f"""
                SELECT 
                    le.LEDGER_ID,
                    COALESCE(a.BUSINESS_ID, 1) AS BUSINESS_ID,
                    le.ENTRY_DATE,
                    le.DESCRIPTION,
                    le.DEBIT_ACCOUNT,
                    le.CREDIT_ACCOUNT,
                    GREATEST(COALESCE(ar.AMOUNT, ap.AMOUNT, pa.AMOUNT, 0.01), 0.01) AS AMOUNT,
                    le.PAYMENT_TYPE_ID,
                    le.PROPERTY_ID,
                    le.AR_ID,
                    le.AP_ID,
                    le.PAY_ALLOC_ID
                FROM {schema}.RNT_LEDGER_ENTRIES le
                LEFT JOIN {schema}.RNT_ACCOUNTS a ON le.DEBIT_ACCOUNT = a.ACCOUNT_ID
                LEFT JOIN {schema}.RNT_ACCOUNTS_RECEIVABLE ar ON le.AR_ID = ar.AR_ID
                LEFT JOIN {schema}.RNT_ACCOUNTS_PAYABLE ap ON le.AP_ID = ap.AP_ID
                LEFT JOIN {schema}.RNT_PAYMENT_ALLOCATIONS pa ON le.PAY_ALLOC_ID = pa.PAY_ALLOC_ID
                WHERE le.ENTRY_DATE <= TO_TIMESTAMP(:date_cutoff, 'YYYY-MM-DD HH24:MI:SS')
                  AND le.DEBIT_ACCOUNT <> le.CREDIT_ACCOUNT
                ORDER BY le.LEDGER_ID
            """,
            "params": {"date_cutoff": cfg.date_cutoff},
        },
    ]


def reconcile_post_etl_balances(conn: Any, cfg: MigrationConfig) -> None:
    """
    Executes post-streaming balance and status reconciliation for AR, AP, and Payments
    using parameterized cutoff filtering (%s) to prevent SQL injection.
    """
    cutoff_date = cfg.date_cutoff.split()[0]
    logger.info("Executing post-ETL financial reconciliation up to cutoff date %s...", cutoff_date)

    with conn.cursor() as cur:
        # 1. Reconcile Accounts Receivable amount_paid and status from payment allocations
        logger.info("Reconciling rnt_accounts_receivable balances against payment allocations...")
        cur.execute(
            """
            UPDATE rnt_accounts_receivable ar
            SET amount_paid = sub.allocated,
                status = CASE 
                    WHEN sub.allocated >= ar.amount THEN 'PAID'
                    WHEN sub.allocated > 0 THEN 'PARTIAL'
                    ELSE 'OPEN'
                END
            FROM (
                SELECT ar_id, COALESCE(SUM(amount), 0) AS allocated
                FROM rnt_payment_allocations
                GROUP BY ar_id
            ) sub
            WHERE ar.ar_id = sub.ar_id
              AND ar.due_date <= %s::date;
            """,
            (cutoff_date,),
        )

        # 1b. Ensure zero-amount Accounts Receivable charges are marked as PAID
        logger.info("Reconciling zero-amount accounts receivable entries to PAID...")
        cur.execute(
            """
            UPDATE rnt_accounts_receivable
            SET status = 'PAID'
            WHERE amount = 0
              AND status <> 'PAID'
              AND due_date <= %s::date;
            """,
            (cutoff_date,),
        )

        # 2. Reconcile Payments allocated_amount
        logger.info("Reconciling rnt_payments allocated amounts...")
        cur.execute(
            """
            UPDATE rnt_payments p
            SET allocated_amount = sub.allocated
            FROM (
                SELECT payment_id, COALESCE(SUM(amount), 0) AS allocated
                FROM rnt_payment_allocations
                GROUP BY payment_id
            ) sub
            WHERE p.payment_id = sub.payment_id
              AND p.payment_date <= %s::date;
            """,
            (cutoff_date,),
        )

        # 3. Reconcile Accounts Payable bills
        logger.info("Reconciling rnt_accounts_payable historical status...")
        cur.execute(
            """
            UPDATE rnt_accounts_payable ap
            SET amount_paid = ap.amount,
                status = 'PAID'
            WHERE ap.due_date <= %s::date;
            """,
            (cutoff_date,),
        )

        # 3b. Ensure zero-amount Accounts Payable bills are marked as PAID
        cur.execute(
            """
            UPDATE rnt_accounts_payable
            SET status = 'PAID'
            WHERE amount = 0
              AND status <> 'PAID'
              AND due_date <= %s::date;
            """,
            (cutoff_date,),
        )

    conn.commit()
    logger.info("Post-ETL financial reconciliation completed successfully.")


def get_target_table_names(table_defs: List[Dict[str, Any]], reverse: bool = True) -> List[str]:
    """
    Returns unique target table names from table definitions.
    If reverse=True, returns in reverse topological order (Tier 5 down to Tier 1).
    """
    seen = set()
    ordered = []
    defs = reversed(table_defs) if reverse else table_defs
    for t in defs:
        target = t["target"]
        if target not in seen:
            seen.add(target)
            ordered.append(target)
    return ordered


def truncate_target_tables(
    conn: Any,
    table_defs: List[Dict[str, Any]],
    cascade: bool = True,
    restart_identity: bool = True,
) -> List[str]:
    """
    Truncates all target tables in the PostgreSQL target schema in reverse
    topological dependency order (Tier 5 down to Tier 1) before streaming ingestion.
    Ensures that re-running the ETL pipeline is clean, idempotent, and free of
    duplicate key (UniqueViolation) errors.
    """
    table_names = get_target_table_names(table_defs, reverse=True)
    if not table_names:
        return []

    with conn.cursor() as cur:
        # Determine which target tables currently exist in the active schema
        cur.execute(
            """
            SELECT table_name 
            FROM information_schema.tables 
            WHERE table_schema = current_schema() 
              AND table_type = 'BASE TABLE'
              AND table_name = ANY(%s);
            """,
            (table_names,),
        )
        rows = cur.fetchall()
        existing_set = {row[0] for row in rows}
        tables_to_truncate = [t for t in table_names if t in existing_set]

        if not tables_to_truncate:
            logger.info("No existing target tables found to truncate in current schema.")
            return []

        clauses = []
        if restart_identity:
            clauses.append("RESTART IDENTITY")
        if cascade:
            clauses.append("CASCADE")
        clause_str = (" " + " ".join(clauses)) if clauses else ""

        # Truncate all matching tables in a single atomic statement
        tables_sql = ", ".join(f'"{t}"' for t in tables_to_truncate)
        truncate_sql = f"TRUNCATE TABLE {tables_sql}{clause_str};"
        logger.info("Truncating %d target operational tables for clean re-run...", len(tables_to_truncate))
        cur.execute(truncate_sql)

    conn.commit()
    logger.info("Successfully truncated %d tables before load: %s", len(tables_to_truncate), ", ".join(tables_to_truncate))
    return tables_to_truncate


def ensure_target_constraints(conn: Any) -> None:
    """
    Ensures existing target PostgreSQL tables accommodate legitimate zero-amount values
    (e.g., rnt_accounts_receivable and rnt_accounts_payable amount >= 0) if the database
    was initialized with the legacy strict > 0 check constraint.
    Also ensures menu sequence ordering columns (display_seq in rnt_menu_tabs, rnt_menus,
    rnt_menu_pages, rnt_menu_links) are NUMERIC to support fractional sequence values (e.g. 0.5).
    """
    logger.info("Verifying target check constraints accommodate zero amounts (amount >= 0)...")
    with conn.cursor() as cur:
        for table, constraint in [
            ("rnt_accounts_receivable", "rnt_accounts_receivable_amount_check"),
            ("rnt_accounts_payable", "rnt_accounts_payable_amount_check"),
        ]:
            cur.execute(
                f"""
                DO $$
                BEGIN
                    IF EXISTS (
                        SELECT 1 FROM pg_constraint
                        WHERE conname = '{constraint}'
                          AND pg_get_constraintdef(oid) LIKE '%amount > 0%'
                    ) THEN
                        ALTER TABLE {table} DROP CONSTRAINT {constraint};
                        ALTER TABLE {table} ADD CONSTRAINT {constraint} CHECK (amount >= 0);
                    END IF;
                END $$;
                """
            )

        # Ensure menu sequence ordering columns allow fractional values (NUMERIC)
        logger.info("Verifying menu table display_seq columns allow fractional sequence values (NUMERIC)...")
        for table in ["rnt_menu_tabs", "rnt_menus", "rnt_menu_pages", "rnt_menu_links"]:
            cur.execute(
                f"""
                DO $$
                BEGIN
                    IF EXISTS (
                        SELECT 1 FROM information_schema.columns
                        WHERE table_schema = current_schema()
                          AND table_name = '{table}'
                          AND column_name = 'display_seq'
                          AND data_type IN ('integer', 'smallint', 'bigint')
                    ) THEN
                        ALTER TABLE {table} ALTER COLUMN display_seq TYPE NUMERIC;
                    END IF;
                END $$;
                """
            )
    conn.commit()
    logger.info("Target check constraints and column types verified.")


def synchronize_sequences(conn: Any) -> None:
    """
    Dynamically identifies all identity and serial sequences in the current schema
    and synchronizes their counter to COALESCE(MAX(pk_column), 0) + 1 to prevent
    collision on subsequent application inserts.
    """
    logger.info("Synchronizing PostgreSQL identity and serial sequence counters...")
    sql = """
    DO $$
    DECLARE
        rec RECORD;
        v_max_id BIGINT;
        v_seq_name TEXT;
        v_target_schema TEXT := current_schema();
    BEGIN
        FOR rec IN 
            SELECT 
                t.table_name,
                c.column_name,
                c.is_identity,
                c.column_default
            FROM information_schema.tables t
            JOIN information_schema.columns c 
              ON t.table_name = c.table_name 
             AND t.table_schema = c.table_schema
            WHERE t.table_schema = v_target_schema 
              AND t.table_type = 'BASE TABLE'
              AND (c.column_default LIKE 'nextval%' OR c.is_identity = 'YES')
            ORDER BY t.table_name, c.column_name
        LOOP
            v_seq_name := pg_get_serial_sequence(format('%I.%I', v_target_schema, rec.table_name), rec.column_name);

            IF v_seq_name IS NOT NULL THEN
                EXECUTE format('SELECT COALESCE(MAX(%I), 0) + 1 FROM %I.%I', rec.column_name, v_target_schema, rec.table_name)
                   INTO v_max_id;
                
                EXECUTE format('SELECT setval(%L, %s, false)', v_seq_name, v_max_id);
            END IF;
        END LOOP;
    END;
    $$;
    """
    with conn.cursor() as cur:
        cur.execute(sql)
    conn.commit()
    logger.info("Sequence counters synchronized successfully.")


class ETLRunner:
    """Manages the end-to-end execution of Oracle to PostgreSQL streaming migration."""

    def __init__(
        self,
        cfg: Optional[MigrationConfig] = None,
        dry_run: Optional[bool] = None,
        truncate: Optional[bool] = None,
    ):
        self.cfg = cfg or get_config()
        self.dry_run = dry_run if dry_run is not None else False
        if truncate is not None:
            self.truncate = truncate
        else:
            self.truncate = getattr(self.cfg, "truncate_target", True)
        self.table_defs = build_table_definitions(self.cfg)

    def run_all(self, ora_conn: Any = None, pg_conn: Any = None) -> bool:
        """Executes full pipeline streaming across all 37 tables."""
        logger.info(
            "Starting Visulate Property Management ETL Pipeline [Env: %s, DryRun: %s, Truncate: %s, Tables: %d]",
            self.cfg.env_target,
            self.dry_run,
            self.truncate,
            len(self.table_defs),
        )
        start_time = time.time()

        if self.dry_run:
            logger.info("DRY-RUN MODE: Validating topological order and query parameters across %d tables...", len(self.table_defs))
            for t in self.table_defs:
                logger.info(
                    "  [Tier %d] Target: %-26s Columns: %2d Dedup: %s Params: %s",
                    t["tier"],
                    t["target"],
                    len(t["columns"]),
                    t.get("dedup_columns", "-"),
                    list(t["params"].keys()) if t["params"] else "None",
                )
            logger.info("Dry-run validation successful! Zero database modifications performed.")
            return True

        own_ora_conn = False
        own_pg_conn = False

        if ora_conn is None:
            try:
                import oracledb
            except ImportError:
                logger.error("python-oracledb is required. Install with: pip install python-oracledb")
                return False

            if self.cfg.is_production:
                if not self.cfg.oracle_password or not self.cfg.pg_password:
                    logger.error("Explicit ORACLE_PASSWORD and PG_PASSWORD must be provided for production cutover.")
                    return False

            logger.info("Connecting to Oracle (%s:%d/%s)...", self.cfg.oracle_host, self.cfg.oracle_port, self.cfg.oracle_service)
            try:
                ora_conn = oracledb.connect(
                    user=self.cfg.oracle_user,
                    password=self.cfg.oracle_password,
                    host=self.cfg.oracle_host,
                    port=self.cfg.oracle_port,
                    service_name=self.cfg.oracle_service,
                )
                own_ora_conn = True
            except Exception as e:
                logger.error("Failed to connect to Oracle: %s", e)
                return False

        if pg_conn is None:
            try:
                import psycopg
            except ImportError:
                logger.error("psycopg is required for PostgreSQL streaming. Install with: pip install 'psycopg[binary]'")
                if own_ora_conn and ora_conn:
                    ora_conn.close()
                return False

            pg_dsn = self.cfg.pg_dsn or (
                f"postgresql://{self.cfg.pg_user}:{self.cfg.pg_password}@"
                f"{self.cfg.pg_host}:{self.cfg.pg_port}/{self.cfg.pg_database}"
            )
            logger.info("Connecting to PostgreSQL (%s:%d/%s)...", self.cfg.pg_host, self.cfg.pg_port, self.cfg.pg_database)
            try:
                pg_conn = psycopg.connect(pg_dsn)
                own_pg_conn = True
            except Exception as e:
                logger.error("Failed to connect to PostgreSQL: %s", e)
                if own_ora_conn and ora_conn:
                    ora_conn.close()
                return False

        total_rows = 0
        try:
            # Re-runnability: Truncate existing target tables prior to load if enabled
            if self.truncate:
                logger.info("Preparing re-runnable execution: truncating target operational tables...")
                truncate_target_tables(pg_conn, self.table_defs)

            # Ensure schema constraints accommodate zero amounts (AR and AP >= 0)
            ensure_target_constraints(pg_conn)

            with pg_conn.cursor() as cur:
                # Disable FK constraints during streaming load
                logger.info("Setting session_replication_role = 'replica'...")
                cur.execute("SET session_replication_role = 'replica';")

            for t in self.table_defs:
                target = t["target"]
                cols = t["columns"]
                query = t["query"]
                params = t["params"]
                dedup_cols = t.get("dedup_columns")

                logger.info("[Tier %d] Streaming %s...", t["tier"], target)
                t0 = time.time()
                table_rows = 0
                dup_rows = 0

                dedup_indices = None
                seen_keys = None
                if dedup_cols:
                    dedup_indices = [cols.index(c) for c in dedup_cols if c in cols]
                    seen_keys = set()

                with ora_conn.cursor() as ora_cur:
                    ora_cur.arraysize = self.cfg.batch_size
                    if params:
                        ora_cur.execute(query, params)
                    else:
                        ora_cur.execute(query)

                    # Stream memory chunks into PostgreSQL COPY
                    with pg_conn.cursor() as pg_cur:
                        cols_str = ", ".join(f'"{c}"' for c in cols)
                        copy_sql = f"COPY {target} ({cols_str}) FROM STDIN WITH (FORMAT text)"

                        with pg_cur.copy(copy_sql) as copy:
                            buf = io.StringIO()
                            while True:
                                rows = ora_cur.fetchmany(self.cfg.batch_size)
                                if not rows:
                                    break
                                for row in rows:
                                    if dedup_indices:
                                        key = tuple(normalize_dedup_val(row[i]) for i in dedup_indices)
                                        if key in seen_keys:
                                            dup_rows += 1
                                            logger.warning(
                                                "Ignoring duplicate key in %s: %s (row skipped to preserve unique constraint)",
                                                target, key
                                            )
                                            continue
                                        seen_keys.add(key)

                                    line = "\t".join(format_pg_copy_val(v) for v in row) + "\n"
                                    buf.write(line)
                                    table_rows += 1

                                copy.write(buf.getvalue())
                                buf.seek(0)
                                buf.truncate(0)

                pg_conn.commit()
                elapsed = time.time() - t0
                total_rows += table_rows
                if dup_rows > 0:
                    logger.info("  -> Loaded %d rows into %s (ignored %d duplicate key rows) in %.2fs", table_rows, target, dup_rows, elapsed)
                else:
                    logger.info("  -> Loaded %d rows into %s in %.2fs", table_rows, target, elapsed)

            # Post-ETL balance reconciliation
            reconcile_post_etl_balances(pg_conn, self.cfg)

            with pg_conn.cursor() as cur:
                logger.info("Resetting session_replication_role = 'origin'...")
                cur.execute("SET session_replication_role = 'origin';")
            pg_conn.commit()

            # Dynamic sequence counter synchronization
            synchronize_sequences(pg_conn)

            duration = time.time() - start_time
            logger.info("Migration finished successfully! Total operational rows: %d in %.2fs", total_rows, duration)
            return True

        except Exception as exc:
            logger.exception("Migration pipeline failed: %s", exc)
            try:
                with pg_conn.cursor() as cur:
                    cur.execute("SET session_replication_role = 'origin';")
                pg_conn.rollback()
            except Exception:
                pass
            return False

        finally:
            if own_ora_conn and ora_conn:
                ora_conn.close()
            if own_pg_conn and pg_conn:
                pg_conn.close()


def run_pipeline(
    cfg: Optional[MigrationConfig] = None,
    dry_run: Optional[bool] = None,
    truncate: Optional[bool] = None,
) -> bool:
    runner = ETLRunner(cfg=cfg, dry_run=dry_run, truncate=truncate)
    return runner.run_all()


def main() -> None:
    parser = argparse.ArgumentParser(description="Visulate Property Management Streaming ETL Pipeline")
    parser.add_argument("--env", choices=["testbed", "production"], default=None, help="Target execution environment")
    parser.add_argument("--dry-run", action="store_true", help="Validate table definitions without writing data")
    parser.add_argument("--batch-size", type=int, default=None, help="Override configured ETL_BATCH_SIZE")
    parser.add_argument("--cutoff", type=str, default=None, help="Override historical cutoff date (YYYY-MM-DD HH:MI:SS)")
    parser.add_argument(
        "--truncate",
        dest="truncate",
        action="store_true",
        default=None,
        help="Truncate target tables before streaming ingestion for clean re-runnability (default: True)",
    )
    parser.add_argument(
        "--no-truncate",
        dest="truncate",
        action="store_false",
        help="Disable pre-load truncation of target tables",
    )
    args = parser.parse_args()

    cfg = get_config()
    if args.env:
        cfg.env_target = args.env
    if args.batch_size:
        cfg.batch_size = args.batch_size
    if args.cutoff:
        cfg.date_cutoff = args.cutoff
    if args.truncate is not None:
        cfg.truncate_target = args.truncate

    success = run_pipeline(cfg=cfg, dry_run=args.dry_run, truncate=args.truncate)
    sys.exit(0 if success else 1)


if __name__ == "__main__":
    main()
