import redis

redis_client = redis.Redis(
    host="127.0.0.1",
    port=6379,
    decode_responses=True
)


def check_redis_connection():
    try:
        redis_client.ping()
        print("Redis connected successfully!")
    except redis.RedisError as e:
        print("Redis connection failed:", e)
