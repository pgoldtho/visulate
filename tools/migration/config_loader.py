"""
Visulate Property Management - Deterministic Configuration Loader
Implements the dual-layer configuration hierarchy:
  1. Process Environment Variables (os.environ) - Highest precedence
  2. Isolated Shared Secrets (.env)             - Medium precedence
  3. Committed Non-Sensitive Defaults (config/default.env) - Baseline defaults

Supports Google Drive (preferred), Google Cloud Storage (GCS), and Local storage drivers.
Completely removes legacy AWS S3 dependencies.
"""

from __future__ import annotations

import os
import re
from pathlib import Path
from typing import Any, Dict, List, Optional, Union


def find_project_root(anchor_file: str = "config/default.env") -> Path:
    """
    Deterministically traverses parent directories to find the project repository root.
    """
    current = Path(__file__).resolve().parent
    for _ in range(6):
        if (current / anchor_file).is_file():
            return current
        if (current / ".git").is_dir():
            return current
        if current.parent == current:
            break
        current = current.parent
    return Path.cwd()


def parse_env_file(filepath: Union[str, Path]) -> Dict[str, str]:
    """
    Parses a key-value .env formatted file handling quotes, comments, and whitespace.
    """
    path = Path(filepath)
    if not path.is_file():
        return {}

    env_vars: Dict[str, str] = {}
    with open(path, "r", encoding="utf-8") as f:
        for line in f:
            stripped = line.strip()
            # Ignore empty lines and comment lines
            if not stripped or stripped.startswith("#"):
                continue

            # Key-Value match
            match = re.match(r"^([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*)$", stripped)
            if not match:
                continue

            key, raw_val = match.group(1), match.group(2).strip()

            # Handle quoted strings and inline comments
            if (raw_val.startswith('"') and raw_val.endswith('"')) or (
                raw_val.startswith("'") and raw_val.endswith("'")
            ):
                val = raw_val[1:-1]
            else:
                # Remove inline comment if present
                val = re.split(r"\s+#", raw_val, maxsplit=1)[0].strip()

            env_vars[key] = val

    return env_vars


