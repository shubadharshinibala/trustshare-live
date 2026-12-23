import os
from pathlib import Path

import boto3
from botocore.config import Config
from dotenv import load_dotenv

# Load environment variables
load_dotenv(Path(__file__).resolve().parent / ".env")

# Filebase configuration
FILEBASE_BUCKET = os.getenv("FILEBASE_BUCKET")

# Create S3 client
s3_client = boto3.client(
    "s3",
    endpoint_url=os.getenv("FILEBASE_ENDPOINT"),
    region_name=os.getenv("FILEBASE_REGION", "auto"),
    aws_access_key_id=os.getenv("FILEBASE_KEY"),
    aws_secret_access_key=os.getenv("FILEBASE_SECRET"),
    config=Config(signature_version="s3v4")
)

# Test connection

# Test connection
if __name__ == "__main__":
    try:
        s3_client.head_bucket(Bucket=FILEBASE_BUCKET)

        response = s3_client.list_objects_v2(
            Bucket=FILEBASE_BUCKET,
            MaxKeys=100
        )

        print("Filebase objects:")

        found = False

        for obj in response.get("Contents", []):
            print(obj["Key"])

            if "milestone" in obj["Key"].lower():
                found = True
                print("MATCHING OBJECT FOUND:", obj["Key"])

        if not found:
            print("Milestone 1.pptx NOT FOUND")

        print("Filebase connected successfully!")
        print("Bucket:", FILEBASE_BUCKET)

    except Exception as e:
        print("Connection failed:", repr(e))