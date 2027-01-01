# tools/refinement-video/integrity.py — Keep private jobs reproducible without renewing their evidence lifetime.
"""Shared job integrity, path containment, and nonrenewing reference lifetime."""
from __future__ import annotations

import hashlib
import json
import math
import os
import stat
import tempfile
from contextlib import contextmanager
from datetime import datetime, timedelta, timezone
from pathlib import Path
from time import monotonic_ns
from typing import Any


def _file_identity(info: os.stat_result) -> tuple[int, int, int, int, int]:
    return (info.st_dev, info.st_ino, info.st_size, info.st_mtime_ns, info.st_ctime_ns)


@contextmanager
def _regular_reader(path: Path, mode: str, *, expected: os.stat_result | None = None, **kwargs):
    # Bind the read to the inspected inode. Nonblocking/no-follow flags also
    # guard a FIFO or link substituted between inspection and open on POSIX.
    before = path.lstat()
    if expected is not None and _file_identity(before) != _file_identity(expected):
        raise ValueError("Evidence file changed after inventory inspection.")
    if not stat.S_ISREG(before.st_mode):
        raise ValueError("Evidence reader requires a regular file.")
    flags = os.O_RDONLY | getattr(os, "O_NOFOLLOW", 0) | getattr(os, "O_NONBLOCK", 0) | getattr(os, "O_BINARY", 0)
    try:
        fd = os.open(path, flags)
    except FileNotFoundError:
        raise
    except OSError as error:
        raise ValueError("Evidence file could not be safely opened.") from error
    try:
        opened = os.fstat(fd)
        if not stat.S_ISREG(opened.st_mode) or _file_identity(opened) != _file_identity(before):
            raise ValueError("Evidence file changed between inspection and open.")
        with os.fdopen(fd, mode, closefd=False, **kwargs) as reader:
            yield reader
        if _file_identity(os.fstat(fd)) != _file_identity(opened):
            raise ValueError("Evidence file changed during read.")
        # An unchanged descriptor can outlive a renamed or replaced parent.
        # Confirm that the named evidence still identifies the bytes just read.
        try:
            current = path.lstat()
        except OSError as error:
            raise ValueError("Evidence path changed during read.") from error
        if not stat.S_ISREG(current.st_mode) or _file_identity(current) != _file_identity(opened):
            raise ValueError("Evidence path changed during read.")
    finally:
        os.close(fd)


def digest(path: Path) -> str:
    return _digest(path)


def _digest(path: Path, *, expected: os.stat_result | None = None) -> str:
    h = hashlib.sha256()
    with _regular_reader(path, "rb", expected=expected) as f:
        for block in iter(lambda: f.read(1024 * 1024), b""):
            h.update(block)
    return h.hexdigest()


def write_json(path: Path, value: Any) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    # A unique mode-0600 sibling avoids following a stale partial symlink or
    # exposing source-derived receipt content through the caller's umask.
    temporary = None
    try:
        with tempfile.NamedTemporaryFile(mode="w", encoding="utf-8", dir=path.parent,
                                         prefix=f".{path.name}.", suffix=".partial", delete=False) as f:
            temporary = Path(f.name)
            json.dump(value, f, indent=2, allow_nan=False)
            f.write("\n")
        os.replace(temporary, path)
    finally:
        if temporary is not None:
            temporary.unlink(missing_ok=True)


def _reject_constant(value: str) -> Any:
    raise ValueError(f"Nonfinite JSON: {value}")


def _finite_float(value: str) -> float:
    result = float(value)
    if not math.isfinite(result):
        _reject_constant(value)
    return result


def _unique_object(pairs: list[tuple[str, Any]]) -> dict[str, Any]:
    result = {}
    for key, value in pairs:
        if key in result:
            raise ValueError("Duplicate JSON object key in private evidence.")
        result[key] = value
    return result


_STRICT_JSON_OPTIONS = dict(parse_constant=_reject_constant, parse_float=_finite_float,
                            object_pairs_hook=_unique_object)


def decode_json(raw: str | bytes) -> Any:
    """Decode one unambiguous JSON value, rejecting duplicate keys and nonfinite numbers."""
    return json.loads(raw, **_STRICT_JSON_OPTIONS)


def load_json(path: Path) -> Any:
    # Receipts must have one interpretation; parse_constant alone misses overflow.
    with _regular_reader(path, "r", encoding="utf-8") as f:
        return json.load(f, **_STRICT_JSON_OPTIONS)


def contained(root: Path, relative: str) -> Path:
    path = (root / relative).resolve()
    if Path(relative).is_absolute() or not path.is_relative_to(root.resolve()):
        raise ValueError("Artifact path escapes its declared root.")
    return path


