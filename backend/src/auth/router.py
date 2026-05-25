from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field

from src.auth.dependencies import get_current_user, get_workspace_id
from src.auth.security import create_access_token
from src.config import APP_VERSION
from src.utils.database import Database
from src.utils.tenancy_db import ROLE_ADMIN, ROLE_OWNER, TenancyDB, ensure_tenancy_schema

import psycopg2
from psycopg2.extras import RealDictCursor

from src.config import validate_database_url

router = APIRouter(prefix="/api/auth", tags=["auth"])


def _tenancy():
    conn = psycopg2.connect(
        validate_database_url(), cursor_factory=RealDictCursor
    )
    ensure_tenancy_schema(conn)
    return conn, TenancyDB(conn)


class SignupBody(BaseModel):
    email: str
    password: str = Field(min_length=8)
    name: str = ""
    workspace_name: str = ""


class LoginBody(BaseModel):
    email: str
    password: str


class WorkspaceCreateBody(BaseModel):
    name: str


class WorkspaceJoinBody(BaseModel):
    invite_code: str


class ActiveWorkspaceBody(BaseModel):
    workspace_id: int


class MemberAddBody(BaseModel):
    email: str
    role: str = "member"


def _auth_response(user: dict, token: str | None = None) -> dict:
    conn, tenancy = _tenancy()
    try:
        workspaces = tenancy.list_workspaces_for_user(user["id"])
    finally:
        conn.close()
    out = {
        "version": APP_VERSION,
        "user": user,
        "workspaces": workspaces,
        "active_workspace_id": user.get("active_workspace_id"),
    }
    if token:
        out["access_token"] = token
        out["token_type"] = "bearer"
    return out


def _seed_new_workspace(workspace_id: int) -> None:
    db = Database(workspace_id, seed=True)
    db.close()


@router.post("/signup")
def signup(body: SignupBody):
    conn, tenancy = _tenancy()
    try:
        created = tenancy.create_user(
            body.email,
            body.password,
            body.name,
            body.workspace_name,
        )
        user = created["user"]
        ws_id = created["workspace"]["id"]
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e)) from e
    finally:
        conn.close()

    _seed_new_workspace(ws_id)
    token = create_access_token(user["id"], user["email"])
    return _auth_response(user, token)


@router.post("/login")
def login(body: LoginBody):
    conn, tenancy = _tenancy()
    try:
        user = tenancy.authenticate(body.email, body.password)
    finally:
        conn.close()
    if not user:
        raise HTTPException(status_code=401, detail="Invalid email or password")
    token = create_access_token(user["id"], user["email"])
    return _auth_response(user, token)


@router.get("/me")
def me(user: Annotated[dict, Depends(get_current_user)]):
    return _auth_response(user)


@router.get("/workspaces")
def list_workspaces(user: Annotated[dict, Depends(get_current_user)]):
    conn, tenancy = _tenancy()
    try:
        workspaces = tenancy.list_workspaces_for_user(user["id"])
    finally:
        conn.close()
    return {"workspaces": workspaces, "active_workspace_id": user.get("active_workspace_id")}


@router.post("/workspaces")
def create_workspace(
    body: WorkspaceCreateBody,
    user: Annotated[dict, Depends(get_current_user)],
):
    conn, tenancy = _tenancy()
    try:
        workspace = tenancy.create_workspace(user["id"], body.name)
        ws_id = workspace["id"]
        user = tenancy.set_active_workspace(user["id"], ws_id) or user
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e)) from e
    finally:
        conn.close()

    _seed_new_workspace(ws_id)
    token = create_access_token(user["id"], user["email"])
    return {
        "workspace": workspace,
        "user": user,
        "access_token": token,
        "token_type": "bearer",
    }


@router.post("/workspaces/join")
def join_workspace(
    body: WorkspaceJoinBody,
    user: Annotated[dict, Depends(get_current_user)],
):
    conn, tenancy = _tenancy()
    try:
        workspace = tenancy.join_workspace(user["id"], body.invite_code)
        user = tenancy.set_active_workspace(user["id"], workspace["id"]) or user
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e)) from e
    finally:
        conn.close()

    token = create_access_token(user["id"], user["email"])
    return {
        "workspace": workspace,
        "user": user,
        "access_token": token,
        "token_type": "bearer",
    }


@router.patch("/workspaces/active")
def set_active_workspace(
    body: ActiveWorkspaceBody,
    user: Annotated[dict, Depends(get_current_user)],
):
    conn, tenancy = _tenancy()
    try:
        updated = tenancy.set_active_workspace(user["id"], body.workspace_id)
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e)) from e
    finally:
        conn.close()
    if not updated:
        raise HTTPException(status_code=404, detail="User not found")
    token = create_access_token(updated["id"], updated["email"])
    return _auth_response(updated, token)


@router.get("/workspaces/{workspace_id}/members")
def list_members(
    workspace_id: int,
    user: Annotated[dict, Depends(get_current_user)],
    active_ws: Annotated[int, Depends(get_workspace_id)],
):
    if workspace_id != active_ws:
        conn, tenancy = _tenancy()
        try:
            if not tenancy.user_has_workspace(user["id"], workspace_id):
                raise HTTPException(status_code=403, detail="Access denied")
        finally:
            conn.close()
    conn, tenancy = _tenancy()
    try:
        members = tenancy.list_members(workspace_id)
        workspace = next(
            (
                w
                for w in tenancy.list_workspaces_for_user(user["id"])
                if w["id"] == workspace_id
            ),
            None,
        )
    finally:
        conn.close()
    return {"members": members, "workspace": workspace}


@router.post("/workspaces/{workspace_id}/members")
def add_member(
    workspace_id: int,
    body: MemberAddBody,
    user: Annotated[dict, Depends(get_current_user)],
    active_ws: Annotated[int, Depends(get_workspace_id)],
):
    if workspace_id != active_ws:
        raise HTTPException(status_code=400, detail="Switch to this workspace first")
    conn, tenancy = _tenancy()
    try:
        role = tenancy.get_member_role(user["id"], workspace_id)
        if role not in (ROLE_OWNER, ROLE_ADMIN):
            raise HTTPException(status_code=403, detail="Only owners/admins can invite")
        member = tenancy.add_member_by_email(workspace_id, body.email, body.role)
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e)) from e
    finally:
        conn.close()
    return {"member": member}


@router.delete("/workspaces/{workspace_id}/members/{member_user_id}")
def remove_member(
    workspace_id: int,
    member_user_id: int,
    user: Annotated[dict, Depends(get_current_user)],
    active_ws: Annotated[int, Depends(get_workspace_id)],
):
    if workspace_id != active_ws:
        raise HTTPException(status_code=400, detail="Switch to this workspace first")
    conn, tenancy = _tenancy()
    try:
        role = tenancy.get_member_role(user["id"], workspace_id)
        if role not in (ROLE_OWNER, ROLE_ADMIN):
            raise HTTPException(status_code=403, detail="Only owners/admins can remove members")
        if not tenancy.remove_member(workspace_id, member_user_id):
            raise HTTPException(status_code=404, detail="Member not found")
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e)) from e
    finally:
        conn.close()
    return {"ok": True}
