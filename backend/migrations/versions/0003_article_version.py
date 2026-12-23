"""同時の更新に気づくための版を、記事に加える"""

import sqlalchemy as sa
from alembic import op

revision = "0003"
down_revision = "0002"


def upgrade() -> None:
    op.add_column(
        "articles",
        sa.Column(
            "version",
            sa.Integer,
            server_default="1",
            nullable=False,
            comment="書き換えるたびに 1 増える。同時の更新に気づくために使う",
        ),
    )


def downgrade() -> None:
    op.drop_column("articles", "version")
