import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import { performance } from 'node:perf_hooks';
import { promisify } from 'node:util';
import zlib from 'node:zlib';

const gzipAsync = promisify(zlib.gzip);
const brotliAsync = promisify(zlib.brotliCompress);
const zstdAsync = promisify(zlib.zstdCompress);

function buildPayloads() {
  // 1. Realistic Japanese corporate/article HTML (~45 KB with varied content)
  const topics = [
    ['受発注システムの応答改善', '一覧画面の検索条件とページ送りを整理し、通信量を抑えます。'],
    ['請求書PDF出力の安定化', '月末の一括出力でメモリ不足にならないよう、処理枠を制限します。'],
    ['外部API連携のタイムアウト設定', '相手先の遅延に引きずられて社内画面まで止まる連鎖を防ぎます。'],
    ['社内データへの生成AI接続', '部署ごとの閲覧権限をデータベース側で強制し、情報混入を防ぎます。'],
    ['CSV一括取り込みの排他制御', '10万件の登録中でも通常業務の参照画面が待たされない仕組みを作ります。'],
    ['レガシー基幹システムの段階改修', '一度に全面刷新せず、画面や帳票の単位で少しずつ置き換えます。'],
    ['画像フォーマットの最適化', 'WebPとAVIFを使い分け、スマホ回線での初期表示を軽くします。'],
    ['SSL証明書とCDN設定の見直し', 'キャッシュが効く範囲と効かない範囲を分け、配信の無駄を減らします。'],
  ];

  const htmlSections = Array.from({ length: 48 }, (_, i) => {
    const [title, desc] = topics[i % topics.length];
    const code = `PRJ-${202600 + i * 7}`;
    return `
    <article class="post-card" data-id="${code}">
      <h2><a href="/posts/case-${i + 1}">${i + 1}. ${title}（検証番号 ${code}）</a></h2>
      <p>${desc} 実際の業務環境では回線速度や端末性能にばらつきがあるため、転送サイズだけでなくサーバー側の圧縮負荷も含めて検証します。</p>
      <dl>
        <dt>対象業務</dt><dd>${i % 2 === 0 ? '受発注・請求管理' : '顧客サポート・社内ポータル'}</dd>
        <dt>計測条件</dt><dd>同時アクセス${8 + (i % 4) * 4}本 / 平均データ件数${100 + i * 25}件</dd>
      </dl>
    </article>`;
  }).join('\n');

  const html = `<!DOCTYPE html>
<html lang="ja">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>技術ブログ・システム開発事例一覧 | サンプル検証ページ</title>
  <link rel="stylesheet" href="/assets/app.css" />
</head>
<body>
  <header class="site-header">
    <nav aria-label="主要メニュー">
      <a href="/">ホーム</a>
      <a href="/service/web-system">Webシステム開発</a>
      <a href="/service/infrastructure">インフラ構築</a>
      <a href="/service/website">Webサイト制作</a>
      <a href="/blog">技術ブログ</a>
      <a href="/contact">お問い合わせ</a>
    </nav>
  </header>
  <main class="container">
    <h1>業務システム改善とWeb開発の技術検証一覧</h1>
    ${htmlSections}
  </main>
  <script src="/assets/bundle.js" defer></script>
</body>
</html>`;

  // 2. Realistic JavaScript bundle (~120 KB with varied identifiers & logic)
  const domains = ['Order', 'Invoice', 'Customer', 'Inventory', 'Shipment', 'Contract', 'Approval', 'AuditLog'];
  const actions = ['validate', 'normalize', 'paginate', 'aggregate', 'diff', 'exportCsv', 'filterByDept', 'summarize'];
  const jsChunks = [];
  for (let i = 0; i < 160; i++) {
    const d = domains[i % domains.length];
    const a = actions[Math.floor(i / domains.length) % actions.length];
    const fnName = `${a}${d}V${i}`;
    jsChunks.push(`
export function ${fnName}(records, filter = {}) {
  const limit = Math.min(Math.max(Number(filter.limit ?? 50), 1), 500);
  const keyword = typeof filter.keyword === 'string' ? filter.keyword.trim().toLowerCase() : '';
  const result = [];
  let sumAmount = 0;
  for (let idx = 0; idx < records.length; idx++) {
    const item = records[idx];
    if (!item || item.deletedAt) continue;
    if (filter.status && item.status !== filter.status) continue;
    if (keyword && !String(item.label || item.name || '').toLowerCase().includes(keyword)) continue;
    const taxRate = item.reducedTax ? 0.08 : 0.10;
    const net = Number(item.unitPrice || 0) * Number(item.quantity || 1);
    const gross = Math.round(net * (1 + taxRate));
    sumAmount += gross;
    if (result.length < limit) {
      result.push({ id: item.id, code: '${d.toUpperCase()}-' + idx, gross, tag: '${a}' });
    }
  }
  return { domain: '${d}', action: '${a}', count: result.length, sumAmount, rows: result };
}`);
  }

  // 3. Realistic Japanese business API JSON (500 rows ~210 KB, 5000 rows ~2.1 MB)
  const prefectures = ['東京都千代田区', '東京都渋谷区', '大阪府大阪市北区', '愛知県名古屋市中区', '福岡県福岡市博多区'];
  const companies = ['株式会社青葉商事', '株式会社東京ロジスティクス', '丸の内システムズ株式会社', '有限会社さくら製作所', '日本橋精密工業株式会社'];
  const statuses = ['CONFIRMED', 'PROCESSING', 'SHIPPED', 'COMPLETED', 'PENDING'];
  const items = ['クラウド請求管理ライセンス', '業務データ連携オプション', '端末監視サポート年額', '社内ポータル保守契約', '帳票自動生成モジュール'];

  function makeOrders(count) {
    const rows = [];
    for (let i = 0; i < count; i++) {
      const qty = (i % 12) + 1;
      const unitPrice = 12000 + (i % 17) * 3500;
      rows.push({
        orderId: `ORD-202612-${String(100000 + i)}`,
        customerCode: `CUST-${String(1000 + (i % 250))}`,
        customerName: `${companies[i % companies.length]} 第${(i % 4) + 1}営業部`,
        billingAddress: `${prefectures[i % prefectures.length]}丸の内${(i % 9) + 1}-${(i % 20) + 1}-${(i % 15) + 1}`,
        itemName: items[i % items.length],
        quantity: qty,
        unitPrice,
        subtotal: qty * unitPrice,
        tax: Math.floor(qty * unitPrice * 0.1),
        status: statuses[i % statuses.length],
        assignedTo: `担当者_${String((i % 30) + 1).padStart(2, '0')}`,
        memo: i % 3 === 0 ? '月末締め翌月末払い・請求書PDF送付希望' : '通常配送・納品書同梱',
        createdAt: `2026-12-${String((i % 25) + 1).padStart(2, '0')}T09:${String(i % 60).padStart(2, '0')}:00+09:00`,
      });
    }
    return JSON.stringify({ ok: true, count: rows.length, orders: rows });
  }

  // 4. Tiny API JSON (~97 bytes)
  const smallAck = JSON.stringify({
    ok: true,
    orderId: 'ORD-202612-100001',
    status: 'CONFIRMED',
    updatedAt: '2026-12-26T09:00:00Z',
  });

  // 5. High-entropy binary (~100 KB, simulating already-compressed image/PDF)
  const incompressible = Buffer.alloc(100 * 1024);
  let seed = 0x12345678;
  for (let i = 0; i < incompressible.length; i++) {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    incompressible[i] = (seed >>> 24) & 0xff;
  }

  return {
    'corporate-page.html': Buffer.from(html, 'utf8'),
    'app-bundle.js': Buffer.from(jsChunks.join('\n'), 'utf8'),
    'orders-api-500.json': Buffer.from(makeOrders(500), 'utf8'),
    'orders-api-5000.json': Buffer.from(makeOrders(5000), 'utf8'),
    'small-ack.json': Buffer.from(smallAck, 'utf8'),
    'already-compressed.bin': incompressible,
  };
}

