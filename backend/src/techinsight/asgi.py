"""サーバーが読み込む入り口。ログの形はここで決め、テストには影響させない。"""

from techinsight import logs
from techinsight.main import create_app

logs.configure()
app = create_app()
