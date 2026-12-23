from sqlalchemy import (
    Column,
    Integer,
    String,
    DateTime,
    ForeignKey,
    UniqueConstraint,
    Boolean
)
from sqlalchemy.sql import func

from database import Base


# User Model
class User(Base):
    __tablename__ = "users"

    id = Column(Integer, primary_key=True, index=True)
    username = Column(String(100), unique=True, nullable=False)
    email = Column(String(150), unique=True, nullable=False)
    hashed_password = Column(String(255), nullable=False)
    role = Column(String(30), default="individual", nullable=False)
    failed_login_attempts = Column(Integer, default=0, nullable=False)
    created_at = Column(
        DateTime(timezone=True),
        server_default=func.now()
    )


class File(Base):
    __tablename__ = "files"

    id = Column(Integer, primary_key=True, index=True)
    filename = Column(String(255), nullable=False)
    file_size = Column(Integer, nullable=False, default=0)
    file_path = Column(String(500), nullable=True)
    cloud_key = Column(String(500), nullable=True)
    encrypted_key = Column(String(500), nullable=True)
    folder_name = Column(String(100), default="General", nullable=False)   
    category = Column(String(50), default="Others", nullable=False)        
    version = Column(Integer, default=1, nullable=False)                  
    uploaded_by = Column(Integer, nullable=False)
    uploaded_at = Column(
        DateTime(timezone=True),
        server_default=func.now()
    )


# File Share Model
class FileShare(Base):
    __tablename__ = "file_shares"

    id = Column(Integer, primary_key=True, index=True)
    file_id = Column(Integer, ForeignKey("files.id"), nullable=False)
    shared_by_user_id = Column(
        Integer,
        ForeignKey("users.id"),
        nullable=False
    )
    shared_with_user_id = Column(
        Integer,
        ForeignKey("users.id"),
        nullable=False
    )
    permission = Column(String(30), default="viewer", nullable=False)
    expires_at = Column(DateTime(timezone=True), nullable=True)
    created_at = Column(
        DateTime(timezone=True),
        server_default=func.now()
    )

    __table_args__ = (
        UniqueConstraint(
            "file_id",
            "shared_with_user_id",
            name="unique_file_share"
        ),
    )


# Activity Log Model
class ActivityLog(Base):
    __tablename__ = "activity_logs"

    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, ForeignKey("users.id"), nullable=False)
    action = Column(String(100), nullable=False)
    filename = Column(String(255), nullable=True)
    timestamp = Column(
        DateTime(timezone=True),
        server_default=func.now()
    )


    # Notification Model
class Notification(Base):
    __tablename__ = "notifications"

    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, ForeignKey("users.id"), nullable=False)
    title = Column(String(255), nullable=False)
    message = Column(String(500), nullable=False)
    notification_type = Column(String(50), default="info")
    is_read = Column(Boolean, default=False)
    created_at = Column(
        DateTime(timezone=True),
        server_default=func.now()
    )


# --------------------------------
# Team Model
# --------------------------------

class Team(Base):
    __tablename__ = "teams"

    id = Column(Integer, primary_key=True, index=True)
    name = Column(String(150), nullable=False)
    created_by = Column(
        Integer,
        ForeignKey("users.id"),
        nullable=False
    )
    created_at = Column(
        DateTime(timezone=True),
        server_default=func.now()
    )


# --------------------------------
# Team Member Model
# --------------------------------

class TeamMember(Base):
    __tablename__ = "team_members"

    id = Column(Integer, primary_key=True, index=True)

    team_id = Column(
        Integer,
        ForeignKey("teams.id"),
        nullable=False
    )

    user_id = Column(
        Integer,
        ForeignKey("users.id"),
        nullable=False
    )

    member_role = Column(
        String(30),
        default="member",
        nullable=False
    )

    joined_at = Column(
        DateTime(timezone=True),
        server_default=func.now()
    )

    __table_args__ = (
        UniqueConstraint(
            "team_id",
            "user_id",
            name="unique_team_member"
        ),
    )


# --------------------------------
# Team Group Model
# --------------------------------

class TeamGroup(Base):
    __tablename__ = "team_groups"

    id = Column(Integer, primary_key=True, index=True)

    team_id = Column(
        Integer,
        ForeignKey("teams.id"),
        nullable=False
    )

    name = Column(String(150), nullable=False)

    created_by = Column(
        Integer,
        ForeignKey("users.id"),
        nullable=False
    )

    created_at = Column(
        DateTime(timezone=True),
        server_default=func.now()
    )


# --------------------------------
# Team Group Member Model
# --------------------------------

class TeamGroupMember(Base):
    __tablename__ = "team_group_members"

    id = Column(Integer, primary_key=True, index=True)

    group_id = Column(
        Integer,
        ForeignKey("team_groups.id"),
        nullable=False
    )

    user_id = Column(
        Integer,
        ForeignKey("users.id"),
        nullable=False
    )

    added_at = Column(
        DateTime(timezone=True),
        server_default=func.now()
    )

    __table_args__ = (
        UniqueConstraint(
            "group_id",
            "user_id",
            name="unique_group_member"
        ),
    )