const CODECS = [
  {
    name: 'gzip-1',
    compress: (buf) => zlib.gzipSync(buf, { level: 1 }),
    decompress: (buf) => zlib.gunzipSync(buf),
  },
  {
    name: 'gzip-6 (default)',
    compress: (buf) => zlib.gzipSync(buf, { level: 6 }),
    decompress: (buf) => zlib.gunzipSync(buf),
  },
  {
    name: 'gzip-9',
    compress: (buf) => zlib.gzipSync(buf, { level: 9 }),
    decompress: (buf) => zlib.gunzipSync(buf),
  },
  {
    name: 'brotli-1',
    compress: (buf) =>
      zlib.brotliCompressSync(buf, {
        params: { [zlib.constants.BROTLI_PARAM_QUALITY]: 1 },
      }),
    decompress: (buf) => zlib.brotliDecompressSync(buf),
  },
  {
    name: 'brotli-4',
    compress: (buf) =>
      zlib.brotliCompressSync(buf, {
        params: { [zlib.constants.BROTLI_PARAM_QUALITY]: 4 },
      }),
    decompress: (buf) => zlib.brotliDecompressSync(buf),
  },
  {
    name: 'brotli-6',
    compress: (buf) =>
      zlib.brotliCompressSync(buf, {
        params: { [zlib.constants.BROTLI_PARAM_QUALITY]: 6 },
      }),
    decompress: (buf) => zlib.brotliDecompressSync(buf),
  },
  {
    name: 'brotli-11 (Node default)',
    compress: (buf) => zlib.brotliCompressSync(buf),
    decompress: (buf) => zlib.brotliDecompressSync(buf),
  },
  {
    name: 'zstd-1',
    compress: (buf) =>
      zlib.zstdCompressSync(buf, {
        params: { [zlib.constants.ZSTD_c_compressionLevel]: 1 },
      }),
    decompress: (buf) => zlib.zstdDecompressSync(buf),
  },
  {
    name: 'zstd-3 (default)',
    compress: (buf) =>
      zlib.zstdCompressSync(buf, {
        params: { [zlib.constants.ZSTD_c_compressionLevel]: 3 },
      }),
    decompress: (buf) => zlib.zstdDecompressSync(buf),
  },
  {
    name: 'zstd-6',
    compress: (buf) =>
      zlib.zstdCompressSync(buf, {
        params: { [zlib.constants.ZSTD_c_compressionLevel]: 6 },
      }),
    decompress: (buf) => zlib.zstdDecompressSync(buf),
  },
  {
    name: 'zstd-9',
    compress: (buf) =>
      zlib.zstdCompressSync(buf, {
        params: { [zlib.constants.ZSTD_c_compressionLevel]: 9 },
      }),
    decompress: (buf) => zlib.zstdDecompressSync(buf),
  },
];

