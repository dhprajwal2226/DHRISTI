"""Tests for the persistent local filesystem evidence storage.

Synthetic data only. Every test uses pytest's temporary folder, never a real evidence folder.
"""
import os
from io import BytesIO

import pytest

from app.config import settings
from app.services import storage as storage_module
from app.services.storage import (
    InvalidObjectName,
    LocalFileStorage,
    StorageObjectNotFound,
    StorageUnavailable,
)

CONTENT = b"synthetic evidence bytes \x00\x01\x02 for storage tests"


def put(store, data=CONTENT, ext=".pdf"):
    return store.upload_stream(BytesIO(data), len(data), "application/octet-stream", ext)


def get(store, name):
    resp = store.download_stream(name)
    try:
        return resp.read()
    finally:
        resp.close()
        resp.release_conn()


def test_upload_then_download_roundtrip(tmp_path):
    store = LocalFileStorage(tmp_path / "evidence")
    name = put(store)
    assert name.endswith(".pdf")
    assert get(store, name) == CONTENT


def test_upload_without_extension(tmp_path):
    store = LocalFileStorage(tmp_path / "evidence")
    name = put(store, ext="")
    assert "." not in name
    assert get(store, name) == CONTENT


def test_files_persist_across_new_storage_instance(tmp_path):
    root = tmp_path / "evidence"
    name = put(LocalFileStorage(root))
    # simulates a backend restart: brand new object, same folder
    assert get(LocalFileStorage(root), name) == CONTENT


def test_missing_object_raises_not_found(tmp_path):
    store = LocalFileStorage(tmp_path / "evidence")
    put(store)  # make sure the folder exists
    with pytest.raises(StorageObjectNotFound):
        store.download_stream("0" * 32 + ".pdf")


def test_missing_folder_is_unavailable_not_missing(tmp_path):
    store = LocalFileStorage(tmp_path / "never-created")
    with pytest.raises(StorageUnavailable):
        store.download_stream("a" * 32 + ".pdf")


def test_upload_fails_as_unavailable_when_root_is_a_file(tmp_path):
    blocker = tmp_path / "not-a-folder"
    blocker.write_bytes(b"x")
    store = LocalFileStorage(blocker)
    with pytest.raises(StorageUnavailable):
        put(store)


@pytest.mark.parametrize("bad", [
    "../secret.txt", "..", ".", "", "/etc/passwd", "a/b.pdf", "a\\b.pdf",
    ".hidden", ".tmp-abc", "name with space.pdf", "x" * 200, "evil\x00.pdf", None, 123,
])
def test_unsafe_object_names_rejected(tmp_path, bad):
    store = LocalFileStorage(tmp_path / "evidence")
    put(store)
    with pytest.raises(InvalidObjectName):
        store.download_stream(bad)


def test_unsafe_extension_is_dropped_and_stays_inside_folder(tmp_path):
    root = tmp_path / "evidence"
    store = LocalFileStorage(root)
    name = put(store, ext="/../../escape")
    assert "/" not in name and ".." not in name
    assert get(store, name) == CONTENT
    assert sorted(p.name for p in tmp_path.iterdir()) == ["evidence"]
    assert [p.name for p in root.iterdir()] == [name]


def test_size_mismatch_fails_and_leaves_no_files(tmp_path):
    root = tmp_path / "evidence"
    store = LocalFileStorage(root)
    with pytest.raises(StorageUnavailable):
        store.upload_stream(BytesIO(CONTENT), len(CONTENT) + 5, "x/y", ".bin")
    assert list(root.iterdir()) == []  # no partial file, no temp file


def test_successful_upload_leaves_no_temp_files(tmp_path):
    root = tmp_path / "evidence"
    store = LocalFileStorage(root)
    name = put(store)
    assert [p.name for p in root.iterdir()] == [name]


def test_symlink_inside_folder_is_not_followed(tmp_path):
    root = tmp_path / "evidence"
    store = LocalFileStorage(root)
    put(store)
    outside = tmp_path / "outside.txt"
    outside.write_bytes(b"do not read me")
    os.symlink(outside, root / "linkname.txt")
    with pytest.raises(StorageUnavailable):
        store.download_stream("linkname.txt")


def test_response_has_minio_style_methods(tmp_path):
    store = LocalFileStorage(tmp_path / "evidence")
    name = put(store)
    resp = store.download_stream(name)
    assert resp.read() == CONTENT
    resp.close()
    resp.release_conn()  # must exist and do nothing


def test_factory_local_backend(tmp_path, monkeypatch):
    monkeypatch.setattr(settings, "STORAGE_BACKEND", "local")
    monkeypatch.setattr(settings, "EVIDENCE_STORAGE_DIR", str(tmp_path / "ev"))
    store = storage_module.create_storage()
    assert isinstance(store, LocalFileStorage)
    assert store.root == (tmp_path / "ev").resolve()


def test_factory_rejects_unknown_backend(monkeypatch):
    monkeypatch.setattr(settings, "STORAGE_BACKEND", "floppy-disk")
    with pytest.raises(RuntimeError):
        storage_module.create_storage()
