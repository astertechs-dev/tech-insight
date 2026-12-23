"""記事、カテゴリ、取り込みの記録の表を作る"""

import sqlalchemy as sa
from alembic import op

revision = "0002"
down_revision = "0001"


def upgrade() -> None:
    op.create_table(
        "categories",
        sa.Column("id", sa.Integer, sa.Identity(always=True), nullable=False),
        sa.Column("name", sa.String(50), nullable=False),
        sa.PrimaryKeyConstraint("id", name="pk_categories"),
        sa.UniqueConstraint("name", name="uq_categories_name"),
    )
    op.create_table(
        "articles",
        sa.Column("id", sa.BigInteger, sa.Identity(always=True), nullable=False),
        sa.Column("title", sa.String(200), nullable=False),
        sa.Column("content", sa.Text, nullable=False, comment="Markdown で書いた本文"),
        sa.Column(
            "body_text",
            sa.Text,
            nullable=False,
            comment="content から記号を除いた文章。検索と抜粋に使う",
        ),
        sa.Column("author", sa.String(100), nullable=False),
        sa.Column("category_id", sa.Integer, nullable=False),
        sa.Column("published_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column(
            "created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False
        ),
        sa.Column(
            "updated_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False
        ),
        sa.PrimaryKeyConstraint("id", name="pk_articles"),
        sa.ForeignKeyConstraint(["category_id"], ["categories.id"], name="fk_articles_category_id"),
    )
    op.create_index("ix_articles_published_at_id", "articles", ["published_at", "id"])
    op.create_index(
        "ix_articles_category_id_published_at_id",
        "articles",
        ["category_id", "published_at", "id"],
    )
    op.create_index(
        "ix_articles_author_published_at_id", "articles", ["author", "published_at", "id"]
    )
    op.create_table(
        "imported_rows",
        sa.Column("csv_id", sa.BigInteger, autoincrement=False, nullable=False),
        sa.Column(
            "imported_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False
        ),
        sa.PrimaryKeyConstraint("csv_id", name="pk_imported_rows"),
    )


def downgrade() -> None:
    op.drop_table("imported_rows")
    op.drop_table("articles")
    op.drop_table("categories")
