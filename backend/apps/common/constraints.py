"""Constraint helpers for models that support several database backends."""

from __future__ import annotations

from django.contrib.postgres.constraints import ExclusionConstraint


class PostgresExclusionConstraint(ExclusionConstraint):
    """An exclusion constraint that is a no-op outside PostgreSQL.

    ``EXCLUDE`` constraints only exist on PostgreSQL, but Django renders every
    constraint from the model state into ``CREATE TABLE``. SQLite adds a column
    by rebuilding the table, so an unguarded constraint makes any later field
    migration fail with ``near "EXCLUDE": syntax error``. Returning ``None``
    lets the schema editor omit it on other backends while the constraint stays
    in migration state, so ``makemigrations`` detects no drift on any backend.
    """

    def constraint_sql(self, model, schema_editor):
        if schema_editor.connection.vendor != "postgresql":
            return None
        return super().constraint_sql(model, schema_editor)

    def create_sql(self, model, schema_editor):
        if schema_editor.connection.vendor != "postgresql":
            return None
        return super().create_sql(model, schema_editor)

    def remove_sql(self, model, schema_editor):
        if schema_editor.connection.vendor != "postgresql":
            return None
        return super().remove_sql(model, schema_editor)