class Config:
    """
    Central Configuration Provider with type coercion and connection string helpers.
    """

    def __init__(
        self,
        root_dir: Optional[Union[str, Path]] = None,
        default_env_path: str = "config/default.env",
        secret_env_path: str = ".env",
    ):
        self.root_dir = Path(root_dir) if root_dir else find_project_root()
        self.default_env_file = self.root_dir / default_env_path
        self.secret_env_file = self.root_dir / secret_env_path

        # Layer 1: Load non-sensitive defaults from config/default.env
        self._defaults = parse_env_file(self.default_env_file)

        # Layer 2: Load secrets from .env
        self._secrets = parse_env_file(self.secret_env_file)

        # Merged dictionary (Defaults overridden by Secrets)
        self._combined = {**self._defaults, **self._secrets}

    def get(self, key: str, default: Optional[str] = None) -> Optional[str]:
        """
        Retrieves configuration value with precedence:
          os.environ > .env secrets > config/default.env defaults > parameter default
        """
        if key in os.environ and os.environ[key] != "":
            return os.environ[key]
        return self._combined.get(key, default)

    def get_int(self, key: str, default: int = 0) -> int:
        val = self.get(key)
        if val is None or val == "":
            return default
        try:
            return int(val)
        except ValueError:
            return default

    def get_bool(self, key: str, default: bool = False) -> bool:
        val = self.get(key)
        if val is None or val == "":
            return default
        return val.strip().lower() in ("true", "1", "yes", "on", "t")

    def get_path(self, key: str, default: Optional[str] = None) -> Optional[Path]:
        val = self.get(key, default)
        if not val:
            return None
        p = Path(val)
        return p if p.is_absolute() else (self.root_dir / p).resolve()

    # --------------------------------------------------------------------------
    # Environment & Cutover Properties
    # --------------------------------------------------------------------------
    @property
    def migration_env(self) -> str:
        """
        Returns active migration environment: 'testbed' or 'production'.
        """
        return (self.get("MIGRATION_ENV", "testbed") or "testbed").strip().lower()

    @property
    def is_production(self) -> bool:
        """
        Indicates whether active migration environment is production.
        """
        return self.migration_env == "production"

    # --------------------------------------------------------------------------
    # Database Connection Properties
    # --------------------------------------------------------------------------
    @property
    def postgres_connection_string(self) -> str:
        """
        Constructs target PostgreSQL connection URI.
        """
        user = self.get("DB_USER", "postgres")
        password = self.get("DB_PASSWORD", "")
        host = self.get("DB_HOST", "localhost")
        port = self.get_int("DB_PORT", 5432)
        dbname = self.get("DB_NAME", "cmbs_postgres")
        ssl = self.get_bool("DB_SSL", False)

        auth = f"{user}:{password}@" if password else f"{user}@"
        ssl_query = "?sslmode=require" if ssl else "?sslmode=prefer"
        return f"postgresql://{auth}{host}:{port}/{dbname}{ssl_query}"

    @property
    def oracle_dsn(self) -> str:
        """
        Constructs legacy Oracle connection DSN.
        """
        host = self.get("ORACLE_HOST", "localhost")
        port = self.get_int("ORACLE_PORT", 1521)
        service = self.get("ORACLE_SERVICE_NAME", "pdb21")
        return f"{host}:{port}/{service}"

    # --------------------------------------------------------------------------
    # Storage Configuration Properties (Google Drive / GCS / Local)
    # --------------------------------------------------------------------------
    @property
    def storage_driver(self) -> str:
        """
        Returns active storage driver: 'google_drive' (preferred), 'gcs', or 'local'.
        """
        return self.get("STORAGE_DRIVER", "google_drive").lower()

    @property
    def google_credentials_path(self) -> Optional[Path]:
        """
        Resolves path to Google Cloud service account JSON credentials.
        """
        return self.get_path("GOOGLE_APPLICATION_CREDENTIALS")

    @property
    def google_service_account_json(self) -> Optional[str]:
        """
        Retrieves inline Google service account JSON string if configured.
        """
        return self.get("GOOGLE_SERVICE_ACCOUNT_JSON")

    @property
    def google_drive_folder_id(self) -> str:
        """
        Retrieves root Google Drive destination folder ID.
        """
        return self.get("GOOGLE_DRIVE_FOLDER_ID", "root")

    @property
    def gcs_bucket_name(self) -> str:
        """
        Retrieves Google Cloud Storage bucket name.
        """
        return self.get("GCS_BUCKET_NAME", "visulate-property-management-docs")

    @property
    def gcs_project_id(self) -> str:
        """
        Retrieves Google Cloud project ID.
        """
        return self.get("GCS_PROJECT_ID", "visulate-platform")

    @property
    def upload_dir(self) -> Path:
        """
        Resolves local upload directory.
        """
        return self.get_path("UPLOAD_DIR", "./uploads") or (self.root_dir / "uploads")

    # --------------------------------------------------------------------------
    # Validation & Diagnostics
    # --------------------------------------------------------------------------
    def validate_secrets(
        self,
        required_keys: Optional[List[str]] = None,
        require_oracle: bool = True,
    ) -> List[str]:
        """
        Validates presence of required sensitive credentials.
        Returns a list of missing or placeholder secret keys.
        """
        if required_keys is None:
            required_keys = ["DB_PASSWORD", "JWT_SECRET"]
            if require_oracle:
                required_keys.append("ORACLE_PASSWORD")

            # Validate Google credentials if using cloud storage
            driver = self.storage_driver
            if driver in ("google_drive", "gcs"):
                has_file = bool(self.google_credentials_path and self.google_credentials_path.is_file())
                has_json = bool(self.google_service_account_json and len(self.google_service_account_json) > 20)
                has_oauth = bool(self.get("GOOGLE_DRIVE_REFRESH_TOKEN"))

                if not (has_file or has_json or has_oauth):
                    required_keys.append("GOOGLE_APPLICATION_CREDENTIALS")

        missing = []
        for key in required_keys:
            val = self.get(key)
            if not val or "replace_with" in val or "your_" in val:
                missing.append(key)
        return missing

    def as_dict(self, mask_secrets: bool = True) -> Dict[str, Any]:
        """
        Exports combined configuration as a dictionary, masking secret fields by default.
        """
        secret_patterns = re.compile(
            r"(PASSWORD|SECRET|CREDENTIALS|JSON|KEY|TOKEN|PASS)", re.IGNORECASE
        )
        out: Dict[str, Any] = {}

        keys = set(self._defaults.keys()) | set(self._secrets.keys()) | set(os.environ.keys())
        for k in sorted(keys):
            if k in os.environ:
                val = os.environ[k]
            else:
                val = self._combined.get(k, "")

            if mask_secrets and secret_patterns.search(k):
                out[k] = "******" if val else ""
            else:
                out[k] = val

        return out


# Global singleton instance
config = Config()

if __name__ == "__main__":
    print(f"Project root: {config.root_dir}")
    print(f"Target DB:    {config.get('DB_NAME')} on {config.get('DB_HOST')}:{config.get('DB_PORT')}")
    print(f"Storage:      Driver={config.storage_driver}, DriveFolder={config.google_drive_folder_id}")
    missing = config.validate_secrets()
    if missing:
        print(f"WARNING: Missing or unconfigured secrets: {', '.join(missing)}")
    else:
        print("All required credentials are present.")
