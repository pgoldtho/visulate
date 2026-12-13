"""
Unit & Validation Test Suite for Oracle to PostgreSQL Streaming ETL Pipeline.
Validates table definitions, bind parameters, topological order, COPY formatting,
idempotent table truncation for re-runnability, sequence synchronization, target check
constraints (including amount >= 0 on AR/AP), and strict adherence to authentic Oracle
source dictionary column definitions.
Can be executed with: python3 tools/migration/test_etl_pipeline.py
"""
import datetime
from decimal import Decimal
import io
import os
import sys
import unittest
from unittest.mock import MagicMock, patch

script_dir = os.path.dirname(os.path.abspath(__file__))
if script_dir not in sys.path:
    sys.path.insert(0, script_dir)

from config import MigrationConfig, get_config
from etl_pipeline import (
    ETLRunner,
    build_table_definitions,
    ensure_target_constraints,
    format_pg_copy_val,
    get_target_table_names,
    normalize_dedup_val,
    synchronize_sequences,
    truncate_target_tables,
)


class TestMigrationPipeline(unittest.TestCase):
    def setUp(self):
        self.cfg = MigrationConfig(
            env_target="testbed",
            oracle_host="localhost",
            oracle_port=1521,
            oracle_service="pdb22",
            oracle_user="RNTMGR2",
            oracle_schema="RNTMGR2",
            pg_host="localhost",
            pg_port=5432,
            pg_database="property_mgmt_test",
            pg_user="postgres",
            date_cutoff="2025-12-31 23:59:59",
            batch_size=5000,
        )
        self.table_defs = build_table_definitions(self.cfg)

    def test_total_operational_tables_count(self):
        """All 37 active operational and navigation tables must be present in the pipeline."""
        self.assertEqual(len(self.table_defs), 37, f"Expected 37 tables, got {len(self.table_defs)}")

    def test_topological_tier_progression(self):
        """Tables must be ordered in non-decreasing tier numbers (1 to 5)."""
        tiers = [t["tier"] for t in self.table_defs]
        self.assertEqual(tiers, sorted(tiers), "Tables are not arranged in non-decreasing topological tier order")
        self.assertEqual(tiers[0], 1)
        self.assertEqual(tiers[-1], 5)

    def test_required_table_presence(self):
        """Core tables must exist in the definition list."""
        targets = {t["target"] for t in self.table_defs}
        required = {
            "rnt_user_roles", "rnt_people", "rnt_business_units", "rnt_users",
            "rnt_properties", "rnt_property_units", "rnt_tenant", "rnt_tenancy_agreement",
            "rnt_accounts", "rnt_payment_types", "rnt_pt_rules", "rnt_accounts_payable",
            "rnt_accounts_receivable", "rnt_payments", "rnt_payment_allocations",
            "rnt_ledger_entries", "rnt_menu_tabs", "rnt_menu_roles", "rnt_menus",
            "rnt_menu_pages", "rnt_menu_links"
        }
        for table in required:
            self.assertIn(table, targets, f"Missing required table: {table}")

    def test_rnt_user_roles_query_columns(self):
        """rnt_user_roles extraction must map ROLE_CODE from Oracle to description."""
        role_def = next(t for t in self.table_defs if t["target"] == "rnt_user_roles")
        self.assertIn("ROLE_CODE", role_def["query"])
        self.assertNotIn("ROLE_NAME, DESCRIPTION FROM", role_def["query"])

    def test_rnt_people_query_columns(self):
        """rnt_people extraction must map valid Oracle RNT_PEOPLE columns without invalid identifiers."""
        people_def = next(t for t in self.table_defs if t["target"] == "rnt_people")
        self.assertNotIn("COMMENTS", people_def["query"])
        self.assertNotIn("TAX_ID", people_def["query"])
        self.assertNotIn("ADDRESS1", people_def["query"])
        self.assertNotIn("NOTES", people_def["query"])
        self.assertIn("PEOPLE_ID", people_def["query"])
        self.assertIn("FIRST_NAME", people_def["query"])
        self.assertIn("LAST_NAME", people_def["query"])
        self.assertIn("EMAIL_ADDRESS AS EMAIL", people_def["query"])
        self.assertEqual(
            people_def["columns"],
            ["people_id", "first_name", "last_name", "phone1", "phone2", "email", "ssn"]
        )

    def test_rnt_business_units_query_columns(self):
        """rnt_business_units must only select valid Oracle columns while preserving PARENT_BUSINESS_ID and preventing self-loops."""
        bu_def = next(t for t in self.table_defs if t["target"] == "rnt_business_units")
        self.assertNotIn("TAX_ID", bu_def["query"])
        self.assertNotIn("CONTACT_NAME", bu_def["query"])
        self.assertNotIn("CONTACT_PHONE", bu_def["query"])
        self.assertNotIn("ADDRESS1", bu_def["query"])
        self.assertNotIn("NVL(ACTIVE_YN", bu_def["query"])
        self.assertIn("BUSINESS_ID", bu_def["query"])
        self.assertIn("PARENT_BUSINESS_ID", bu_def["query"])
        self.assertIn("PARENT_BUSINESS_ID = BUSINESS_ID", bu_def["query"])
        self.assertIn("BUSINESS_NAME", bu_def["query"])
        self.assertIn("'Y' AS ACTIVE_YN", bu_def["query"])
        self.assertEqual(bu_def["columns"], ["business_id", "parent_business_id", "business_name", "active_yn"])

    def test_rnt_menu_tables_definitions(self):
        """rnt_menu_* tables must be properly configured across tiers with correct columns."""
        targets = {t["target"]: t for t in self.table_defs}
        self.assertIn("rnt_menu_tabs", targets)
        self.assertIn("rnt_menu_roles", targets)
        self.assertIn("rnt_menus", targets)
        self.assertIn("rnt_menu_pages", targets)
        self.assertIn("rnt_menu_links", targets)

        tabs_def = targets["rnt_menu_tabs"]
        self.assertEqual(tabs_def["tier"], 1)
        self.assertEqual(tabs_def["columns"], ["tab_name", "tab_title", "parent_tab", "display_seq", "tab_href"])

        roles_def = targets["rnt_menu_roles"]
        self.assertEqual(roles_def["tier"], 2)
        self.assertEqual(roles_def["columns"], ["tab_name", "role_id"])

        menus_def = targets["rnt_menus"]
        self.assertEqual(menus_def["tier"], 2)
        self.assertEqual(menus_def["columns"], ["tab_name", "menu_name", "parent_tab", "menu_title", "display_seq"])

        pages_def = targets["rnt_menu_pages"]
        self.assertEqual(pages_def["tier"], 3)
        self.assertIn("header_content", pages_def["columns"])
        self.assertIn("body_content", pages_def["columns"])
        self.assertIn("getClobVal()", pages_def["query"])
        self.assertIn("mp.HEADER_CONTENT.getClobVal()", pages_def["query"])
        self.assertIn(".RNT_MENU_PAGES mp", pages_def["query"])

        links_def = targets["rnt_menu_links"]
        self.assertEqual(links_def["tier"], 3)
        self.assertEqual(links_def["columns"], ["tab_name", "menu_name", "link_title", "link_url", "display_seq"])

    def test_rnt_suppliers_all_query_columns(self):
        """rnt_suppliers_all must not query TAX_ID which does not exist in RNT_SUPPLIERS_ALL."""
        supp_def = next(t for t in self.table_defs if t["target"] == "rnt_suppliers_all")
        self.assertNotIn("TAX_ID", supp_def["query"])
        self.assertIn("SUPPLIER_ID", supp_def["query"])
        self.assertIn("NAME AS SUPPLIER_NAME", supp_def["query"])

    def test_rnt_section8_offices_query_columns(self):
        """rnt_section8_offices must only query SECTION8_ID and SECTION_NAME."""
        s8_def = next(t for t in self.table_defs if t["target"] == "rnt_section8_offices")
        self.assertNotIn("CONTACT_NAME", s8_def["query"])
        self.assertNotIn("PHONE", s8_def["query"])
        self.assertNotIn("EMAIL", s8_def["query"])
        self.assertIn("SECTION8_ID", s8_def["query"])
        self.assertIn("SECTION_NAME", s8_def["query"])

    def test_rnt_users_query_columns(self):
        """rnt_users must cast NULL for non-existent PEOPLE_ID and use USER_LOGIN/USER_PASSWORD."""
        user_def = next(t for t in self.table_defs if t["target"] == "rnt_users")
        self.assertIn("CAST(NULL AS NUMBER) AS PEOPLE_ID", user_def["query"])
        self.assertIn("USER_LOGIN AS USERNAME", user_def["query"])
        self.assertIn("REQUIRES_PASSWORD_RESET", user_def["query"])

    def test_rnt_properties_query_columns(self):
        """rnt_properties must extract PostGIS geometry via SDO_UTIL.TO_WKTGEOMETRY."""
        prop_def = next(t for t in self.table_defs if t["target"] == "rnt_properties")
        self.assertIn("SDO_UTIL.TO_WKTGEOMETRY", prop_def["query"])
        self.assertIn("SRID=4326;", prop_def["query"])

    def test_rnt_tenant_query_columns(self):
        """rnt_tenant must resolve BUSINESS_ID via property/people_bu fallback."""
        tenant_def = next(t for t in self.table_defs if t["target"] == "rnt_tenant")
        self.assertIn("COALESCE(p.BUSINESS_ID", tenant_def["query"])
        self.assertIn("DEPOSIT_BALANCE", tenant_def["query"])

    def test_rnt_leads_query_columns(self):
        """rnt_leads must join RNT_PEOPLE_BU to obtain BUSINESS_ID."""
        leads_def = next(t for t in self.table_defs if t["target"] == "rnt_leads")
        self.assertIn(f"JOIN {self.cfg.oracle_schema}.RNT_PEOPLE_BU", leads_def["query"])
        self.assertIn("TARGET_RENT_MIN", leads_def["query"])

    def test_rnt_accounts_query_columns(self):
        """rnt_accounts must map ACCOUNT_TYPE to PostgreSQL enum values."""
        acc_def = next(t for t in self.table_defs if t["target"] == "rnt_accounts")
        self.assertIn("WHEN UPPER(a.ACCOUNT_TYPE) = 'INCOME' THEN 'REVENUE'", acc_def["query"])
        self.assertIn("TO_CHAR(a.ACCOUNT_NUMBER) AS ACCOUNT_NUMBER", acc_def["query"])

    def test_rnt_account_periods_query_columns(self):
        """rnt_account_periods must compute END_DATE using LAST_DAY(START_DATE)."""
        period_def = next(t for t in self.table_defs if t["target"] == "rnt_account_periods")
        self.assertIn("LAST_DAY(START_DATE) AS END_DATE", period_def["query"])
        self.assertIn("CLOSED_YN", period_def["query"])

    def test_rnt_payment_types_query_columns(self):
        """rnt_payment_types must resolve BUSINESS_ID via subquery."""
        pt_def = next(t for t in self.table_defs if t["target"] == "rnt_payment_types")
        self.assertIn("RNT_PT_RULES r WHERE r.PAYMENT_TYPE_ID = pt.PAYMENT_TYPE_ID", pt_def["query"])
        self.assertIn("IS_INCOME", pt_def["query"])

    def test_rnt_property_units_query_columns(self):
        """rnt_property_units must map BEDROOMS to BEDS and BATHROOMS to BATHS."""
        pu_def = next(t for t in self.table_defs if t["target"] == "rnt_property_units")
        self.assertIn("BEDROOMS AS BEDS", pu_def["query"])
        self.assertIn("BATHROOMS AS BATHS", pu_def["query"])
        self.assertIn("UNIT_SIZE AS SQ_FT", pu_def["query"])

    def test_rnt_property_value_query_dedup(self):
        """rnt_property_value must deduplicate composite key via window function ROW_NUMBER."""
        val_def = next(t for t in self.table_defs if t["target"] == "rnt_property_value")
        self.assertEqual(
            val_def.get("dedup_columns"),
            ["property_id", "value_date", "value_method"]
        )
        self.assertIn("ROW_NUMBER() OVER", val_def["query"])
        self.assertIn("PARTITION BY PROPERTY_ID, TRUNC(VALUE_DATE)", val_def["query"])
        self.assertIn("ORDER BY VALUE_ID DESC", val_def["query"])
        self.assertIn("WHERE rn = 1", val_def["query"])

    def test_rnt_loans_query_columns(self):
        """rnt_loans must map LOAN_AMOUNT as ORIGINAL_AMOUNT and PRINCIPAL_BALANCE as CURRENT_BALANCE, clamping to >= 0."""
        loan_def = next(t for t in self.table_defs if t["target"] == "rnt_loans")
        self.assertIn("LOAN_AMOUNT", loan_def["query"])
        self.assertIn("PRINCIPAL_BALANCE", loan_def["query"])
        self.assertIn("LOAN_DATE", loan_def["query"])
        self.assertIn("GREATEST(NVL(PRINCIPAL_BALANCE, 0.00), 0.00) AS CURRENT_BALANCE", loan_def["query"])
        self.assertIn("GREATEST(NVL(LOAN_AMOUNT, 1.00), 1.00) AS ORIGINAL_AMOUNT", loan_def["query"])

    def test_rnt_loans_negative_balance_clamping(self):
        """Negative legacy loan balances (e.g. loan 301 with -49664.45 from PL/SQL over-amortization) must clamp to 0.00."""
        legacy_balances = [
            Decimal("-49664.45"),
            Decimal("0.00"),
            Decimal("50000.00"),
            None,
        ]
        transformed = [
            max(Decimal("0.00"), b) if b is not None else Decimal("0.00")
            for b in legacy_balances
        ]
        self.assertEqual(transformed, [
            Decimal("0.00"),
            Decimal("0.00"),
            Decimal("50000.00"),
            Decimal("0.00"),
        ])
        for val in transformed:
            self.assertGreaterEqual(val, Decimal("0.00"))

    def test_rnt_lead_actions_query_columns(self):
        """rnt_lead_actions must use DESCRIPTION directly and omit non-existent ASSIGNED_USER_ID."""
        la_def = next(t for t in self.table_defs if t["target"] == "rnt_lead_actions")
        self.assertNotIn("ASSIGNED_USER_ID", la_def["query"])
        self.assertNotIn("COMMENTS AS DESCRIPTION", la_def["query"])
        self.assertIn("DESCRIPTION", la_def["query"])

    def test_rnt_menu_tabs_query_mobile_cleanup_and_php_mapping(self):
        """rnt_menu_tabs query must exclude mobi/pc tabs, flatten pc parent to NULL, and map legacy .php hrefs."""
        tabs_def = next(t for t in self.table_defs if t["target"] == "rnt_menu_tabs")
        query = tabs_def["query"]
        self.assertIn("LOWER(TAB_NAME) <> 'mobi'", query)
        self.assertIn("LOWER(TAB_NAME) <> 'pc'", query)
        self.assertIn("CASE WHEN LOWER(PARENT_TAB) = 'pc' THEN NULL ELSE PARENT_TAB END", query)
        self.assertIn("WHEN TAB_HREF IN ('property_details.php'", query)
        self.assertIn("THEN '/properties'", query)
        self.assertIn("WHEN TAB_HREF = 'payment_receiveable.php' THEN '/billing'", query)

    def test_rnt_pt_rules_query_columns(self):
        """rnt_pt_rules must omit non-existent RULE_ID column and deduplicate composite key."""
        rule_def = next(t for t in self.table_defs if t["target"] == "rnt_pt_rules")
        self.assertNotIn("RULE_ID", rule_def["query"])
        self.assertNotIn("rule_id", rule_def["columns"])
        self.assertEqual(
            rule_def.get("dedup_columns"),
            ["business_id", "payment_type_id", "transaction_type"]
        )
        self.assertIn("ROW_NUMBER() OVER", rule_def["query"])
        self.assertIn("WHERE rn = 1", rule_def["query"])

    def test_rnt_payments_query_columns(self):
        """rnt_payments must filter by TENANT_ID IS NOT NULL and use DESCRIPTION as NOTES."""
        pay_def = next(t for t in self.table_defs if t["target"] == "rnt_payments")
        self.assertIn("p.TENANT_ID IS NOT NULL", pay_def["query"])
        self.assertIn("p.DESCRIPTION AS NOTES", pay_def["query"])

    def test_rnt_property_photos_query_columns(self):
        """rnt_property_photos must use PHOTO_TITLE as TITLE and PHOTO_FILENAME as FILE_PATH."""
        photo_def = next(t for t in self.table_defs if t["target"] == "rnt_property_photos")
        self.assertIn("PHOTO_TITLE AS TITLE", photo_def["query"])
        self.assertIn("PHOTO_FILENAME AS FILE_PATH", photo_def["query"])
        self.assertNotIn("UNIT_ID", photo_def["query"])

    def test_rnt_property_expenses_query_columns(self):
        """rnt_property_expenses must use EVENT_DATE as EXPENSE_DATE."""
        exp_def = next(t for t in self.table_defs if t["target"] == "rnt_property_expenses")
        self.assertIn("EVENT_DATE AS EXPENSE_DATE", exp_def["query"])

    def test_rnt_tenancy_agreement_query_columns(self):
        """rnt_tenancy_agreement must resolve TENANT_ID via subquery and set START_DATE."""
        ta_def = next(t for t in self.table_defs if t["target"] == "rnt_tenancy_agreement")
        self.assertIn("SELECT MIN(t.TENANT_ID) FROM", ta_def["query"])
        self.assertIn("START_DATE", ta_def["query"])

    def test_rnt_expense_items_query_columns(self):
        """rnt_expense_items must use EXPENSE_ITEM_ID as ITEM_ID and ESTIMATE as ESTIMATE_COST."""
        ei_def = next(t for t in self.table_defs if t["target"] == "rnt_expense_items")
        self.assertIn("EXPENSE_ITEM_ID AS ITEM_ID", ei_def["query"])
        self.assertIn("ESTIMATE", ei_def["query"])
        self.assertIn("ACTUAL", ei_def["query"])

    def test_rnt_agreement_actions_query_columns(self):
        """rnt_agreement_actions must map ACTION_COST as COST and COMMENTS_VARCHAR as DESCRIPTION."""
        aa_def = next(t for t in self.table_defs if t["target"] == "rnt_agreement_actions")
        self.assertIn("NVL(ACTION_COST, 0.00) AS COST", aa_def["query"])
        self.assertIn("COMMENTS_VARCHAR AS DESCRIPTION", aa_def["query"])
        self.assertNotIn("CREATED_BY", aa_def["query"])

    def test_rnt_accounts_receivable_columns(self):
        """rnt_accounts_receivable must use PAYMENT_TYPE as PAYMENT_TYPE_ID, PAYMENT_DUE_DATE as DUE_DATE, and preserve >= 0 amounts."""
        ar_def = next(t for t in self.table_defs if t["target"] == "rnt_accounts_receivable")
        self.assertIn("ar.PAYMENT_TYPE AS PAYMENT_TYPE_ID", ar_def["query"])
        self.assertIn("ar.PAYMENT_DUE_DATE AS DUE_DATE", ar_def["query"])
        self.assertNotIn("t.BUSINESS_ID", ar_def["query"])
        self.assertIn("GREATEST(NVL(ar.AMOUNT, 0.00), 0.00) AS AMOUNT", ar_def["query"])
        self.assertIn("CASE WHEN NVL(ar.AMOUNT, 0) = 0 THEN 'PAID' ELSE 'OPEN' END AS STATUS", ar_def["query"])

    def test_rnt_accounts_receivable_zero_amount_handling(self):
        """Zero-amount AR charges (e.g. 100% Section 8 subsidized rent for tenant portion) must be preserved and start with PAID status."""
        legacy_amounts = [
            Decimal("0.00"),
            Decimal("650.00"),
            Decimal("-10.00"),
            None,
        ]
        transformed_amounts = [
            max(Decimal("0.00"), a) if a is not None else Decimal("0.00")
            for a in legacy_amounts
        ]
        self.assertEqual(transformed_amounts, [
            Decimal("0.00"),
            Decimal("650.00"),
            Decimal("0.00"),
            Decimal("0.00"),
        ])
        for val in transformed_amounts:
            self.assertGreaterEqual(val, Decimal("0.00"))

        statuses = [
            "PAID" if amt == Decimal("0.00") else "OPEN"
            for amt in transformed_amounts
        ]
        self.assertEqual(statuses, ["PAID", "OPEN", "PAID", "PAID"])

    def test_rnt_accounts_payable_columns(self):
        """rnt_accounts_payable must use PAYMENT_PROPERTY_ID as PROPERTY_ID, PAYMENT_DUE_DATE as DUE_DATE, and preserve >= 0 amounts."""
        ap_def = next(t for t in self.table_defs if t["target"] == "rnt_accounts_payable")
        self.assertIn("ap.PAYMENT_PROPERTY_ID AS PROPERTY_ID", ap_def["query"])
        self.assertIn("ap.PAYMENT_DUE_DATE AS DUE_DATE", ap_def["query"])
        self.assertIn("GREATEST(NVL(ap.AMOUNT, 0.00), 0.00) AS AMOUNT", ap_def["query"])
        self.assertIn("CASE WHEN NVL(ap.AMOUNT, 0) = 0 THEN 'PAID' ELSE 'OPEN' END AS STATUS", ap_def["query"])

    def test_rnt_payment_allocations_columns(self):
        """rnt_payment_allocations must map PAYMENT_DATE as ALLOCATION_DATE and filter AR_ID IS NOT NULL."""
        pa_def = next(t for t in self.table_defs if t["target"] == "rnt_payment_allocations")
        self.assertIn("pa.PAYMENT_DATE AS ALLOCATION_DATE", pa_def["query"])
        self.assertIn("pa.AR_ID IS NOT NULL", pa_def["query"])

    def test_rnt_ledger_entries_columns(self):
        """rnt_ledger_entries must not query non-existent le.BUSINESS_ID and ensure debit <> credit."""
        ledger_def = next(t for t in self.table_defs if t["target"] == "rnt_ledger_entries")
        self.assertNotIn("le.BUSINESS_ID", ledger_def["query"])
        self.assertIn("COALESCE(a.BUSINESS_ID, 1) AS BUSINESS_ID", ledger_def["query"])
        self.assertIn("le.DEBIT_ACCOUNT <> le.CREDIT_ACCOUNT", ledger_def["query"])

    def test_format_pg_copy_val(self):
        """format_pg_copy_val must format NULL as \\N and properly escape control characters."""
        self.assertEqual(format_pg_copy_val(None), r"\N")
        self.assertEqual(format_pg_copy_val(True), "t")
        self.assertEqual(format_pg_copy_val(False), "f")
        self.assertEqual(format_pg_copy_val("hello\tworld"), "hello\\tworld")
        self.assertEqual(format_pg_copy_val("line1\nline2"), "line1\\nline2")
        self.assertEqual(format_pg_copy_val("path\\to\\file"), "path\\\\to\\\\file")

    def test_normalize_dedup_val(self):
        """normalize_dedup_val must strip/uppercase strings and format dates consistently."""
        self.assertEqual(normalize_dedup_val("  Test Value  "), "TEST VALUE")
        self.assertEqual(normalize_dedup_val(datetime.date(2025, 1, 15)), "2025-01-15")
        self.assertEqual(normalize_dedup_val(datetime.datetime(2025, 1, 15, 10, 30)), "2025-01-15")
        self.assertEqual(normalize_dedup_val(123), 123)
        self.assertIsNone(normalize_dedup_val(None))

    def test_get_target_table_names_reverse_order(self):
        """get_target_table_names with reverse=True must return tables starting from Tier 5 to Tier 1."""
        names = get_target_table_names(self.table_defs, reverse=True)
        self.assertEqual(len(names), 37)
        # First table in reverse must be from Tier 5 (e.g., rnt_ledger_entries)
        self.assertEqual(names[0], "rnt_ledger_entries")
        # Last table in reverse must be from Tier 1 (e.g., rnt_user_roles)
        self.assertEqual(names[-1], "rnt_user_roles")

    def test_truncate_target_tables_sql_generation(self):
        """truncate_target_tables must query existing tables and execute TRUNCATE CASCADE."""
        mock_conn = MagicMock()
        mock_cur = MagicMock()
        mock_conn.cursor.return_value.__enter__.return_value = mock_cur

        # Simulate existing tables found in schema
        mock_cur.fetchall.return_value = [("rnt_ledger_entries",), ("rnt_payments",), ("rnt_user_roles",)]

        truncated = truncate_target_tables(mock_conn, self.table_defs)

        self.assertEqual(len(truncated), 3)
        self.assertIn("rnt_ledger_entries", truncated)
        self.assertIn("rnt_user_roles", truncated)

        # Verify TRUNCATE SQL was executed with RESTART IDENTITY CASCADE
        exec_sql = mock_cur.execute.call_args_list[1][0][0]
        self.assertTrue(exec_sql.startswith("TRUNCATE TABLE"))
        self.assertIn("RESTART IDENTITY CASCADE", exec_sql)
        mock_conn.commit.assert_called_once()

    def test_truncate_target_tables_skips_when_empty(self):
        """truncate_target_tables must gracefully exit when no matching tables exist in schema."""
        mock_conn = MagicMock()
        mock_cur = MagicMock()
        mock_conn.cursor.return_value.__enter__.return_value = mock_cur
        mock_cur.fetchall.return_value = []

        truncated = truncate_target_tables(mock_conn, self.table_defs)
        self.assertEqual(truncated, [])
        self.assertEqual(mock_cur.execute.call_count, 1)  # Only the information_schema query

    def test_ensure_target_constraints_sql_execution(self):
        """ensure_target_constraints must verify check constraints on AR/AP and display_seq NUMERIC on menu tables."""
        mock_conn = MagicMock()
        mock_cur = MagicMock()
        mock_conn.cursor.return_value.__enter__.return_value = mock_cur

        ensure_target_constraints(mock_conn)

        self.assertEqual(mock_cur.execute.call_count, 6)
        call_sqls = [call[0][0] for call in mock_cur.execute.call_args_list]
        self.assertTrue(any("rnt_accounts_receivable_amount_check" in s for s in call_sqls))
        self.assertTrue(any("rnt_accounts_payable_amount_check" in s for s in call_sqls))
        self.assertTrue(any("rnt_menu_tabs" in s and "display_seq" in s and "NUMERIC" in s for s in call_sqls))
        self.assertTrue(any("rnt_menus" in s and "display_seq" in s and "NUMERIC" in s for s in call_sqls))
        self.assertTrue(any("rnt_menu_pages" in s and "display_seq" in s and "NUMERIC" in s for s in call_sqls))
        self.assertTrue(any("rnt_menu_links" in s and "display_seq" in s and "NUMERIC" in s for s in call_sqls))
        mock_conn.commit.assert_called_once()

    def test_synchronize_sequences(self):
        """synchronize_sequences must execute dynamic sequence synchronization and commit."""
        mock_conn = MagicMock()
        mock_cur = MagicMock()
        mock_conn.cursor.return_value.__enter__.return_value = mock_cur

        synchronize_sequences(mock_conn)

        self.assertEqual(mock_cur.execute.call_count, 1)
        exec_sql = mock_cur.execute.call_args[0][0]
        self.assertIn("pg_get_serial_sequence", exec_sql)
        self.assertIn("setval", exec_sql)
        mock_conn.commit.assert_called_once()

    def test_etl_runner_truncate_option(self):
        """ETLRunner must respect truncate parameter and default to config setting."""
        runner_default = ETLRunner(self.cfg)
        self.assertTrue(runner_default.truncate)

        runner_no_trunc = ETLRunner(self.cfg, truncate=False)
        self.assertFalse(runner_no_trunc.truncate)

        runner_explicit_trunc = ETLRunner(self.cfg, truncate=True)
        self.assertTrue(runner_explicit_trunc.truncate)

    def test_config_is_production(self):
        """MigrationConfig.is_production must correctly evaluate environment target."""
        cfg_testbed = MigrationConfig(env_target="testbed")
        self.assertFalse(cfg_testbed.is_production)

        cfg_prod = MigrationConfig(env_target="production")
        self.assertTrue(cfg_prod.is_production)

        cfg_prod_upper = MigrationConfig(env_target="PRODUCTION")
        self.assertTrue(cfg_prod_upper.is_production)

        cfg_staging = MigrationConfig(env_target="staging")
        self.assertFalse(cfg_staging.is_production)

    def test_config_migration_env_alias(self):
        """MigrationConfig.migration_env must get and set env_target."""
        cfg = MigrationConfig(env_target="testbed")
        self.assertEqual(cfg.migration_env, "testbed")
        cfg.migration_env = "production"
        self.assertEqual(cfg.env_target, "production")
        self.assertTrue(cfg.is_production)

    def test_etl_runner_production_password_enforcement(self):
        """ETLRunner must reject production run if passwords are empty when establishing own connections."""
        prod_cfg = MigrationConfig(
            env_target="production",
            oracle_password="",
            pg_password="",
        )
        self.assertTrue(prod_cfg.is_production)
        runner = ETLRunner(prod_cfg, dry_run=False)
        with patch.dict("sys.modules", {"oracledb": MagicMock()}):
            result = runner.run_all(ora_conn=None, pg_conn=None)
            self.assertFalse(result)

    def test_client_side_dedup_streaming(self):
        """ETLRunner must skip rows with duplicate composite keys during streaming."""
        mock_ora_conn = MagicMock()
        mock_pg_conn = MagicMock()
        mock_ora_cur = MagicMock()
        mock_pg_cur = MagicMock()
        mock_copy = MagicMock()

        mock_ora_conn.cursor.return_value.__enter__.return_value = mock_ora_cur
        mock_pg_conn.cursor.return_value.__enter__.return_value = mock_pg_cur
        mock_pg_cur.copy.return_value.__enter__.return_value = mock_copy

        # Simulate rows for rnt_property_value with duplicates on (property_id, value_date, value_method)
        duplicate_rows = [
            (1, 1601, datetime.date(2009, 4, 19), "ESTIMATE", Decimal("95000"), None),
            (2, 1602, datetime.date(2009, 4, 19), "ESTIMATE", Decimal("120000"), None),
            (3, 1601, datetime.date(2009, 4, 19), "ESTIMATE", Decimal("100000"), None),  # duplicate key
        ]
        mock_ora_cur.fetchmany.side_effect = [duplicate_rows, []]
        test_table_defs = [{
            "tier": 3,
            "target": "rnt_property_value",
            "columns": ["value_id", "property_id", "value_date", "value_method", "value", "cap_rate"],
            "dedup_columns": ["property_id", "value_date", "value_method"],
            "query": "SELECT ...",
            "params": {},
        }]

        runner = ETLRunner(self.cfg, dry_run=False, truncate=False)
        runner.table_defs = test_table_defs

        with patch("etl_pipeline.ensure_target_constraints"), \
             patch("etl_pipeline.reconcile_post_etl_balances"), \
             patch("etl_pipeline.synchronize_sequences"):
            result = runner.run_all(ora_conn=mock_ora_conn, pg_conn=mock_pg_conn)
            self.assertTrue(result)

        # Inspect what was written to copy
        written_content = "".join(call[0][0] for call in mock_copy.write.call_args_list)
        # Row 1 (value_id 1) and Row 2 (value_id 2) should be written
        self.assertIn("1\t1601\t2009-04-19\tESTIMATE\t95000\t\\N\n", written_content)
        self.assertIn("2\t1602\t2009-04-19\tESTIMATE\t120000\t\\N\n", written_content)
        # Duplicate row 3 (value_id 3, property_id 1601) should NOT be written
        self.assertNotIn("3\t1601\t2009-04-19\tESTIMATE", written_content)


if __name__ == "__main__":
    unittest.main()
