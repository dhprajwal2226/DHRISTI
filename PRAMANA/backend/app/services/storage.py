"""Evidence file storage.

Two backends share one interface:
  - LocalFileStorage: persistent folder on disk (STORAGE_BACKEND=local)
  - MinioStorage:     S3-compatible server       (STORAGE_BACKEND=minio, default)

Interface used by app/api/evidence.py (unchanged):
  storage.upload_stream(stream, file_size, content_type, extension) -> object_name
  storage.download_stream(object_name) -> object with read(), close(), release_conn()

Local backend errors:
  StorageObjectNotFound - the object really is not there
  StorageUnavailable    - storage cannot be used right now (not evidence tampering)
  InvalidObjectName     - unsafe name (path traversal attempt etc.)
"""
import os
import re
import stat
import uuid
from pathlib import Path

from app.config import settings


class StorageError(Exception):
    """Base class for local storage errors."""


class StorageObjectNotFound(StorageError):
    """The requested object does not exist in storage."""


class StorageUnavailable(StorageError):
    """Storage cannot be read or written right now."""


class InvalidObjectName(StorageError):
    """Object name is not a safe single file name."""


_OBJECT_NAME_RE = re.compile(r"[A-Za-z0-9][A-Za-z0-9._-]{0,127}")
_EXTENSION_RE = re.compile(r"\.[a-z0-9]{1,15}")
_CHUNK = 1024 * 1024


class LocalObjectResponse:
    """Minimal stand-in for a MinIO response: read(), close(), release_conn()."""

    def __init__(self, fh):
        self._fh = fh

    def read(self, size=-1):
        return self._fh.read(size)

    def close(self):
        self._fh.close()

    def release_conn(self):
        # Nothing to release for a local file.
        pass


class LocalFileStorage:
    def __init__(self, root):
        self.root = Path(root).expanduser().resolve()

    def _path_for(self, object_name) -> Path:
        if not isinstance(object_name, str) or not _OBJECT_NAME_RE.fullmatch(object_name):
            raise InvalidObjectName("Unsafe object name")
        path = self.root / object_name
        if path.parent != self.root:
            raise InvalidObjectName("Unsafe object name")
        return path

    def _fsync_dir(self):
        try:
            fd = os.open(str(self.root), os.O_RDONLY)
            try:
                os.fsync(fd)
            finally:
                os.close(fd)
        except OSError:
            pass  # best effort only

    def upload_stream(self, stream, file_size: int, content_type: str, extension: str) -> str:
        """Atomically store a stream; returns the object name."""
        ext = extension if isinstance(extension, str) and _EXTENSION_RE.fullmatch(extension) else ""
        object_name = f"{uuid.uuid4().hex}{ext}"
        final_path = self._path_for(object_name)
        tmp_path = self.root / f".tmp-{uuid.uuid4().hex}"
        try:
            self.root.mkdir(parents=True, exist_ok=True)
            fd = os.open(str(tmp_path), os.O_WRONLY | os.O_CREAT | os.O_EXCL, 0o600)
            written = 0
            with os.fdopen(fd, "wb") as fh:
                while True:
                    chunk = stream.read(_CHUNK)
                    if not chunk:
                        break
                    fh.write(chunk)
                    written += len(chunk)
                fh.flush()
                os.fsync(fh.fileno())
            if written != file_size:
                raise StorageUnavailable("Written size does not match expected size")
            os.replace(str(tmp_path), str(final_path))
            self._fsync_dir()
        except StorageError:
            raise
        except OSError as e:
            raise StorageUnavailable(type(e).__name__) from e
        finally:
            try:
                os.unlink(str(tmp_path))
            except OSError:
                pass  # already renamed or never created
        return object_name

    def download_stream(self, object_name: str):
        """Returns an object with read()/close()/release_conn(). Caller must close it."""
        path = self._path_for(object_name)
        if not self.root.is_dir():
            raise StorageUnavailable("Evidence directory is not available")
        try:
            fd = os.open(str(path), os.O_RDONLY | getattr(os, "O_NOFOLLOW", 0))
        except FileNotFoundError:
            raise StorageObjectNotFound(object_name) from None
        except OSError as e:
            raise StorageUnavailable(type(e).__name__) from e
        try:
            if not stat.S_ISREG(os.fstat(fd).st_mode):
                raise StorageUnavailable("Stored object is not a regular file")
            return LocalObjectResponse(os.fdopen(fd, "rb"))
        except BaseException:
            try:
                os.close(fd)
            except OSError:
                pass
            raise


class MinioStorage:
    def __init__(self):
        from minio import Minio  # imported only when MinIO is really used
        # Creating the client does NOT open a network connection.
        self.client = Minio(
            settings.MINIO_ENDPOINT,
            access_key=settings.MINIO_ACCESS_KEY,
            secret_key=settings.MINIO_SECRET_KEY,
            secure=settings.MINIO_SECURE,
        )
        self.bucket = settings.MINIO_BUCKET
        self._bucket_ready = False

    def _ensure_bucket(self):
        """Check/create the bucket once, on first real upload (not at import)."""
        if self._bucket_ready:
            return
        if not self.client.bucket_exists(self.bucket):
            self.client.make_bucket(self.bucket)
        self._bucket_ready = True

    def upload_stream(self, stream, file_size: int, content_type: str, extension: str) -> str:
        """Uploads a stream and returns the storage object name/key."""
        self._ensure_bucket()
        object_name = f"{uuid.uuid4().hex}{extension}"
        self.client.put_object(
            self.bucket,
            object_name,
            data=stream,
            length=file_size,
            content_type=content_type,
        )
        return object_name

    def download_stream(self, object_name: str):
        """Returns the response stream for an object. Caller must close it."""
        return self.client.get_object(self.bucket, object_name)


StorageService = MinioStorage  # old name kept for compatibility


def create_storage():
    backend = str(getattr(settings, "STORAGE_BACKEND", "minio")).strip().lower()
    if backend == "local":
        root = getattr(settings, "EVIDENCE_STORAGE_DIR", "") or str(Path.home() / "pramana-evidence")
        return LocalFileStorage(root)
    if backend == "minio":
        return MinioStorage()
    raise RuntimeError("STORAGE_BACKEND must be 'local' or 'minio'")


# Singleton instance (same name as before, so evidence.py import is unchanged)
storage = create_storage()
