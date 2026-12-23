
import os
import shutil
import uuid

from fastapi import (
    FastAPI,
    Depends,
    HTTPException,
    UploadFile,
    File
)

from fastapi.responses import FileResponse
from fastapi.middleware.cors import CORSMiddleware
from fastapi.security import (
    HTTPBearer,
    HTTPAuthorizationCredentials
)

from sqlalchemy.orm import Session

from database import engine, Base, get_db
import models

from schemas import UserRegister, UserLogin, FileShareCreate, UserRoleUpdate

from auth import (
    hash_password,
    verify_password,
    create_access_token,
    verify_token
)
from mongodb import check_mongodb_connection, activity_logs_collection
from redis_config import check_redis_connection
Base.metadata.create_all(bind=engine)
from encryption import encrypt_file, load_key
from encryption import decrypt_file, MARKER
from fastapi.responses import Response
from datetime import datetime, timezone, timedelta
from filebase_client import s3_client, FILEBASE_BUCKET
encryption_key = load_key()
print("ENCRYPTION KEY LENGTH:", len(encryption_key))
print("ENCRYPTION KEY LOADED SUCCESSFULLY")

# --------------------------------
# FastAPI Application
# --------------------------------

app = FastAPI(
    title="TrustShare API",
    description="Intelligent Encrypted File Sharing Platform",
    version="1.0.0"
)
@app.on_event("startup")
def startup_mongodb():
    check_mongodb_connection()

@app.on_event("startup")
def startup_redis():
    check_redis_connection()

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=False,
    allow_methods=["*"],
    allow_headers=["*"],
    expose_headers=["Content-Disposition"]
)

security = HTTPBearer()

UPLOAD_FOLDER = "uploads"

os.makedirs(UPLOAD_FOLDER, exist_ok=True)


# --------------------------------
# Create Database Tables
# --------------------------------

Base.metadata.create_all(bind=engine)


# --------------------------------
# Home API
# --------------------------------

@app.get("/")
def home():

    return {
        "message": "Welcome to TrustShare!",
        "status": "Backend is running successfully"
    }


# --------------------------------
# Health Check API
# --------------------------------

@app.get("/health")
def health():

    return {
        "status": "healthy"
    }


# --------------------------------
# User Registration API
# --------------------------------

@app.post("/register")
def register(
    user: UserRegister,
    db: Session = Depends(get_db)
):

    existing_user = db.query(models.User).filter(
        models.User.email == user.email
    ).first()

    if existing_user:
        raise HTTPException(
            status_code=400,
            detail="Email already registered"
        )

    allowed_roles = ["individual", "team", "guest"]

    selected_role = user.role.lower().strip()

    if selected_role not in allowed_roles:
        raise HTTPException(
            status_code=400,
            detail="Invalid user role"
        )

    new_user = models.User(
        username=user.username,
        email=user.email,
        hashed_password=hash_password(user.password),
        role=selected_role
    )

    db.add(new_user)
    db.commit()
    db.refresh(new_user)

    return {
        "message": "Registration successful",
        "user_id": new_user.id,
        "username": new_user.username,
        "email": new_user.email,
        "role": new_user.role
    }


# --------------------------------
# User Login API
# --------------------------------

@app.post("/login")
def login(
    user: UserLogin,
    db: Session = Depends(get_db)
):
    existing_user = db.query(models.User).filter(
        models.User.email == user.email
    ).first()

    if not existing_user:
        raise HTTPException(
            status_code=401,
            detail="Invalid email or password"
        )

    if not verify_password(
        user.password,
        existing_user.hashed_password
    ):
        existing_user.failed_login_attempts += 1

        if existing_user.failed_login_attempts == 3:
            notification = models.Notification(
                user_id=existing_user.id,
                title="Security Alert",
                message="Three failed login attempts detected on your account.",
                notification_type="security"
            )
            db.add(notification)

        db.commit()

        try:
            activity_logs_collection.insert_one({
                "user_id": existing_user.id,
                "action": "FAILED_LOGIN",
                "email": existing_user.email,
                "timestamp": datetime.now(timezone.utc),
                "details": "Invalid password login attempt"
            })
            print("FAILED LOGIN LOGGED")
        except Exception as mongo_err:
            print("MongoDB failed login log error:", mongo_err)

        raise HTTPException(
            status_code=401,
            detail="Invalid email or password"
        )

    existing_user.failed_login_attempts = 0
    db.commit()

    access_token = create_access_token({
        "sub": str(existing_user.id)
    })

    return {
        "message": "Login successful",
        "access_token": access_token,
        "token_type": "bearer",
        "user": {
            "id": existing_user.id,
            "username": existing_user.username,
            "email": existing_user.email,
            "role": existing_user.role
        }
    }


