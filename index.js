const express = require('express');
const Unblocker = require('unblocker');

const app = express();

// 警告バナーを非表示にするCSSをHTMLに自動挿入する処理
function hideWarningBanner(data) {
  if (data.contentType && data.contentType.includes('text/html')) {
    const customCss = `
      <style>
        /* ニコニコ動画などのドメイン警告ヘッダーを非表示にする */
        div[class*="DomainAlert"],
        div[class*="domain-alert"],
        #domain-warning,
        body > div:first-child:has(a[href*="nicovideo.jp"]) {
          display: none !important;
        }
      </style>
    `;
    data.stream = data.stream.pipe(require('stream').Transform({
      transform(chunk, encoding, callback) {
        let html = chunk.toString();
        if (html.includes('</head>')) {
          html = html.replace('</head>', customCss + '</head>');
        }
        callback(null, html);
      }
    }));
  }
}

const unblocker = new Unblocker({
  prefix: '/proxy/',
  responseMiddleware: [hideWarningBanner]
});

app.use(unblocker);

app.get('/', (req, res) => {
  res.send(`
    <!DOCTYPE html>
    <html lang="ja">
    <head>
      <meta charset="UTF-8">
      <meta name="viewport" content="width=device-width, initial-scale=1.0">
      <title>Web Proxy</title>
      <style>
        body { font-family: sans-serif; display: flex; justify-content: center; align-items: center; height: 100vh; margin: 0; background: #f4f4f9; }
        form { display: flex; gap: 10px; background: white; padding: 20px; border-radius: 8px; box-shadow: 0 2px 10px rgba(0,0,0,0.1); }
        input { padding: 10px; width: 300px; border: 1px solid #ccc; border-radius: 4px; }
        button { padding: 10px 20px; background: #007bff; color: white; border: none; border-radius: 4px; cursor: pointer; }
      </style>
    </head>
    <body>
      <form onsubmit="event.preventDefault(); const url = document.getElementById('url').value; window.location.href = '/proxy/' + (url.startsWith('http') ? url : 'https://' + url);">
        <input type="text" id="url" placeholder="https://example.com" required>
        <button type="submit">アクセス</button>
      </form>
    </body>
    </html>
  `);
});

const port = process.env.PORT || 3000;
app.listen(port, () => {
  console.log(`Proxy server running on port ${port}`);
});
