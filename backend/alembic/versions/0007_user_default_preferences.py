"""users.default_*: manager-set default preferences

Revision ID: 0007
Revises: 0006
"""
import sqlalchemy as sa

from alembic import op

revision = "0007"
down_revision = "0006"


def upgrade() -> None:
    with op.batch_alter_table("users") as batch:
        batch.add_column(sa.Column("default_shift", sa.Integer, nullable=True))
        batch.add_column(sa.Column("default_days", sa.JSON, nullable=True))
        batch.add_column(sa.Column("default_location_id", sa.Integer, nullable=True))
        batch.create_foreign_key(
            "fk_users_default_location", "locations", ["default_location_id"], ["id"], ondelete="SET NULL")


def downgrade() -> None:
    with op.batch_alter_table("users") as batch:
        batch.drop_constraint("fk_users_default_location", type_="foreignkey")
        batch.drop_column("default_location_id")
        batch.drop_column("default_days")
        batch.drop_column("default_shift")
