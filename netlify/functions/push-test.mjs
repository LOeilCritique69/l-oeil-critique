import { connectLambda, getStore } from "@netlify/blobs";
import webpush from "web-push";

const json = (statusCode, body) => ({
  statusCode,
  headers: {
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "no-store"
  },
  body: JSON.stringify(body)
});

export const handler = async (event) => {
  if (event.httpMethod !== "POST") {
    return json(405, { ok: false, error: "Méthode refusée. Utiliser POST." });
  }

  const expected = process.env.PUSH_ADMIN_TOKEN || "";
  const auth = event.headers?.authorization || event.headers?.Authorization || "";
  if (!expected || auth !== `Bearer ${expected}`) {
    return json(401, { ok: false, error: "Non autorisé." });
  }

  const { VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY, VAPID_SUBJECT } = process.env;
  if (!VAPID_PUBLIC_KEY || !VAPID_PRIVATE_KEY || !VAPID_SUBJECT) {
    return json(503, { ok: false, error: "Configuration VAPID incomplète." });
  }

  try {
    connectLambda(event);
    const store = getStore("loeil-critique-push", { region: "eu-central-1" });
    const { blobs = [] } = await store.list({ prefix: "sub-" });

    if (!blobs.length) {
      return json(404, {
        ok: false,
        error: "Aucun abonnement enregistré dans Netlify Blobs.",
        subscriptionsFound: 0
      });
    }

    const candidates = [];
    let unreadable = 0;
    for (const blob of blobs) {
      try {
        const record = await store.get(blob.key, { type: "json" });
        const updatedMs = Date.parse(record?.updatedAt || "");
        if (
          record?.subscription?.endpoint &&
          Number.isFinite(updatedMs) &&
          Date.now() - updatedMs <= 180 * 86400000
        ) {
          candidates.push({ record, updatedMs });
        }
      } catch {
        unreadable++;
      }
    }

    candidates.sort((a, b) => b.updatedMs - a.updatedMs);
    const target = candidates[0];

    if (!target) {
      return json(404, {
        ok: false,
        error: "Aucun abonnement récent et exploitable n'a été trouvé.",
        subscriptionsFound: blobs.length,
        subscriptionsUsable: 0,
        unreadable
      });
    }

    webpush.setVapidDetails(VAPID_SUBJECT, VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY);

    const message = {
      title: "Test L'Œil Critique",
      body: "Si tu vois cette notification, la réception Web Push fonctionne.",
      url: "/pages/calendrier.html",
      tag: `loeil-test-${Date.now()}`,
      kind: "news"
    };

    try {
      await webpush.sendNotification(
        target.record.subscription,
        JSON.stringify(message),
        { TTL: 300 }
      );
    } catch (error) {
      console.error("[push-test] Échec web-push", {
        name: error?.name,
        statusCode: error?.statusCode,
        code: error?.code
      });
      return json(502, {
        ok: false,
        error: "Le service Push a refusé ou n'a pas accepté l'envoi.",
        pushStatus: error?.statusCode || null,
        code: error?.code || null
      });
    }

    console.log("[push-test] Envoi accepté par le service Push", {
      subscriptionsFound: blobs.length,
      subscriptionsUsable: candidates.length,
      unreadable
    });

    return json(200, {
      ok: true,
      sent: 1,
      target: "abonnement le plus récemment enregistré",
      subscriptionsFound: blobs.length,
      subscriptionsUsable: candidates.length,
      unreadable,
      note: "Le service Push a accepté l'envoi. L'affichage sur l'appareil dépend encore du navigateur et du système."
    });
  } catch (error) {
    console.error("[push-test] Erreur de traitement", {
      name: error?.name,
      code: error?.code
    });
    return json(500, {
      ok: false,
      error: "Erreur interne pendant le test.",
      code: error?.code || null
    });
  }
};