function median(arr) {
  const s = [...arr].sort((a, b) => a - b);
  const mid = Math.floor(s.length / 2);
  return s.length % 2 !== 0 ? s[mid] : (s[mid - 1] + s[mid]) / 2;
}

function p95(arr) {
  const s = [...arr].sort((a, b) => a - b);
  const idx = Math.min(s.length - 1, Math.floor(s.length * 0.95));
  return s[idx];
}

function benchmarkSync(payloads) {
  const results = {};
  for (const [payloadName, buf] of Object.entries(payloads)) {
    results[payloadName] = {
      rawBytes: buf.length,
      codecs: [],
    };
    for (const codec of CODECS) {
      const isSlow = codec.name.startsWith('brotli-11') && buf.length > 50_000;
      const warmups = isSlow ? 2 : 20;
      const iters = isSlow ? (buf.length > 1_000_000 ? 5 : 10) : (buf.length > 1_000_000 ? 15 : 80);

      for (let w = 0; w < warmups; w++) {
        const out = codec.compress(buf);
        const rt = codec.decompress(out);
        if (w === 0 && !rt.equals(buf)) {
          throw new Error(`Roundtrip mismatch for ${payloadName} / ${codec.name}`);
        }
      }

      const compTimes = [];
      const decompTimes = [];
      let compressedLen = 0;
      for (let i = 0; i < iters; i++) {
        const t0 = performance.now();
        const out = codec.compress(buf);
        const t1 = performance.now();
        const dec = codec.decompress(out);
        const t2 = performance.now();
        if (dec.length !== buf.length) throw new Error('Length mismatch');
        compressedLen = out.length;
        compTimes.push(t1 - t0);
        decompTimes.push(t2 - t1);
      }

      const medCompMs = median(compTimes);
      const medDecompMs = median(decompTimes);
      const transfer20MbpsMs = (compressedLen / (20_000_000 / 8)) * 1000;
      const transfer100MbpsMs = (compressedLen / (100_000_000 / 8)) * 1000;

      results[payloadName].codecs.push({
        codec: codec.name,
        compressedBytes: compressedLen,
        ratioPercent: Number(((compressedLen / buf.length) * 100).toFixed(2)),
        savingsPercent: Number((((buf.length - compressedLen) / buf.length) * 100).toFixed(2)),
        compressMs: Number(medCompMs.toFixed(3)),
        decompressMs: Number(medDecompMs.toFixed(3)),
        totalAt20MbpsMs: Number((medCompMs + transfer20MbpsMs).toFixed(2)),
        totalAt100MbpsMs: Number((medCompMs + transfer100MbpsMs).toFixed(2)),
      });
    }
  }
  return results;
}

