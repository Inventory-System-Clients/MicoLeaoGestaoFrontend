// Notificação no celular (16/12/2026): recebe o aviso do servidor e mostra.
// Não guarda páginas em cache (o app continua igual, sempre da internet).
self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (event) => event.waitUntil(self.clients.claim()));

self.addEventListener("push", (event) => {
  let dados = {};
  try {
    dados = event.data ? event.data.json() : {};
  } catch {
    dados = { body: event.data ? event.data.text() : "" };
  }
  event.waitUntil(
    self.registration.showNotification(dados.title || "Mico Leão", {
      body: dados.body || "Novo alerta",
      icon: "/icon-192.png",
      badge: "/icon-192.png",
      tag: dados.tag || undefined,
      renotify: Boolean(dados.tag),
      data: { url: dados.url || "/alertas" },
    }),
  );
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const destino = new URL(event.notification.data?.url || "/alertas", self.location.origin).href;
  event.waitUntil(
    self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((janelas) => {
      const aberta = janelas.find((j) => new URL(j.url).origin === self.location.origin);
      if (aberta) {
        return aberta.focus().then((j) => (j && "navigate" in j ? j.navigate(destino) : null));
      }
      return self.clients.openWindow(destino);
    }),
  );
});
