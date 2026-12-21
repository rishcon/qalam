"""sync: per-user sequence counter, composite entity ids

Revision ID: 0002
Revises: 0001
"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

revision: str = "0002"
down_revision: str | None = "0001"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None

# (table, column) pairs that hold an entity id.
ENTITY_ID_COLUMNS = [("entities", "id"), ("documents", "entity_id"), ("document_versions", "entity_id")]


def upgrade() -> None:
    with op.batch_alter_table("users") as batch_op:
        batch_op.add_column(sa.Column("sync_seq", sa.BigInteger(), nullable=False, server_default="0"))
    for table, column in ENTITY_ID_COLUMNS:
        with op.batch_alter_table(table) as batch_op:
            batch_op.alter_column(column, type_=sa.String(255), existing_type=sa.String(80))


def downgrade() -> None:
    for table, column in reversed(ENTITY_ID_COLUMNS):
        with op.batch_alter_table(table) as batch_op:
            batch_op.alter_column(column, type_=sa.String(80), existing_type=sa.String(255))
    with op.batch_alter_table("users") as batch_op:
        batch_op.drop_column("sync_seq")
