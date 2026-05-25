from typing import Annotated

from fastapi import Depends, Header, HTTPException
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer

from src.auth.security import decode_access_token
from src.config import validate_database_url
from src.utils.database import Database
from src.utils.tenancy_db import TenancyDB, ensure_tenancy_schema

import psycopg2
from psycopg2.extras import RealDictCursor

_bearer = HTTPBearer(auto_error=False)


def _tenancy_conn():
    conn = psycopg2.connect(
        validate_database_url(), cursor_factory=RealDictCursor
    )
    ensure_tenancy_schema(conn)
    return conn


def get_current_user(
    credentials: Annotated[
        HTTPAuthorizationCredentials | None, Depends(_bearer)
    ],
) -> dict:
    if not credentials or not credentials.credentials:
        raise HTTPException(
            status_code=401,
            detail="Authentication required. Log in to continue.",
        )
    try:
        payload = decode_access_token(credentials.credentials)
        user_id = int(payload.get("sub", 0))
    except Exception as e:
        raise HTTPException(status_code=401, detail="Invalid or expired token") from e

    conn = _tenancy_conn()
    try:
        tenancy = TenancyDB(conn)
        user = tenancy.get_user_by_id(user_id)
    finally:
        conn.close()

    if not user:
        raise HTTPException(status_code=401, detail="User not found")
    return user


def get_workspace_id(
    user: Annotated[dict, Depends(get_current_user)],
    x_workspace_id: Annotated[int | None, Header(alias="X-Workspace-Id")] = None,
) -> int:
    ws_id = x_workspace_id or user.get("active_workspace_id")
    if not ws_id:
        raise HTTPException(
            status_code=400,
            detail="No workspace selected. Create or join a workspace in Settings.",
        )
    conn = _tenancy_conn()
    try:
        tenancy = TenancyDB(conn)
        if not tenancy.user_has_workspace(user["id"], ws_id):
            raise HTTPException(
                status_code=403,
                detail="You do not have access to this workspace.",
            )
    finally:
        conn.close()
    return int(ws_id)


def get_tenant_db(
    workspace_id: Annotated[int, Depends(get_workspace_id)],
):
    db = Database(workspace_id)
    try:
        yield db
    finally:
        db.close()
