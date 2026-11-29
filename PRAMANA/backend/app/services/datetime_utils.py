"""Small datetime helpers shared by routes that feed hash-covered fields."""
from datetime import datetime, timezone
from typing import Optional


def to_utc_naive(value: Optional[datetime]) -> Optional[datetime]:
    """Return a UTC-naive datetime suitable for SQLite and for integrity hashing.

    * None stays None.
    * Aware datetimes are converted to the equivalent UTC instant, offset removed.
    * Naive datetimes are returned unchanged (existing behaviour).
    SQLite's DateTime column drops tzinfo, so hashing the value in this form makes
    the hash identical before and after a database round-trip.
    """
    if value is None:
        return None
    if value.tzinfo is None or value.tzinfo.utcoffset(value) is None:
        return value
    return value.astimezone(timezone.utc).replace(tzinfo=None)
