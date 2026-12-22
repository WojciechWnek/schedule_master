"""time off: days a person can't work

Revision ID: 0013
Revises: 0012
"""
import sqlalchemy as sa

from alembic import op

revision = "0013"
down_revision = "0012"


def upgrade() -> None:
    op.create_table(
        "time_off",
        sa.Column("id", sa.Integer, primary_key=True),
        sa.Column("user_id", sa.Integer, sa.ForeignKey("users.id", ondelete="CASCADE"), nullable=False),
        sa.Column("start_date", sa.Date, nullable=False),
        sa.Column("end_date", sa.Date, nullable=False),
        sa.Column("note", sa.String(120), nullable=False),
        sa.CheckConstraint("end_date >= start_date", name="ck_time_off_end_not_before_start"),
    )
    op.create_index("ix_time_off_user_start", "time_off", ["user_id", "start_date"])


def downgrade() -> None:
    op.drop_index("ix_time_off_user_start", table_name="time_off")
    op.drop_table("time_off")
