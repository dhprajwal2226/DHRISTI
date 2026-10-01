from minio import Minio
from app.config import settings
import io
import uuid
import os

class StorageService:
    def __init__(self):
        self.client = Minio(
            settings.MINIO_ENDPOINT,
            access_key=settings.MINIO_ACCESS_KEY,
            secret_key=settings.MINIO_SECRET_KEY,
            secure=settings.MINIO_SECURE
        )
        self.bucket = settings.MINIO_BUCKET
        self._ensure_bucket()
        
    def _ensure_bucket(self):
        found = self.client.bucket_exists(self.bucket)
        if not found:
            self.client.make_bucket(self.bucket)
            
    def upload_stream(self, stream, file_size: int, content_type: str, extension: str) -> str:
        """Uploads a stream and returns the storage object name/key."""
        object_name = f"{uuid.uuid4().hex}{extension}"
        self.client.put_object(
            self.bucket, 
            object_name, 
            data=stream, 
            length=file_size, 
            content_type=content_type
        )
        return object_name
        
    def download_stream(self, object_name: str):
        """Returns the response stream for an object. Caller must close it."""
        return self.client.get_object(self.bucket, object_name)

# Singleton instance
storage = StorageService()
