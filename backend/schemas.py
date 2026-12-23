from pydantic import BaseModel, field_validator
from typing import Optional
from datetime import datetime, timezone
from typing import Optional, Literal, List


class UserRegister(BaseModel):
    username: str
    email: str
    password: str
    role: str = "individual"

class UserLogin(BaseModel):
    email: str
    password: str


class UserResponse(BaseModel):
    id: int
    username: str
    email: str
    role: str

    class Config:
        from_attributes = True


class FileShareCreate(BaseModel):
    file_id: int

    # Individual sharing
    shared_with_email: Optional[str] = None

    # Team Group / Bulk sharing
    shared_with_emails: Optional[List[str]] = None

    permission: str = "view"
    expires_at: Optional[datetime] = None

    @field_validator("expires_at")
    @classmethod
    def validate_expiry(cls, value):
        if value is not None:
            if value.tzinfo is None:
                raise ValueError("Expiry date must include timezone")
            if value <= datetime.now(timezone.utc):
                raise ValueError("Expiry date must be in the future")
        return value

    

class UserRoleUpdate(BaseModel):
    role: Literal["individual", "team", "guest"]


# --------------------------------
# Team Schemas
# --------------------------------

class TeamCreate(BaseModel):
    name: str


class TeamMemberAdd(BaseModel):
    email: str


class TeamGroupCreate(BaseModel):
    team_id: int
    name: str


class TeamGroupMemberAdd(BaseModel):
    group_id: int
    email: str


class TeamShareCreate(BaseModel):
    file_id: int
    group_id: int
    permission: Literal["view", "download"] = "view"
    expires_at: Optional[datetime] = None