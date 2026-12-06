"""user scheduling preferences

Revision ID: 0002
Revises: 0001
"""
import sqlalchemy as sa

from alembic import op

revision = "0002"
down_revision = "0001"


def upgrade() -> None:
    op.add_column("users", sa.Column("preferred_shift", sa.Integer, nullable=True))
    op.add_column("users", sa.Column("preferred_days", sa.JSON, nullable=True))


def downgrade() -> None:
    op.drop_column("users", "preferred_days")
    op.drop_column("users", "preferred_shift")
