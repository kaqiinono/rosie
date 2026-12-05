// Serve recovery independently of the app layout, auth provider, and client bundles.
const recoveryPage = `<!doctype html>
<html lang="zh-CN">
  <head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <title>清理页面缓存</title>
    <style>
      body { margin: 0; background: #fffaf0; color: #29221b; font: 1rem/1.6 system-ui, sans-serif; }
      main { max-width: 28rem; margin: 0 auto; padding: 3rem 1.25rem; }
      h1 { margin: 0 0 .75rem; font-size: 1.5rem; }
      p { margin: 0 0 1.25rem; }
      button { min-height: 44px; border: 2px solid #93510e; border-radius: 999px; background: #fde68a; color: #422006; padding: .4rem 1rem; font: inherit; font-weight: 700; cursor: pointer; }
      button:disabled { opacity: .65; cursor: default; }
      a { display: inline-block; margin-inline-start: .75rem; color: #784212; }
      #status { margin-top: 1rem; }
    </style>
  </head>
  <body>
    <main>
      <h1>清理页面缓存</h1>
      <p>适合页面打不开或更新后显示异常时使用。登录状态和已下载的离线学习数据会保留。</p>
      <!-- native-ok: the recovery page works independently of the app's client bundles -->
      <button id="reset" type="button" disabled>清理并重新打开</button>
      <a href="/">返回首页</a>
      <p id="status" role="status"></p>
      <noscript>请启用 JavaScript 后再清理页面缓存。</noscript>
    </main>
    <script>
      const button = document.getElementById('reset');
      const statusText = document.getElementById('status');
      button.disabled = false;

      button.addEventListener('click', async () => {
        button.disabled = true;
        statusText.textContent = '正在清理页面缓存…';
        try {
          if ('serviceWorker' in navigator) {
            const registrations = await navigator.serviceWorker.getRegistrations();
            const rosieWorkers = registrations.filter((registration) =>
              [registration.active, registration.waiting, registration.installing].some((worker) =>
                worker && new URL(worker.scriptURL).pathname === '/sw.js'));
            await Promise.all(rosieWorkers.map((registration) => registration.unregister()));
          }
          if ('caches' in window) {
            await Promise.all(['pages', 'static-resources'].map((name) => caches.delete(name)));
          }
          window.location.replace('/?cache-reset=' + Date.now());
        } catch {
          statusText.textContent = '暂时无法清理页面缓存，请重试。';
          button.disabled = false;
        }
      });
    </script>
  </body>
</html>`

export function GET() {
  return new Response(recoveryPage, {
    headers: {
      'Content-Type': 'text/html; charset=utf-8',
      'Cache-Control': 'no-store',
    },
  })
}
