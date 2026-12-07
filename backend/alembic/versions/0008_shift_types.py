"""shift_types: the shifts people can prefer become manager-editable rows instead of fixed 1st/2nd

Revision ID: 0008
Revises: 0007
"""
import sqlalchemy as sa

from alembic import op
from app.config import settings

revision = "0008"
down_revision = "0007"


def upgrade() -> None:
    table = op.create_table(
        "shift_types",
        sa.Column("id", sa.Integer, primary_key=True),
        sa.Column("name", sa.String(60), nullable=False, unique=True),
        sa.Column("start_time", sa.String(5), nullable=False),
        sa.Column("end_time", sa.String(5), nullable=False),
    )
    # Ids 1 and 2 are what users.preferred_shift/default_shift already hold, so existing choices keep their meaning.
    # Hours come from the old SHIFT*_HOUR settings, so a customised install keeps its times.
    hm = lambda hour: f"{hour % 24:02d}:00"  # noqa: E731
    op.bulk_insert(table, [
        {"id": 1, "name": "1st shift", "start_time": hm(settings.shift1_start_hour), "end_time": hm(settings.shift1_end_hour)},
        {"id": 2, "name": "2nd shift", "start_time": hm(settings.shift2_start_hour), "end_time": hm(settings.shift2_end_hour)},
    ])
    if op.get_bind().dialect.name == "postgresql":  # the explicit ids above didn't advance the sequence
        op.execute("SELECT setval(pg_get_serial_sequence('shift_types', 'id'), 2)")
    with op.batch_alter_table("users") as batch:
        batch.create_foreign_key("fk_users_preferred_shift", "shift_types", ["preferred_shift"], ["id"], ondelete="SET NULL")
        batch.create_foreign_key("fk_users_default_shift", "shift_types", ["default_shift"], ["id"], ondelete="SET NULL")


def downgrade() -> None:
    # The old code only understands 1 and 2.
    op.execute("UPDATE users SET preferred_shift = NULL WHERE preferred_shift NOT IN (1, 2)")
    op.execute("UPDATE users SET default_shift = NULL WHERE default_shift NOT IN (1, 2)")
    with op.batch_alter_table("users") as batch:
        batch.drop_constraint("fk_users_default_shift", type_="foreignkey")
        batch.drop_constraint("fk_users_preferred_shift", type_="foreignkey")
    op.drop_table("shift_types")