# --------------------------------
# Get Current Logged-in User
# --------------------------------

def get_current_user(
    credentials: HTTPAuthorizationCredentials = Depends(security),
    db: Session = Depends(get_db)
):

    token = credentials.credentials

    payload = verify_token(token)

    if not payload:

        raise HTTPException(
            status_code=401,
            detail="Invalid or expired token"
        )

    user_id = payload.get("sub")

    if not user_id:

        raise HTTPException(
            status_code=401,
            detail="Invalid token data"
        )

    try:

        user_id = int(user_id)

    except (ValueError, TypeError):

        raise HTTPException(
            status_code=401,
            detail="Invalid user ID in token"
        )

    current_user = db.query(models.User).filter(
        models.User.id == user_id
    ).first()

    if not current_user:

        raise HTTPException(
            status_code=401,
            detail="User not found"
        )

    return current_user


# --------------------------------# Role-Based Access Control
# --------------------------------

# Role-Based Access Control
def require_roles(*allowed_roles):

    def role_checker(
        current_user: models.User = Depends(get_current_user)
    ):

        if current_user.role not in allowed_roles:

            raise HTTPException(
                status_code=403,
                detail="You do not have permission to access this resource"
            )

        return current_user

    return role_checker


# --------------------------------
# User Profile API
# --------------------------------

@app.get("/profile")
def get_profile(
    current_user: models.User = Depends(get_current_user)
):

    return {
        "message": "Access granted",
        "user_id": current_user.id,
        "username": current_user.username,
        "email": current_user.email,
        "role": current_user.role
    }


# --------------------------------
# Workspace Read API
# --------------------------------

@app.get("/workspace/read")
def read_workspace(
    current_user: models.User = Depends(
        require_roles(
            "admin",
            "individual",
            "team",
            "guest"
        )
    )
):

    return {
        "message": "Read access granted",
        "username": current_user.username,
        "role": current_user.role
    }


# --------------------------------
# Workspace Read API
# --------------------------------

@app.get("/workspace/read")
def read_workspace(
    current_user: models.User = Depends(
        require_roles(
            "admin",
            "individual",
            "team",
            "guest"
        )
    )
):

    return {
        "message": "Read access granted",
        "username": current_user.username,
        "role": current_user.role
    }


# --------------------------------
# Admin Only API
# --------------------------------
@app.get("/users/lookup")
def lookup_user(
    email: str,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(get_current_user)
):
    user = db.query(models.User).filter(
        models.User.email == email
    ).first()

    if not user:
        raise HTTPException(
            status_code=404,
            detail="User not found"
        )

    return {
        "id": user.id,
        "username": user.username,
        "email": user.email,
        "role": user.role
    }


@app.get("/admin/users")
def get_all_users(
    current_user: models.User = Depends(
        require_roles("admin")
    ),
    db: Session = Depends(get_db)
):

    users = db.query(models.User).all()

    return {
        "message": "Admin access granted",

        "users": [
            {
                "id": user.id,
                "username": user.username,
                "email": user.email,
                "role": user.role
            }
            for user in users
        ]
    }