async function runHttpConcurrencyTest(payloadBuf) {
  const modes = [
    { name: 'none', encoding: null, requests: 2000, fn: async (b) => b },
    { name: 'gzip-6', encoding: 'gzip', requests: 2000, fn: (b) => gzipAsync(b, { level: 6 }) },
    {
      name: 'brotli-4',
      encoding: 'br',
      requests: 2000,
      fn: (b) => brotliAsync(b, { params: { [zlib.constants.BROTLI_PARAM_QUALITY]: 4 } }),
    },
    {
      name: 'brotli-11 (Node default)',
      encoding: 'br',
      requests: 80,
      fn: (b) => brotliAsync(b),
    },
    {
      name: 'zstd-3 (default)',
      encoding: 'zstd',
      requests: 2000,
      fn: (b) => zstdAsync(b, { params: { [zlib.constants.ZSTD_c_compressionLevel]: 3 } }),
    },
  ];

  const httpResults = [];

  for (const mode of modes) {
    const server = http.createServer(async (req, res) => {
      try {
        const out = await mode.fn(payloadBuf);
        const headers = {
          'Content-Type': 'application/json; charset=utf-8',
          'Content-Length': String(out.length),
          Vary: 'Accept-Encoding',
        };
        if (mode.encoding) headers['Content-Encoding'] = mode.encoding;
        res.writeHead(200, headers);
        res.end(out);
      } catch (err) {
        res.writeHead(500);
        res.end(String(err));
      }
    });

    await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
    const { port } = server.address();
    const url = `http://127.0.0.1:${port}/orders`;
    const agent = new http.Agent({ keepAlive: true, maxSockets: 32 });

    async function doRequest() {
      const t0 = performance.now();
      await new Promise((resolve, reject) => {
        const req = http.get(url, { agent }, (res) => {
          res.on('data', () => {});
          res.on('end', () => {
            if (res.statusCode !== 200) return reject(new Error(`HTTP ${res.statusCode}`));
            resolve();
          });
        });
        req.on('error', reject);
      });
      return performance.now() - t0;
    }

    for (let i = 0; i < 20; i++) await doRequest();

    const concurrency = 16;
    const totalRequests = mode.requests;
    let nextIdx = 0;
    const latencies = [];

    const tStart = performance.now();
    await Promise.all(
      Array.from({ length: concurrency }, async () => {
        while (true) {
          const cur = nextIdx++;
          if (cur >= totalRequests) break;
          latencies.push(await doRequest());
        }
      })
    );
    const totalMs = performance.now() - tStart;

    agent.destroy();
    await new Promise((resolve) => server.close(resolve));

    httpResults.push({
      mode: mode.name,
      concurrency,
      totalRequests,
      totalTimeMs: Number(totalMs.toFixed(1)),
      throughputReqPerSec: Number(((totalRequests / totalMs) * 1000).toFixed(1)),
      medianLatencyMs: Number(median(latencies).toFixed(2)),
      p95LatencyMs: Number(p95(latencies).toFixed(2)),
    });
  }

  return httpResults;
}

async function main() {
  const payloads = buildPayloads();
  const env = {
    nodeVersion: process.version,
    platform: process.platform,
    arch: process.arch,
    cpus: os.cpus().length,
    totalMemMB: Math.round(os.totalmem() / 1024 / 1024),
  };

  console.log('Environment:', JSON.stringify(env));
  const syncResults = benchmarkSync(payloads);
  const httpConcurrency = await runHttpConcurrencyTest(payloads['orders-api-500.json']);

  const output = { env, syncResults, httpConcurrency };
  fs.writeFileSync('/work/results.json', JSON.stringify(output, null, 2), 'utf8');

  console.log('\n=== Payload Sizes ===');
  for (const [k, v] of Object.entries(syncResults)) {
    console.log(`${k}: ${(v.rawBytes / 1024).toFixed(2)} KB (${v.rawBytes} bytes)`);
  }

  for (const target of ['orders-api-500.json', 'corporate-page.html', 'app-bundle.js', 'orders-api-5000.json', 'small-ack.json', 'already-compressed.bin']) {
    console.log(`\n=== ${target} (${(syncResults[target].rawBytes / 1024).toFixed(2)} KB) ===`);
    console.table(syncResults[target].codecs);
  }

  console.log('\n=== Concurrent HTTP API Benchmark (orders-api-500.json, 16 concurrent) ===');
  console.table(httpConcurrency);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
