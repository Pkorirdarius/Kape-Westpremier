from django.contrib.postgres.fields import DateRangeField, RangeOperators
from django.contrib.postgres.operations import BtreeGistExtension
from django.db import migrations
from django.db.models import F, Func, Q, Value

from apps.common.constraints import PostgresExclusionConstraint


def _add_constraint_on_postgres(apps, schema_editor):
    if schema_editor.connection.vendor != "postgresql":
        return
    schema_editor.execute(
        """
        ALTER TABLE bookings_booking
        ADD CONSTRAINT no_double_assigned_paid_room
        EXCLUDE USING gist (
            room_id WITH =,
            daterange(checkin, checkout, '[)') WITH &&
        )
        WHERE (room_id IS NOT NULL AND status IN ('pending_confirmation', 'confirmed'))
        """
    )


def _remove_constraint_on_postgres(apps, schema_editor):
    if schema_editor.connection.vendor != "postgresql":
        return
    schema_editor.execute(
        "ALTER TABLE bookings_booking "
        "DROP CONSTRAINT IF EXISTS no_double_assigned_paid_room"
    )


class Migration(migrations.Migration):
    dependencies = [
        ("bookings", "0004_booking_extra_guest_total"),
    ]

    operations = [
        BtreeGistExtension(),
        migrations.SeparateDatabaseAndState(
            database_operations=[
                migrations.RunPython(
                    code=_add_constraint_on_postgres,
                    reverse_code=_remove_constraint_on_postgres,
                ),
            ],
            state_operations=[
                migrations.AddConstraint(
                    model_name="booking",
                    constraint=PostgresExclusionConstraint(
                        name="no_double_assigned_paid_room",
                        expressions=[
                            ("room", RangeOperators.EQUAL),
                            (
                                Func(
                                    F("checkin"),
                                    F("checkout"),
                                    Value("[)"),
                                    function="daterange",
                                    output_field=DateRangeField(),
                                ),
                                RangeOperators.OVERLAPS,
                            ),
                        ],
                        condition=Q(
                            status__in=["pending_confirmation", "confirmed"],
                            room__isnull=False,
                        ),
                    ),
                ),
            ],
        ),
    ]