@app.put("/admin/users/{user_id}/role")
def update_user_role(
    user_id: int,
    role_data: UserRoleUpdate,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(
        require_roles("admin")
    )
):
    user = db.query(models.User).filter(
        models.User.id == user_id
    ).first()

    if not user:
        raise HTTPException(
            status_code=404,
            detail="User not found"
        )

    if user.role == "admin":
        raise HTTPException(
            status_code=400,
            detail="Admin role cannot be changed"
        )

    allowed_roles = ["individual", "team", "guest"]

    selected_role = role_data.role.lower().strip()

    if selected_role not in allowed_roles:
        raise HTTPException(
            status_code=400,
            detail="Invalid role. Allowed roles: individual, team, guest"
        )

    user.role = selected_role
    db.commit()
    db.refresh(user)

    return {
        "message": "User role updated successfully",
        "user_id": user.id,
        "username": user.username,
        "role": user.role
    }


# --------------------------------
# File Upload API
# --------------------------------

# --------------------------------
# File Upload API - Filebase Cloud
# --------------------------------

@app.post("/files/upload")
async def upload_file(
    file: UploadFile = File(...),
    db: Session = Depends(get_db),
    current_user: models.User = Depends(
        require_roles("individual", "team")
    )
):
    filename = os.path.basename(file.filename or "")

    if not filename:
        raise HTTPException(status_code=400, detail="Invalid filename")

    cloud_key = f"trustshare/{uuid.uuid4().hex}_{filename}"

    try:
        # Read original file
        file_data = await file.read()

        # AES-256 encryption
        encrypted_data = encrypt_file(file_data, encryption_key)
        
        # Upload encrypted data to Filebase
        s3_client.put_object(
            Bucket=FILEBASE_BUCKET,
            Key=cloud_key,
            Body=encrypted_data
        )

        # Save database record
        new_file = models.File(
            filename=filename,
            file_size=len(file_data),
            file_path=None,
            cloud_key=cloud_key,
            uploaded_by=current_user.id
        )

        db.add(new_file)
        db.commit()
        db.refresh(new_file)

        # Activity log
        activity = models.ActivityLog(
            user_id=current_user.id,
            action="UPLOAD",
            filename=filename,
            timestamp=datetime.now(timezone.utc)
        )
        db.add(activity)
        db.commit()

        activity_logs_collection.insert_one({
    "user_id": current_user.id,
    "action": "UPLOAD",
    "filename": filename,
    "timestamp": datetime.now(timezone.utc)
})
        return {
            "message": "File encrypted and uploaded to cloud successfully",
            "file_id": new_file.id,
            "filename": filename,
            "uploaded_by": current_user.username,
            "storage": "Filebase S3"
        }

    except Exception as e:
        db.rollback()
        raise HTTPException(
            status_code=500,
            detail=f"File upload failed: {str(e)}"
        )
# --------------------------------
# File Listing API
# --------------------------------

# File Listing API

