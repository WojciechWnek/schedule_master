"""draft/publish: shifts.published

Revision ID: 0005
Revises: 0004
"""
import sqlalchemy as sa

from alembic import op

revision = "0005"
down_revision = "0004"


def upgrade() -> None:
    # server_default true: everything scheduled before this migration stays visible to employees.
    with op.batch_alter_table("shifts") as batch:
        batch.add_column(sa.Column("published", sa.Boolean, nullable=False, server_default=sa.true()))


def downgrade() -> None:
    with op.batch_alter_table("shifts") as batch:
        batch.drop_column("published")
