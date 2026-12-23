import type { NextConfig } from "next";

const config: NextConfig = {
  // 動かすのに要るファイルだけを集め、イメージを小さくする
  output: "standalone",
  poweredByHeader: false,
};

export default config;
