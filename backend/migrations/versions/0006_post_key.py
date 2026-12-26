"""送り直された投稿に気づくための番号を、記事に加える"""

import sqlalchemy as sa
from alembic import op

revision = "0006"
down_revision = "0005"


def upgrade() -> None:
    op.add_column(
        "articles",
        sa.Column(
            "post_key",
            sa.Uuid,
            comment="投稿に付いていた番号と、内容から作る。送り直された投稿に気づくために使う",
        ),
    )
    op.create_unique_constraint("uq_articles_post_key", "articles", ["post_key"])


def downgrade() -> None:
    op.drop_column("articles", "post_key")
