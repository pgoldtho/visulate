"""
Configuration module for Oracle to PostgreSQL Data Extraction & Loading Pipeline.
Supports parameterization for Testbed (pdb22) rehearsal and designated Production cutover.
Integrates with the dual-layer configuration hierarchy (config/default.env and .env).
"""
import os
from dataclasses import dataclass

try:
    from config_loader import config as central_config
except ImportError:
    try:
        from tools.migration.config_loader import config as central_config
    except ImportError:
        central_config = None


@dataclass
class MigrationConfig:
    env_target: str = os.getenv(
        "MIGRATION_ENV",
        central_config.get("MIGRATION_ENV", "testbed") if central_config else "testbed",
    )

    # Oracle Source Parameters
    oracle_host: str = os.getenv(
        "ORACLE_HOST",
        central_config.get("ORACLE_HOST", "localhost") if central_config else "localhost",
    )
    oracle_port: int = int(
        os.getenv(
            "ORACLE_PORT",
            str(central_config.get_int("ORACLE_PORT", 1521)) if central_config else "1521",
        )
    )
    oracle_service: str = os.getenv(
        "ORACLE_SERVICE_NAME",
        central_config.get("ORACLE_SERVICE_NAME", "pdb22") if central_config else "pdb22",
    )
    oracle_sid: str = os.getenv("ORACLE_SID", "")
    oracle_user: str = os.getenv(
        "ORACLE_USER",
        central_config.get("ORACLE_USER", "RNTMGR2") if central_config else "RNTMGR2",
    )
    oracle_password: str = os.getenv(
        "ORACLE_PASSWORD",
        central_config.get("ORACLE_PASSWORD", "") if central_config else "",
    )
    oracle_schema: str = os.getenv("ORACLE_SCHEMA", "RNTMGR2")

    # PostgreSQL Target Parameters (supports PG_* and DB_* variables)
    pg_host: str = os.getenv(
        "PG_HOST",
        os.getenv("DB_HOST", central_config.get("DB_HOST", "localhost") if central_config else "localhost"),
    )
    pg_port: int = int(
        os.getenv(
            "PG_PORT",
            os.getenv("DB_PORT", str(central_config.get_int("DB_PORT", 5432)) if central_config else "5432"),
        )
    )
    pg_database: str = os.getenv(
        "PG_DATABASE",
        os.getenv("DB_NAME", central_config.get("DB_NAME", "property_mgmt_test") if central_config else "property_mgmt_test"),
    )
    pg_user: str = os.getenv(
        "PG_USER",
        os.getenv("DB_USER", central_config.get("DB_USER", "postgres") if central_config else "postgres"),
    )
    pg_password: str = os.getenv(
        "PG_PASSWORD",
        os.getenv("DB_PASSWORD", central_config.get("DB_PASSWORD", "postgres") if central_config else "postgres"),
    )
    pg_schema: str = os.getenv(
        "PG_SCHEMA",
        os.getenv("DB_SCHEMA", central_config.get("DB_SCHEMA", "public") if central_config else "public"),
    )
    pg_dsn: str = os.getenv("PG_DSN", "")

    # Performance & Filters
    batch_size: int = int(
        os.getenv(
            "ETL_BATCH_SIZE",
            str(central_config.get_int("ETL_BATCH_SIZE", 5000)) if central_config else "5000",
        )
    )
    date_cutoff: str = os.getenv("ETL_DATE_CUTOFF", "2025-12-31 23:59:59")
    truncate_target: bool = (
        central_config.get_bool("ETL_TRUNCATE_TARGET", True)
        if central_config
        else os.getenv("ETL_TRUNCATE_TARGET", "true").lower() in ("true", "1", "yes", "on")
    )

    @property
    def is_production(self) -> bool:
        """Indicates whether execution is targeted against production."""
        return (self.env_target or "").strip().lower() == "production"

    @property
    def migration_env(self) -> str:
        """Alias for env_target."""
        return self.env_target

    @migration_env.setter
    def migration_env(self, value: str) -> None:
        self.env_target = value


def get_config() -> MigrationConfig:
    return MigrationConfig()
