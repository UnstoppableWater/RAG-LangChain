import json
from typing import Optional
import hashlib
from app.core.config import settings


class NoopRedisClient:
    """Fallback client when Redis is not available."""

    async def get(self, key: str) -> Optional[str]:
        return None

    async def set(self, key: str, value: str, ttl: int = 3600) -> None:
        pass

    async def delete(self, key: str) -> None:
        pass

    async def exists(self, key: str) -> bool:
        return False

    async def cache_answer(self, question: str, answer: dict, ttl: int = 1800) -> None:
        pass

    async def get_cached_answer(self, question: str) -> Optional[dict]:
        return None

    async def check_rate_limit(self, user_id: int, max_requests: int = 30, window: int = 60) -> bool:
        return True  # Always allow when Redis unavailable

    async def close(self) -> None:
        pass


class RedisClient(NoopRedisClient):
    """Async Redis client. Falls back to noop behavior on any connection error."""

    def __init__(self):
        import redis.asyncio as aioredis
        self._connected = False
        try:
            self.redis = aioredis.from_url(
                settings.REDIS_URL,
                encoding="utf-8",
                decode_responses=True,
            )
        except Exception:
            self.redis = None

    async def _safe_call(self, method_name: str, *args, **kwargs):
        if not self.redis:
            return None
        try:
            method = getattr(self.redis, method_name)
            return await method(*args, **kwargs)
        except Exception:
            return None

    async def get(self, key: str) -> Optional[str]:
        return await self._safe_call("get", key)

    async def set(self, key: str, value: str, ttl: int = 3600) -> None:
        await self._safe_call("set", key, value, ex=ttl)

    async def delete(self, key: str) -> None:
        await self._safe_call("delete", key)

    async def exists(self, key: str) -> bool:
        result = await self._safe_call("exists", key)
        return bool(result)

    async def cache_answer(self, question: str, answer: dict, ttl: int = 1800) -> None:
        key = f"qa:{self._hash_question(question)}"
        await self.set(key, json.dumps(answer, ensure_ascii=False), ttl)

    async def get_cached_answer(self, question: str) -> Optional[dict]:
        key = f"qa:{self._hash_question(question)}"
        cached = await self.get(key)
        if cached:
            try:
                return json.loads(cached)
            except Exception:
                return None
        return None

    async def check_rate_limit(self, user_id: int, max_requests: int = 30, window: int = 60) -> bool:
        try:
            key = f"rate_limit:{user_id}"
            current = await self.get(key)
            if current is None:
                await self.set(key, 1, ttl=window)
                return True
            count = int(current)
            if count >= max_requests:
                return False
            await self._safe_call("incr", key)
            return True
        except Exception:
            return True  # Allow request if Redis fails

    async def close(self) -> None:
        if self.redis:
            try:
                await self.redis.close()
            except Exception:
                pass

    @staticmethod
    def _hash_question(question: str) -> str:
        return hashlib.md5(question.strip().lower().encode()).hexdigest()


# Singleton
_redis_client: Optional[RedisClient] = None


async def get_redis():
    global _redis_client
    if _redis_client is None:
        if settings.REDIS_URL and settings.REDIS_URL.strip():
            _redis_client = RedisClient()
        else:
            _redis_client = NoopRedisClient()
    return _redis_client