@app.get("/files")
def get_files(
    db: Session = Depends(get_db),
    current_user: models.User = Depends(get_current_user)
):
    files = db.query(models.File).all()
    result = []
    total_storage_used = 0
    local_file_count = 0
    local_storage_used = 0

    cloud_file_count = 0
    cloud_storage_used = 0

    local_storage_percentage = 0
    cloud_storage_percentage = 0

    for file in files:

        if (
            current_user.role != "admin"
            and file.uploaded_by != current_user.id
        ):
            share = db.query(models.FileShare).filter(
                models.FileShare.file_id == file.id,
                models.FileShare.shared_with_user_id == current_user.id
            ).first()

            if not share:
                continue

        file_size = file.file_size or 0

        if file.file_path:
            absolute_path = os.path.join(
                os.path.dirname(os.path.abspath(__file__)),
                file.file_path
            )

            if os.path.isfile(absolute_path):
                file_size = os.path.getsize(absolute_path)
                file.file_size = file_size

        total_storage_used += file_size
        if file.cloud_key:
            cloud_file_count += 1
            cloud_storage_used += file_size

        elif file.file_path:
            local_file_count += 1
            local_storage_used += file_size

        result.append({
            "id": file.id,
            "filename": file.filename,
            "file_size": file_size,
            "file_path": file.file_path,
            "cloud_key": file.cloud_key,
            "uploaded_by": file.uploaded_by
        })

    db.commit()

    if total_storage_used > 0:
        local_storage_percentage = round(
        (local_storage_used / total_storage_used) * 100, 2
    )

    cloud_storage_percentage = round(
        (cloud_storage_used / total_storage_used) * 100, 2
    )

    return {
    "total_files": len(result),

    "total_storage_used": total_storage_used,
    "total_storage_used_kb": round(total_storage_used / 1024, 2),
    "total_storage_used_mb": round(total_storage_used / (1024 * 1024), 2),

    "local_storage": {
        "total_files": local_file_count,
        "total_storage_used": local_storage_used,
        "total_storage_used_kb": round(local_storage_used / 1024, 2),
        "total_storage_used_mb": round(local_storage_used / (1024 * 1024), 2)
    },

    "cloud_storage": {
        "total_files": cloud_file_count,
        "total_storage_used": cloud_storage_used,
        "total_storage_used_kb": round(cloud_storage_used / 1024, 2),
        "total_storage_used_mb": round(cloud_storage_used / (1024 * 1024), 2)
    },

    "storage_distribution": {
    "local_storage_percentage": local_storage_percentage,
    "cloud_storage_percentage": cloud_storage_percentage
},

    "files": result
}


# --------------------------------
# File Download API
# --------------------------------
# --------------------------------
# File Download API - Cloud + Local
# --------------------------------