def require_live(deadline: str, *, now: datetime | None = None) -> datetime:
    expiry = datetime.fromisoformat(deadline.replace("Z", "+00:00"))
    if expiry.tzinfo is None:
        raise ValueError("Expiry must include a timezone.")
    if (now or datetime.now(timezone.utc)) >= expiry:
        raise ValueError("Source-derived job expired; processing and export are held. Original deadline is not renewed.")
    return expiry


def _reference_artifact(root: Path, relative: str, *, optional: bool = False, observe_directory=None) -> Path | None:
    # Validate lexical components before opening any evidence. Resolving a path
    # first would hide links, and exists() would hide a dangling optional link.
    path = Path(relative)
    if path.is_absolute() or not path.parts or ".." in path.parts:
        raise ValueError("Reference artifact path must stay within its declared root.")
    try:
        root_info = root.lstat()
        if not stat.S_ISDIR(root_info.st_mode):
            raise ValueError("Reference root must be a real directory.")
        if observe_directory is not None:
            observe_directory(root, root_info)
        current = root
        for index, part in enumerate(path.parts):
            current = current / part
            final = index == len(path.parts) - 1
            try:
                info = current.lstat()
                mode = info.st_mode
            except FileNotFoundError:
                if optional and final:
                    return None
                raise
            if not (stat.S_ISREG(mode) if final else stat.S_ISDIR(mode)):
                raise ValueError("Reference artifacts must be regular files in real directories.")
            if not final and observe_directory is not None:
                observe_directory(current, info)
        return current
    except OSError as error:
        raise ValueError("Reference artifact could not be inspected.") from error


