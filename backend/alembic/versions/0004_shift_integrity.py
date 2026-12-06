"""shift integrity: end > start, no per-employee overlap (Postgres), query indexes

Revision ID: 0004
Revises: 0003
"""
import sqlalchemy as sa

from alembic import op

revision = "0004"
down_revision = "0003"


def upgrade() -> None:
    bind = op.get_bind()
    bad = bind.execute(sa.text('SELECT count(*) FROM shifts WHERE "end" <= start')).scalar()
    if bad:
        raise RuntimeError(f"{bad} shift(s) have end <= start; fix or delete them before migrating")

    # batch mode: SQLite can't ALTER TABLE ... ADD CONSTRAINT; on Postgres this is a plain ALTER.
    with op.batch_alter_table("shifts") as batch:
        batch.create_check_constraint("ck_shifts_end_after_start", '"end" > start')
    op.create_index("ix_shifts_start_end", "shifts", ["start", "end"])
    op.create_index("ix_shifts_created_by", "shifts", ["created_by"])

    if bind.dialect.name == "postgresql":
        overlaps = bind.execute(sa.text(
            "SELECT count(*) FROM shifts a JOIN shifts b ON a.employee_id = b.employee_id AND a.id < b.id "
            'AND a.start < b."end" AND a."end" > b.start')).scalar()
        if overlaps:
            raise RuntimeError(f"{overlaps} overlapping shift pair(s) exist; resolve them before migrating")
        # btree_gist lets a GiST index/constraint combine "employee_id =" with the range overlap operator.
        op.execute("CREATE EXTENSION IF NOT EXISTS btree_gist")
        op.execute(
            "ALTER TABLE shifts ADD CONSTRAINT ex_shifts_no_overlap "
            "EXCLUDE USING gist (employee_id WITH =, tstzrange(start, \"end\", '[)') WITH &&)")


def downgrade() -> None:
    bind = op.get_bind()
    if bind.dialect.name == "postgresql":
        op.execute("ALTER TABLE shifts DROP CONSTRAINT IF EXISTS ex_shifts_no_overlap")
    op.drop_index("ix_shifts_created_by", table_name="shifts")
    op.drop_index("ix_shifts_start_end", table_name="shifts")
    with op.batch_alter_table("shifts") as batch:
        batch.drop_constraint("ck_shifts_end_after_start", type_="check")