@app.get("/files/download/{file_id}")
def download_file(
    file_id: int,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(get_current_user)
):
    from datetime import datetime, timezone
    import mimetypes
    from cryptography.exceptions import InvalidTag

    # Find file
    file_record = db.query(models.File).filter(
        models.File.id == file_id
    ).first()

    if not file_record:
        raise HTTPException(status_code=404, detail="File not found")

    user_role = (current_user.role or "").strip().lower()
    # Only Individual and Team users can download files
    if user_role not in ["individual", "team"]:
        raise HTTPException(
        status_code=403,
        detail="You do not have permission to download files."
    )
    print(f"DOWNLOAD CHECK -> User: {current_user.email} | Role: '{user_role}' | File Owner: {file_record.uploaded_by}")


    # Check file access permission
    has_access = (
    user_role in ["individual", "team"]
    and file_record.uploaded_by == current_user.id
)

    if not has_access:

        file_share = db.query(models.FileShare).filter(
            models.FileShare.file_id == file_id,
            models.FileShare.shared_with_user_id == current_user.id
        ).first()

        if file_share:

            # Check share permission
            if file_share.permission != "download":
                has_access = False

    else:
        # Check share expiry
        if file_share.expires_at is None:
            has_access = True

        else:
            current_time = datetime.now(timezone.utc)
            expiry_time = file_share.expires_at

            if expiry_time.tzinfo is None:
                expiry_time = expiry_time.replace(
                    tzinfo=timezone.utc
                )

            if expiry_time > current_time:
                has_access = True

        if not has_access:
            try:
                # MongoDB Activity Log
                activity_logs_collection.insert_one({
                    "user_id": current_user.id,
                    "action": "UNAUTHORIZED_ACCESS",
                    "filename": file_record.filename,
                    "timestamp": datetime.now(timezone.utc),
                    "details": "Unauthorized file download attempt"
                })

                # PostgreSQL Security Notification
                notification = models.Notification(
                    user_id=current_user.id,
                    title="Security Alert",
                    message=f"Unauthorized access attempt detected for file: {file_record.filename}",
                    notification_type="security"
                )

                db.add(notification)
                db.commit()

                print("UNAUTHORIZED ACCESS LOGGED")
                print("SECURITY NOTIFICATION CREATED")

            except Exception as security_err:
                db.rollback()
                print("Security logging error:", security_err)

            raise HTTPException(
                status_code=403,
                detail=f"Permission denied for {current_user.email} (role: {user_role})"
            )

    # Retrieve encrypted file
    try:
        if file_record.cloud_key:
            response = s3_client.get_object(
                Bucket=FILEBASE_BUCKET,
                Key=file_record.cloud_key
            )
            stored_data = response["Body"].read()
        elif file_record.file_path and os.path.isfile(file_record.file_path):
            with open(file_record.file_path, "rb") as f:
                stored_data = f.read()
        else:
            raise HTTPException(
                status_code=404,
                detail="File not found in cloud or local storage"
            )
    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(
            status_code=500,
            detail=f"File retrieval failed: {str(e)}"
        )

    # AES-256 decryption
    if stored_data.startswith(MARKER):
        try:
            original_data = decrypt_file(
                stored_data,
                encryption_key
            )
        except InvalidTag:
            raise HTTPException(
                status_code=400,
                detail="Decryption failed: Invalid encryption key or corrupted file."
            )
        except Exception as e:
            print("DECRYPTION ERROR:", repr(e))
            raise HTTPException(
                status_code=500,
                detail="File decryption failed"
            )
    else:
        original_data = stored_data

    # Record download activity
    activity = models.ActivityLog(
        user_id=current_user.id,
        action="DOWNLOAD",
        filename=file_record.filename,
        timestamp=datetime.now(timezone.utc)
    )
    db.add(activity)
    db.commit()

    try:
        activity_logs_collection.insert_one({
            "user_id": current_user.id,
            "action": "DOWNLOAD",
            "filename": file_record.filename,
            "timestamp": datetime.now(timezone.utc)
        })
    except Exception as mongo_err:
        print("MongoDB log error:", mongo_err)

    # Detect unusual file downloads
    try:
        five_minutes_ago = datetime.now(timezone.utc) - timedelta(minutes=5)

        recent_downloads = activity_logs_collection.count_documents({
            "user_id": current_user.id,
            "action": "DOWNLOAD",
            "timestamp": {"$gte": five_minutes_ago}
        })

        print("RECENT DOWNLOAD COUNT:", recent_downloads)

        if recent_downloads >= 5:
            activity_logs_collection.insert_one({
                "user_id": current_user.id,
                "action": "SUSPICIOUS_ACTIVITY",
                "timestamp": datetime.now(timezone.utc),
                "details": "Multiple file downloads detected within 5 minutes"
            })

            notification = models.Notification(
                user_id=current_user.id,
                title="Security Alert",
                message="Suspicious activity detected: Multiple file downloads within 5 minutes.",
                notification_type="security"
            )

            db.add(notification)
            db.commit()

            print("SUSPICIOUS DOWNLOAD ACTIVITY DETECTED")
            print("SECURITY NOTIFICATION CREATED")

    except Exception as err:
        db.rollback()
        print("Suspicious activity detection error:", err)

    file_type, _ = mimetypes.guess_type(file_record.filename)

    return Response(
        content=original_data,
        media_type=file_type or "application/octet-stream",
        headers={
            "Content-Disposition": f'inline; filename="{file_record.filename}"'
        }
    )

