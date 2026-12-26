# HTTP Compression Benchmark: Gzip vs Brotli vs Zstandard

Node.js 22 標準の `node:zlib`（Gzip / Brotli / Zstandard）と `node:http` を使い、企業サイトの HTML/JS 配信や業務システムの JSON API 応答を想定した圧縮サイズ・圧縮時間・16並列HTTPスループットを隔離コンテナ内で実測するための検証リポジトリです。外部 npm パッケージは一切使用しません。

## 計測対象

- **ペイロード別の圧縮率・CPU時間**
  - `corporate-page.html`（約 31.5 KB）
  - `app-bundle.js`（約 155.4 KB）
  - `orders-api-500.json`（約 208.3 KB、受注明細500件）
  - `orders-api-5000.json`（約 2.08 MB、受注明細5,000件）
  - `small-ack.json`（97 B、極小レスポンスでのオーバーヘッド確認）
  - `already-compressed.bin`（100 KB、圧縮済みバイナリへの再圧縮確認）
- **16並列 HTTP API ベンチマーク（`orders-api-500.json`）**
  - `none` / `gzip-6` / `brotli-4` / `brotli-11 (Node.js default)` / `zstd-3`

## 隔離コンテナでの再現手順

外部ネットワークを遮断した状態で実行できます。

```bash
docker run --rm --network=none --cap-drop=ALL --security-opt=no-new-privileges \
  -v "$(pwd):/work" -w /work node:22-slim node bench.mjs
```

Docker Compose（`internal: true` ネットワーク）で実行し、終了後にコンテナとボリュームを破棄する場合：

```bash
docker compose up --abort-on-container-exit && docker compose down -v
```
