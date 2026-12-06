"""locations and preferred location

Revision ID: 0003
Revises: 0002
"""
import sqlalchemy as sa

from alembic import op

revision = "0003"
down_revision = "0002"


def upgrade() -> None:
    op.create_table(
        "locations",
        sa.Column("id", sa.Integer, primary_key=True),
        sa.Column("name", sa.String(120), nullable=False, unique=True),
    )
    # batch mode: SQLite can't ALTER TABLE ... ADD CONSTRAINT; on Postgres this is a plain ALTER.
    with op.batch_alter_table("users") as batch:
        batch.add_column(sa.Column("preferred_location_id", sa.Integer, nullable=True))
        batch.create_foreign_key(
            "fk_users_preferred_location", "locations", ["preferred_location_id"], ["id"], ondelete="SET NULL")


def downgrade() -> None:
    with op.batch_alter_table("users") as batch:
        batch.drop_constraint("fk_users_preferred_location", type_="foreignkey")
        batch.drop_column("preferred_location_id")
    op.drop_table("locations")