# --------------------------------
# File Delete API - Cloud + Local
# --------------------------------
@app.delete("/files/delete/{filename}")
def delete_file(
    filename: str,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(
        require_roles("individual", "team")
    )
):
    safe_filename = os.path.basename(filename)

    query = db.query(models.File).filter(
        models.File.filename == safe_filename
    )

    if current_user.role != "admin":
        query = query.filter(
            models.File.uploaded_by == current_user.id
        )

    file_record = query.first()

    if not file_record:
        raise HTTPException(
            status_code=404,
            detail="File not found or access denied"
        )

    try:
        # Delete from Filebase Cloud Storage
        if file_record.cloud_key:
            delete_response = s3_client.delete_object(
                Bucket=FILEBASE_BUCKET,
                Key=file_record.cloud_key
                )
            print("FILEBASE DELETE RESPONSE:", delete_response)
            print("DELETED CLOUD KEY:", file_record.cloud_key)
            print("Filebase object deleted successfully!")

        # Delete from Local Storage
        if (
            file_record.file_path
            and os.path.isfile(file_record.file_path)
        ):
            os.remove(file_record.file_path)

        deleted_filename = file_record.filename

        # Activity log
        activity = models.ActivityLog(
            user_id=current_user.id,
            action="DELETE",
            filename=deleted_filename,
            timestamp=datetime.now(timezone.utc)
        )

        db.add(activity)

        # Remove sharing records
        db.query(models.FileShare).filter(
            models.FileShare.file_id == file_record.id
        ).delete(synchronize_session=False)

        # Remove database record
        db.delete(file_record)
        db.commit()

        # MongoDB activity log
        try:
            activity_logs_collection.insert_one({
                "user_id": current_user.id,
                "action": "DELETE",
                "filename": deleted_filename,
                "timestamp": datetime.now(timezone.utc)
            })
        except Exception as mongo_error:
            print("MongoDB activity log error:", mongo_error)

        return {
            "message": "File deleted successfully",
            "filename": deleted_filename
        }

    except Exception as e:
        db.rollback()
        print("DELETE ERROR:", repr(e))

        raise HTTPException(
            status_code=500,
            detail="File deletion failed"
        )

# --------------------------------
# File Sharing API
# --------------------------------

@app.post("/files/share")
def share_file(
    share: FileShareCreate,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(
        require_roles("individual", "team")
    )
):
    # Validate permission
    if share.permission not in ["view", "download"]:
        raise HTTPException(
        status_code=400,
        detail="Permission must be view or download"
    )

    # Individual: One-to-One
    if current_user.role == "individual":
        if not share.shared_with_email or share.shared_with_emails:
            raise HTTPException(
                status_code=400,
                detail="Individual users must share with one email only"
            )
        recipient_emails = [share.shared_with_email]

    # Team: Group / Bulk
    elif current_user.role == "team":
        if not share.shared_with_emails:
            raise HTTPException(
                status_code=400,
                detail="Team users must provide recipient email list"
            )
        recipient_emails = share.shared_with_emails

    else:
        raise HTTPException(
            status_code=403,
            detail="Sharing not allowed"
        )

    # Find file
    file_record = db.query(models.File).filter(
        models.File.id == share.file_id,
        models.File.uploaded_by == current_user.id
    ).first()

    if not file_record:
        raise HTTPException(
            status_code=404,
            detail="File not found or access denied"
        )

    # Validate all recipients
    recipients = []

    for email in recipient_emails:
        recipient = db.query(models.User).filter(
            models.User.email == email
        ).first()

        if not recipient:
            raise HTTPException(
                status_code=404,
                detail=f"Recipient not found: {email}"
            )

        if recipient.id == current_user.id:
            raise HTTPException(
                status_code=400,
                detail="You cannot share a file with yourself"
            )

        existing_share = db.query(models.FileShare).filter(
            models.FileShare.file_id == share.file_id,
            models.FileShare.shared_with_user_id == recipient.id
        ).first()

        if existing_share:
            raise HTTPException(
                status_code=409,
                detail=f"File already shared with: {email}"
            )

        recipients.append(recipient)

    # Create shares and notifications
    for recipient in recipients:
        new_share = models.FileShare(
            file_id=share.file_id,
            shared_by_user_id=current_user.id,
            shared_with_user_id=recipient.id,
            permission=share.permission,
            expires_at=share.expires_at
        )

        db.add(new_share)

        notification = models.Notification(
            user_id=recipient.id,
            title="New File Shared",
            message=f"{current_user.email} shared '{file_record.filename}' with you.",
            notification_type="info"
        )

        db.add(notification)

    # Activity log
    activity = models.ActivityLog(
        user_id=current_user.id,
        action="SHARE",
        filename=file_record.filename,
        timestamp=datetime.now(timezone.utc)
    )

    db.add(activity)

    try:
        db.commit()

        activity_logs_collection.insert_one({
            "user_id": current_user.id,
            "action": "SHARE",
            "filename": file_record.filename,
            "shared_with": [r.email for r in recipients],
            "timestamp": datetime.now(timezone.utc)
        })

    except Exception as e:
        db.rollback()
        print("SHARE ERROR:", repr(e))
        raise HTTPException(
            status_code=500,
            detail="File sharing failed"
        )

    return {
        "message": "File shared successfully",
        "file_id": share.file_id,
        "shared_with": [r.email for r in recipients],
        "permission": share.permission,
        "expires_at": share.expires_at
    }


