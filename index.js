const express = require('express');
const Unblocker = require('unblocker');
const { Transform } = require('stream');

const app = express();

// 警告バナーを動的に検知して削除するスクリプトをHTMLに挿入
function injectBannerRemover(data) {
  if (data.contentType && data.contentType.includes('text/html')) {
    const script = `
      <script>
        (function() {
          function removeWarning() {
            const elements = document.querySelectorAll('div, header, section, aside');
            for (const el of elements) {
              if (el.innerText && el.innerText.includes('以外のURLでアクセスしています')) {
                // バナー全体の親要素を探して非表示にする
                let target = el;
                while (target.parentElement && target.parentElement !== document.body && target.parentElement.innerText.includes('以外のURLでアクセスしています') && target.parentElement.offsetHeight < 250) {
                  target = target.parentElement;
                }
                target.style.setProperty('display', 'none', 'important');
              }
            }
          }
          // ページ読み込み時とDOMの変化を監視して即座に消す
          setInterval(removeWarning, 500);
          window.addEventListener('DOMContentLoaded', removeWarning);
        })();
      </script>
    `;

    let injected = false;
    data.stream = data.stream.pipe(new Transform({
      transform(chunk, encoding, callback) {
        let html = chunk.toString();
        if (!injected && html.includes('</body>')) {
          html = html.replace('</body>', script + '</body>');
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
  responseMiddleware: [injectBannerRemover]
});

app.use(unblocker);

// トップページにバージョン表示を追加
app.get('/', (req, res) => {
  res.send(`
    <!DOCTYPE html>
    <html lang="ja">
    <head>
      <meta charset="UTF-8">
      <meta name="viewport" content="width=device-width, initial-scale=1.0">
      <title>Web Proxy v2.0</title>
      <style>
        body { font-family: sans-serif; display: flex; flex-direction: column; justify-content: center; align-items: center; height: 100vh; margin: 0; background: #f4f4f9; }
        form { display: flex; gap: 10px; background: white; padding: 20px; border-radius: 8px; box-shadow: 0 2px 10px rgba(0,0,0,0.1); }
        input { padding: 10px; width: 300px; border: 1px solid #ccc; border-radius: 4px; }
        button { padding: 10px 20px; background: #007bff; color: white; border: none; border-radius: 4px; cursor: pointer; }
        .version { margin-top: 12px; font-size: 12px; color: #666; }
      </style>
    </head>
    <body>
      <form onsubmit="event.preventDefault(); const url = document.getElementById('url').value; window.location.href = '/proxy/' + (url.startsWith('http') ? url : 'https://' + url);">
        <input type="text" id="url" placeholder="https://example.com" required>
        <button type="submit">アクセス</button>
      </form>
      <div class="version">Version: 2.0 (Banner Remover Active)</div>
    </body>
    </html>
  `);
});

const port = process.env.PORT || 3000;
app.listen(port, () => {
  console.log(\`Proxy server v2.0 running on port \${port}\`);
});
