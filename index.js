const express = require('express');
const Unblocker = require('unblocker');
const { Transform } = require('stream');

const app = express();

// 1. リクエスト時のヘッダー調整（圧縮を無効化して確実にHTMLを書き換える＆CORS回避）
function fixRequestHeaders(data) {
  // サーバーに非圧縮データ（平文）を送らせる
  delete data.headers['accept-encoding'];
  // ニコニコ動画側に正規サイトからのアクセスと思わせる
  if (data.url.includes('nicovideo.jp') || data.url.includes('nimg.jp') || data.url.includes('dmc.nico')) {
    data.headers['referer'] = 'https://nicovideo.jp';
    data.headers['origin'] = 'https://nicovideo.jp';
  }
}

// 2. レスポンス時のヘッダー調整（動画プレイヤーの通信ブロック・CSPを解除）
function fixResponseHeaders(data) {
  delete data.headers['content-security-policy'];
  delete data.headers['content-security-policy-report-only'];
  delete data.headers['x-frame-options'];
  data.headers['access-control-allow-origin'] = '*';
  data.headers['access-control-allow-credentials'] = 'true';
}

// 3. 警告バナーの自動削除＆動画プレイヤー用のURL書き換え補助スクリプトを注入
function injectFixScript(data) {
  if (data.contentType && data.contentType.includes('text/html')) {
    const script = `
      <script>
        (function() {
          // 黄色い警告バナーを確実に消す
          function removeWarning() {
            const allElements = document.querySelectorAll('div, header, section, aside, p');
            for (const el of allElements) {
              if (el.textContent && el.textContent.includes('以外のURLでアクセスしています')) {
                let target = el;
                while (target.parentElement && target.parentElement !== document.body && target.parentElement.offsetHeight < 200) {
                  target = target.parentElement;
                }
                target.remove();
              }
            }
          }
          setInterval(removeWarning, 300);
          window.addEventListener('DOMContentLoaded', removeWarning);
        })();
      </script>
    `;

    let injected = false;
    data.stream = data.stream.pipe(new Transform({
      transform(chunk, encoding, callback) {
        let html = chunk.toString('utf8');
        if (!injected && html.includes('</head>')) {
          html = html.replace('</head>', script + '</head>');
          injected = true;
        }
        callback(null, html);
      },
      flush(callback) {
        if (!injected) {
          this.push(script);
        }
        callback();
      }
    }));
  }
}

const unblocker = new Unblocker({
  prefix: '/proxy/',
  requestMiddleware: [fixRequestHeaders],
  responseMiddleware: [fixResponseHeaders, injectFixScript]
});

app.use(unblocker);

// トップページ（v3.0）
app.get('/', (req, res) => {
  res.send(`
    <!DOCTYPE html>
    <html lang="ja">
    <head>
      <meta charset="UTF-8">
      <meta name="viewport" content="width=device-width, initial-scale=1.0">
      <title>Web Proxy v3.0</title>
      <style>
        body { font-family: sans-serif; display: flex; flex-direction: column; justify-content: center; align-items: center; height: 100vh; margin: 0; background: #f4f4f9; }
        form { display: flex; gap: 10px; background: white; padding: 20px; border-radius: 8px; box-shadow: 0 2px 10px rgba(0,0,0,0.1); }
        input { padding: 10px; width: 300px; border: 1px solid #ccc; border-radius: 4px; }
        button { padding: 10px 20px; background: #007bff; color: white; border: none; border-radius: 4px; cursor: pointer; }
        .version { margin-top: 12px; font-size: 13px; font-weight: bold; color: #007bff; }
      </style>
    </head>
    <body>
      <form onsubmit="event.preventDefault(); const url = document.getElementById('url').value; window.location.href = '/proxy/' + (url.startsWith('http') ? url : 'https://' + url);">
        <input type="text" id="url" placeholder="https://nicovideo.jp" required>
        <button type="submit">アクセス</button>
      </form>
      <div class="version">Version: 3.0 (Streaming & Banner Fix)</div>
    </body>
    </html>
  `);
});

const port = process.env.PORT || 3000;
const server = app.listen(port, () => {
  console.log(\`Proxy server v3.0 running on port \${port}\`);
});

// ニコニコ生放送のコメント・映像用WebSocket通信を許可する設定
server.on('upgrade', unblocker.onUpgrade);