# --------------------------------
# Shared Files API
# --------------------------------
@app.get("/debug/shares")
def debug_shares(db: Session = Depends(get_db)):
    shares = db.query(models.FileShare).all()

    return [
        {
            "id": s.id,
            "file_id": s.file_id,
            "shared_by_user_id": s.shared_by_user_id,
            "shared_with_user_id": s.shared_with_user_id,
            "permission": s.permission,
            "expires_at": s.expires_at,
            "created_at": s.created_at
        }
        for s in shares
    ]

@app.get("/files/shared")
def get_shared_files(
    db: Session = Depends(get_db),
    current_user: models.User = Depends(
    require_roles("individual", "team", "guest")
)
):
    shared_files = db.query(models.FileShare).filter(
        models.FileShare.shared_with_user_id == current_user.id
    ).all()

    result = []

    for share in shared_files:

        # Check expiry
        if share.expires_at is not None:
            from datetime import datetime, timezone

            if share.expires_at <= datetime.now(timezone.utc):
                continue

        file_record = db.query(models.File).filter(
            models.File.id == share.file_id
        ).first()

        if file_record:
            result.append({
                "file_id": file_record.id,
                "filename": file_record.filename,
                "permission": share.permission,
                "shared_by_user_id": share.shared_by_user_id,
                "expires_at": share.expires_at
            })

    return {
        "message": "Shared files retrieved successfully",
        "total_shared_files": len(result),
        "shared_files": result
    }



@app.get("/activity-logs")
def get_activity_logs(
    db: Session = Depends(get_db),
    current_user: models.User = Depends(get_current_user)
):
    query = db.query(models.ActivityLog)

    if current_user.role != "admin":
        query = query.filter(
            models.ActivityLog.user_id == current_user.id
        )

    logs = query.order_by(
        models.ActivityLog.timestamp.desc()
    ).all()

    return {
        "total_logs": len(logs),
        "activity_logs": [
            {
                "id": log.id,
                "user_id": log.user_id,
                "action": log.action,
                "filename": log.filename,
                "timestamp": log.timestamp
            }
            for log in logs
        ]
    }

# Get Notifications
@app.get("/notifications")
def get_notifications(
    db: Session = Depends(get_db),
    current_user: models.User = Depends(get_current_user)
):
    notifications = db.query(models.Notification).filter(
        models.Notification.user_id == current_user.id
    ).order_by(
        models.Notification.created_at.desc()
    ).all()

    return {
        "total_notifications": len(notifications),
        "notifications": [
            {
                "id": notification.id,
                "title": notification.title,
                "message": notification.message,
                "notification_type": notification.notification_type,
                "is_read": notification.is_read,
                "created_at": notification.created_at
            }
            for notification in notifications
        ]
    }

# Mark Notification as Read
@app.put("/notifications/{notification_id}/read")
def mark_notification_as_read(
    notification_id: int,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(get_current_user)
):
    notification = db.query(models.Notification).filter(
        models.Notification.id == notification_id,
        models.Notification.user_id == current_user.id
    ).first()

    if not notification:
        raise HTTPException(
            status_code=404,
            detail="Notification not found"
        )

    notification.is_read = True
    db.commit()

    return {"message": "Notification marked as read"}

@app.get("/debug/file-paths")
def debug_file_paths(
    db: Session = Depends(get_db),
    current_user: models.User = Depends(get_current_user)
):
    files = db.query(models.File).all()

    return [
        {
            "id": f.id,
            "filename": f.filename,
            "file_path": f.file_path,
            "exists": os.path.isfile(f.file_path) if 
            f.file_path else False
        }
        for f in files
    ]