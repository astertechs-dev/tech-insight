"""環境変数から読む設定。"""

from pathlib import Path

from pydantic import PostgresDsn
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    """API とマイグレーションが共有する設定。足りない値があれば、起動した時点で止まる。"""

    model_config = SettingsConfigDict(frozen=True)

    database_url: PostgresDsn
    model_path: Path = Path("model")  # 意味検索に使うモデルを置いたフォルダー
