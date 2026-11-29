#!/usr/bin/env bash
# =============================================================================
# Multi-Environment Data Migration Execution Wrapper
# Supports --env=testbed (default pdb22) and --env=production cutover
# =============================================================================
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
REPO_ROOT="$(cd "${SCRIPT_DIR}/../.." && pwd)"

# Auto-activate Python virtual environment if not already activated
if [ -z "${VIRTUAL_ENV:-}" ]; then
    if [ -f "${REPO_ROOT}/.venv/bin/activate" ]; then
        echo "[INFO] Activating virtual environment at ${REPO_ROOT}/.venv..."
        # shellcheck disable=SC1091
        source "${REPO_ROOT}/.venv/bin/activate"
    elif [ -f "${SCRIPT_DIR}/.venv/bin/activate" ]; then
        echo "[INFO] Activating virtual environment at ${SCRIPT_DIR}/.venv..."
        # shellcheck disable=SC1091
        source "${SCRIPT_DIR}/.venv/bin/activate"
    fi
fi

ENV_TARGET="testbed"
EXTRA_ARGS=()
IS_DRY_RUN=false

for arg in "$@"; do
    case "${arg}" in
        --env=*)
            ENV_TARGET="${arg#--env=}"
            ;;
        testbed|production)
            ENV_TARGET="${arg}"
            ;;
        --dry-run)
            IS_DRY_RUN=true
            EXTRA_ARGS+=("${arg}")
            ;;
        *)
            EXTRA_ARGS+=("${arg}")
            ;;
    esac
done

echo "=========================================================="
echo " Starting Data Migration Pipeline (Environment: ${ENV_TARGET})"
echo "=========================================================="

export MIGRATION_ENV="${ENV_TARGET}"

if [ "${ENV_TARGET}" = "testbed" ]; then
    echo "[INFO] Targeting TESTBED database (pdb22)..."
    export ORACLE_SERVICE_NAME="${ORACLE_SERVICE_NAME:-pdb22}"
    export ORACLE_USER="${ORACLE_USER:-RNTMGR2}"
    export PG_DATABASE="${PG_DATABASE:-property_mgmt_test}"
elif [ "${ENV_TARGET}" = "production" ]; then
    echo "[WARNING] Targeting DESIGNATED PRODUCTION Oracle database..."
    : "${ORACLE_HOST:?Environment variable ORACLE_HOST must be set for production cutover}"
    : "${ORACLE_SERVICE_NAME:?Environment variable ORACLE_SERVICE_NAME must be set for production cutover}"
    : "${ORACLE_USER:?Environment variable ORACLE_USER must be set for production cutover}"
    : "${ORACLE_PASSWORD:?Environment variable ORACLE_PASSWORD must be set for production cutover}"
    : "${PG_HOST:?Environment variable PG_HOST must be set for production cutover}"
    : "${PG_DATABASE:?Environment variable PG_DATABASE must be set for production cutover}"
    : "${PG_USER:?Environment variable PG_USER must be set for production cutover}"
    : "${PG_PASSWORD:?Environment variable PG_PASSWORD must be set for production cutover}"
else
    echo "[ERROR] Unknown environment: ${ENV_TARGET}. Use 'testbed' or 'production'."
    exit 1
fi

# Pre-flight check: verify required Python dependencies if live run
if [ "${IS_DRY_RUN}" = false ]; then
    if ! python3 -c "import oracledb, psycopg" >/dev/null 2>&1; then
        echo "[ERROR] Required Python packages ('python-oracledb' and 'psycopg') are missing."
        echo "[ERROR] Please activate your virtual environment or install dependencies via:"
        echo "        python3 -m venv .venv"
        echo "        source .venv/bin/activate"
        echo "        pip install -r tools/migration/requirements.txt"
        exit 1
    fi
fi

# 1. Run Python Streaming ETL
echo "[INFO] Launching pure thin-mode Python streaming ETL..."
python3 "${SCRIPT_DIR}/etl_pipeline.py" --env="${ENV_TARGET}" "${EXTRA_ARGS[@]}"

# 2. Reset Sequence Counters (only on live runs)
if [ "${IS_DRY_RUN}" = false ]; then
    echo "[INFO] Synchronizing PostgreSQL sequence counters..."
    if [ -n "${PG_PASSWORD:-}" ]; then
        export PGPASSWORD="${PG_PASSWORD}"
    elif [ -n "${DB_PASSWORD:-}" ]; then
        export PGPASSWORD="${DB_PASSWORD}"
    else
        # Safely resolve credentials via config_loader.py (respecting quotes, comments, and precedence)
        PG_PASS_FROM_CONFIG="$(python3 -c "import sys; sys.path.insert(0, '${SCRIPT_DIR}'); from config_loader import Config; print(Config().get('PG_PASSWORD') or Config().get('DB_PASSWORD') or '')" 2>/dev/null || true)"
        if [ -n "${PG_PASS_FROM_CONFIG}" ]; then
            export PGPASSWORD="${PG_PASS_FROM_CONFIG}"
        else
            echo "[ERROR] Database password is not set. Please set PG_PASSWORD or DB_PASSWORD in your environment or .env file."
            exit 1
        fi
    fi

    psql -h "${PG_HOST:-localhost}" \
         -p "${PG_PORT:-5432}" \
         -U "${PG_USER:-postgres}" \
         -d "${PG_DATABASE:-property_mgmt_test}" \
         -f "${SCRIPT_DIR}/reset-sequences.sql"
else
    echo "[INFO] Dry run validation completed. Skipping sequence counter synchronization."
fi

echo "=========================================================="
echo " Data Migration Pipeline Completed Successfully"
echo "=========================================================="
