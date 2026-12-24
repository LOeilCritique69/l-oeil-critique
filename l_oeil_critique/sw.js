// Nettoyage unique de l'ancien système Web Push de L'Œil Critique.
self.addEventListener("install", event => {
  event.waitUntil(self.skipWaiting());
});

self.addEventListener("activate", event => {
  event.waitUntil((async () => {
    try {
      const subscription = await self.registration.pushManager.getSubscription();
      if (subscription) await subscription.unsubscribe();
    } catch (error) {
      // La souscription peut déjà avoir été supprimée.
    }
    await self.registration.unregister();
  })());
});