def deadline_guard(check=None):
    """Track the highest observed wall time plus elapsed monotonic time for one operation."""
    # A wall-clock correction must not restore time already consumed against
    # the original deadline. The guard is operation-local, not a persisted clock.
    anchor_tick = monotonic_ns()
    anchor_wall = datetime.now(timezone.utc)

    def check_deadline(deadline: str) -> None:
        nonlocal anchor_tick, anchor_wall
        tick = monotonic_ns()
        if tick < anchor_tick:
            raise ValueError("Evidence verification monotonic clock moved backwards.")
        projected = anchor_wall + timedelta(microseconds=(tick - anchor_tick) // 1000)
        wall = datetime.now(timezone.utc)
        if wall > projected:
            anchor_wall, anchor_tick = wall, tick
        (check or require_live)(deadline, now=max(wall, projected))

    return check_deadline


def verify_reference(reference: Path, source: Path, *, check_deadline=None,
                     _observed: dict[Path, os.stat_result] | None = None) -> dict:
    if check_deadline is None:
        check_deadline = deadline_guard()
    inspected: dict[Path, tuple[int, int, int, int, int]] = {}
    observations: dict[Path, os.stat_result] = {}

    def observe(path: Path) -> Path:
        try:
            info = path.lstat()
        except OSError as error:
            raise ValueError("Reference artifact changed during verification.") from error
        identity = _file_identity(info)
        if not stat.S_ISREG(info.st_mode) or inspected.setdefault(path, identity) != identity:
            raise ValueError("Reference artifact changed during verification.")
        observations.setdefault(path, info)
        return path

    directories: dict[Path, tuple[int, int, int, int, int]] = {}

    def observe_directory(path: Path, info: os.stat_result) -> None:
        identity = _file_identity(info)
        if not stat.S_ISDIR(info.st_mode) or directories.setdefault(path, identity) != identity:
            raise ValueError("Reference directory changed during verification.")
        observations.setdefault(path, info)

    def artifact(relative: str, *, optional: bool = False) -> Path | None:
        return _reference_artifact(reference, relative, optional=optional, observe_directory=observe_directory)

    manifest = load_json(observe(artifact("manifest.json")))
    if manifest.get("schema") != "frwf2.motion-reference.bundle.v1":
        raise ValueError("Unsupported reference bundle schema.")
    deadline = manifest["private_raw_reference_delete_no_later_than_utc"]
    check_deadline(deadline)
    if digest(observe(source)) != manifest["source"]["sha256"]:
        raise ValueError("The selected source does not match the reference landmarks.")
    # A long hash or parse may cross the original private-data deadline.
    # Recheck between reads and before returning; never renew that deadline.
    for item in manifest["clips"]:
        check_deadline(deadline)
        clip = load_json(observe(artifact(item["clip_path"])))
        if clip.get("training_eligible") is not False:
            raise ValueError("Reference-only processing requires explicit training_eligible=false.")
    check_deadline(deadline)
    checksum_file = artifact("SHA256SUMS", optional=True)
    if checksum_file is not None:
        check_deadline(deadline)
        with _regular_reader(observe(checksum_file), "r", encoding="utf-8") as reader:
            lines = reader.read().splitlines()
        for line in lines:
            if not line.strip():
                continue
            check_deadline(deadline)
            expected, name = line.split(maxsplit=1)
            if digest(observe(artifact(name.lstrip("*")))) != expected:
                raise ValueError(f"Reference checksum mismatch: {name}")
    # Bind success to every observed artifact, including optional checksums.
    # This detects observed changes, not an atomic multi-file snapshot.
    check_deadline(deadline)
    for path in inspected:
        observe(path)
    # Directory identity also binds observed absence of optional checksums.
    # A path can still resolve to the same inode through a substituted parent.
    try:
        for path in directories:
            observe_directory(path, path.lstat())
    except OSError as error:
        raise ValueError("Reference directory changed during verification.") from error
    check_deadline(deadline)
    if _observed is not None:
        _observed.update(observations)
    return manifest


def inventory(root: Path, *, exclude: set[str] | None = None,
              _observed: dict[Path, os.stat_result] | None = None) -> dict[str, dict]:
    entries = {}
    excluded = exclude or set()
    # rglob can silently omit unreadable subtrees. A receipt must cover every
    # accessible regular artifact, and unexpected filesystem types fail closed.
    try:
        root_info = root.lstat()
        if not stat.S_ISDIR(root_info.st_mode):
            raise ValueError("Artifact inventory requires a real directory.")

        def require_directory(path: Path, expected: os.stat_result) -> None:
            current = path.lstat()
            if not stat.S_ISDIR(current.st_mode) or _file_identity(current) != _file_identity(expected):
                raise ValueError("Artifact inventory directory changed during inspection.")

        pending = [(root, root_info)]
        inspected = []
        hashed_files = []
        while pending:
            directory, expected = pending.pop()
            require_directory(directory, expected)
            children = list(directory.iterdir())
            require_directory(directory, expected)
            inspected.append((directory, expected))
            for path in children:
                info = path.lstat()
                if stat.S_ISLNK(info.st_mode):
                    raise ValueError("Generated output must not contain symbolic links.")
                if stat.S_ISDIR(info.st_mode):
                    pending.append((path, info))
                elif not stat.S_ISREG(info.st_mode):
                    raise ValueError("Artifact inventory contains a non-regular filesystem entry.")
                elif path.name not in excluded:
                    entries[str(path.relative_to(root))] = {"bytes": info.st_size, "sha256": _digest(path, expected=info)}
                    hashed_files.append((path, info))
        # Detect observed membership changes even in directories already scanned.
        # This is a consistency check, not a filesystem snapshot or dirfd walk.
        for directory, expected in inspected:
            require_directory(directory, expected)
        # In-place file writes do not update directory membership metadata.
        for path, expected in hashed_files:
            current = path.lstat()
            if not stat.S_ISREG(current.st_mode) or _file_identity(current) != _file_identity(expected):
                raise ValueError("Artifact inventory file changed after hashing.")
        if _observed is not None:
            _observed.update(inspected)
            _observed.update(hashed_files)
    except OSError as error:
        raise ValueError("Artifact inventory could not inspect the complete directory.") from error
    return dict(sorted(entries.items(), key=lambda item: Path(item[0])))


def verify_inventory(root: Path, entries: dict[str, dict]) -> dict[Path, os.stat_result]:
    if root.is_symlink() or not root.is_dir() or not isinstance(entries, dict):
        raise ValueError("Artifact inventory requires a real directory and a recorded file map.")
    for relative, expected in entries.items():
        if not isinstance(relative, str) or not isinstance(expected, dict):
            raise ValueError("Artifact inventory has an invalid entry.")
        # Python equates booleans and integral floats with integers. An exact
        # receipt must use the recorded JSON types, not merely equal values.
        if (expected.keys() != {"bytes", "sha256"}
                or type(expected["bytes"]) is not int or expected["bytes"] < 0
                or not isinstance(expected["sha256"], str)
                or len(expected["sha256"]) != 64
                or any(c not in "0123456789abcdef" for c in expected["sha256"])):
            raise ValueError("Artifact inventory has invalid byte-count or digest metadata.")
        contained(root, relative)
    observed: dict[Path, os.stat_result] = {}
    actual = inventory(root, _observed=observed)
    if actual.keys() != entries.keys():
        raise ValueError("Cached stage file set changed: missing or unrecorded artifacts.")
    for relative, expected in entries.items():
        if actual[relative] != expected:
            raise ValueError(f"Cached stage artifact failed verification: {relative}")
    return observed


def verify_inventory_identity(observed: dict[Path, os.stat_result]) -> None:
    # Recheck already-hashed files and directories without rereading private bytes.
    try:
        for path, expected in observed.items():
            current = path.lstat()
            if (stat.S_IFMT(current.st_mode) != stat.S_IFMT(expected.st_mode)
                    or _file_identity(current) != _file_identity(expected)):
                raise ValueError("Previously verified stage evidence changed.")
    except OSError as error:
        raise ValueError("Previously verified stage evidence changed.") from error
