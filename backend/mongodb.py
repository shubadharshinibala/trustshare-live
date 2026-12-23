from pymongo import MongoClient

MONGO_URL = "mongodb://127.0.0.1:27017"

client = MongoClient(MONGO_URL)

mongo_db = client["TrustShareDB"]

activity_logs_collection = mongo_db["activity_logs"]


def check_mongodb_connection():
    try:
        client.admin.command("ping")
        print("MongoDB connected successfully!")
    except Exception as e:
        print("MongoDB connection failed:", e)

def insert_test_log():
    result = activity_logs_collection.insert_one({
        "action": "MONGODB_CONNECTION_TEST",
        "status": "SUCCESS"
    })
    print("Test document inserted:", result.inserted_id)