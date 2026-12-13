import json
import redis

from app.config import settings

REVIEW_QUEUE_KEY = "patchpilot:review_queue"


def get_redis_client(socket_timeout: float | None = 10.0) -> redis.Redis:
    """
    Returns a synchronous Redis client decoded to UTF-8 strings.
    socket_timeout must exceed any blocking command (BLPOP) timeout.
    """
    return redis.Redis.from_url(
        settings.redis_url,
        decode_responses=True,
        socket_connect_timeout=5.0,
        socket_timeout=socket_timeout,
    )


def enqueue_review_job(job_id: str) -> None:
    """
    Pushes a job ID onto the tail of the Redis work queue.
    """
    client = get_redis_client()
    client.rpush(REVIEW_QUEUE_KEY, job_id)


def publish_job_event(job_id: str, status: str, message: str) -> None:
    """
    Publishes a real-time progress event to Redis Pub/Sub for SSE consumers.
    """
    client = get_redis_client()
    channel = f"patchpilot:events:{job_id}"
    payload = json.dumps({
        "job_id": job_id,
        "status": status,
        "message": message,
    })
    client.publish(channel, payload)