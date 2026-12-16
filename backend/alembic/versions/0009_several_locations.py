"""several locations per person: *_location_id becomes a JSON list, *_location_ids

Revision ID: 0009
Revises: 0008
"""
import sqlalchemy as sa

from alembic import op

revision = "0009"
down_revision = "0008"

PAIRS = (("preferred_location_id", "preferred_location_ids"), ("default_location_id", "default_location_ids"))


def _users(*columns: tuple[str, sa.types.TypeEngine]) -> sa.TableClause:
    return sa.table("users", sa.column("id", sa.Integer), *(sa.column(name, type_) for name, type_ in columns))


def upgrade() -> None:
    bind = op.get_bind()
    for old, new in PAIRS:
        op.add_column("users", sa.Column(new, sa.JSON, nullable=True))
        users = _users((old, sa.Integer()), (new, sa.JSON()))
        for user_id, location_id in bind.execute(sa.select(users.c.id, users.c[old]).where(users.c[old].is_not(None))).all():
            bind.execute(users.update().where(users.c.id == user_id).values({new: [location_id]}))
    with op.batch_alter_table("users") as batch:
        for old, _ in PAIRS:
            batch.drop_column(old)


def downgrade() -> None:
    """Keeps only each list's first location."""
    bind = op.get_bind()
    with op.batch_alter_table("users") as batch:
        for old, _ in PAIRS:
            batch.add_column(sa.Column(old, sa.Integer, nullable=True))
            # the names migrations 0003 and 0007 gave them, which their downgrades drop by name
            name = f"fk_users_{old.removesuffix('_id')}"
            batch.create_foreign_key(name, "locations", [old], ["id"], ondelete="SET NULL")
    for old, new in PAIRS:
        users = _users((old, sa.Integer()), (new, sa.JSON()))
        for user_id, location_ids in bind.execute(sa.select(users.c.id, users.c[new])).all():
            if location_ids:
                bind.execute(users.update().where(users.c.id == user_id).values({old: location_ids[0]}))
    with op.batch_alter_table("users") as batch:
        for _, new in PAIRS:
            batch.drop_column(new)
