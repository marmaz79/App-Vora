// Hosting statico di Vora: serve la build Vite (dist) e lascia al client le sue rotte.
// Le API AI vivono nel server Express (server.ts) e non fanno parte di questo deploy:
// qui rispondiamo con un 404 JSON esplicito invece di restituire index.html a un fetch.
const RISPOSTA_API_ASSENTE = JSON.stringify({
  fallback: true,
  error:
    "Questa copia pubblica di Vora è solo l'interfaccia: le funzioni AI (trascrizione, sintesi vocale AI, import video) richiedono il server locale. La lettura, la libreria, la scansione con OpenCV e la voce del dispositivo funzionano regolarmente.",
});

export default {
  async fetch(request, env) {
    const url = new URL(request.url);

    if (url.pathname.startsWith('/api/')) {
      return new Response(RISPOSTA_API_ASSENTE, {
        status: 404,
        headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' },
      });
    }

    // Tutto il resto è gestito dagli asset: il fallback SPA è configurato nel manifest.
    return env.ASSETS.fetch(request);
  },
};
