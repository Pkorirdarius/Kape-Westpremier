"""The double-booking exclusion constraint is PostgreSQL-only.

SQLite rebuilds a table to add a column and Django renders every model
constraint into that ``CREATE TABLE``, so an unguarded ``EXCLUDE`` clause
breaks migrations that come after it. These tests pin the guard in place.
"""

from __future__ import annotations

from types import SimpleNamespace

import pytest
from django.db import connections

from apps.bookings.models import Booking
from apps.common.constraints import PostgresExclusionConstraint

USING_POSTGRES = connections["default"].vendor == "postgresql"


def _constraint() -> PostgresExclusionConstraint:
    return next(
        constraint
        for constraint in Booking._meta.constraints
        if isinstance(constraint, PostgresExclusionConstraint)
    )


def test_booking_declares_the_guarded_constraint():
    assert _constraint().name == "no_double_assigned_paid_room"


@pytest.mark.skipif(
    USING_POSTGRES, reason="PostgreSQL renders the real EXCLUDE constraint"
)
def test_guard_skips_all_constraint_sql_off_postgres():
    editor = SimpleNamespace(connection=connections["default"])
    constraint = _constraint()

    assert constraint.constraint_sql(Booking, editor) is None
    assert constraint.create_sql(Booking, editor) is None
    assert constraint.remove_sql(Booking, editor) is None
