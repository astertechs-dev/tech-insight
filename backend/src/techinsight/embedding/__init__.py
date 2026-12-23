"""文章を、意味の近さを比べられるベクトルにする。"""

import os

# ONNX Runtime は、読み込むと同時に、利用状況を Microsoft へ送る準備を始める。
# このアプリは外部と通信しないので、読み込む前に止めておく
os.environ["ORT_DISABLE_TELEMETRY"] = "1"
