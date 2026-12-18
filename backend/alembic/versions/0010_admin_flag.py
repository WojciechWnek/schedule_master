"""users.is_admin: access to the admin panel; the first active manager gets it

Revision ID: 0010
Revises: 0009
"""
import sqlalchemy as sa

from alembic import op

revision = "0010"
down_revision = "0009"


def upgrade() -> None:
    op.add_column("users", sa.Column("is_admin", sa.Boolean(), nullable=False, server_default=sa.false()))
    # Someone has to be able to open the panel on an existing database. Others: python -m app.make_admin <email>
    op.execute("UPDATE users SET is_admin = TRUE WHERE id = "
               "(SELECT min(id) FROM users WHERE role = 'manager' AND is_active)")


def downgrade() -> None:
    with op.batch_alter_table("users") as batch:
        batch.drop_column("is_admin")
