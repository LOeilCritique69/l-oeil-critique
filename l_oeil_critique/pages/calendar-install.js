/* Installation manuelle de l'application calendrier. Aucun push. */
(() => {
  'use strict';
  if (!('serviceWorker' in navigator) || !window.isSecureContext) return;

  // Le chemin exact est volontaire : notre worker ne pilote pas le reste du site.
  const currentScript = document.currentScript;
  const base = new URL('./', currentScript?.src || location.href);
  const page = new URL('calendrier.html', base);
  if (location.origin !== page.origin || location.pathname !== page.pathname) return;

  let deferredPrompt = null;
  let installed = false;
  let button, help;
  const standalone = () =>
    window.matchMedia('(display-mode: standalone)').matches ||
    window.matchMedia('(display-mode: fullscreen)').matches ||
    navigator.standalone === true;
  const isAppleMobile = () =>
    /iPhone|iPad|iPod/.test(navigator.userAgent) ||
    (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);

  function render() {
    if (!button) return;
    if (installed || standalone()) {
      button.hidden = true;
      help.hidden = true;
      return;
    }
    const canOffer = !!deferredPrompt || isAppleMobile();
    button.hidden = !canOffer;
    if (!canOffer) help.hidden = true;
  }

  window.addEventListener('beforeinstallprompt', event => {
    event.preventDefault();
    deferredPrompt = event;
    render();
  });
  window.addEventListener('appinstalled', () => {
    installed = true;
    deferredPrompt = null;
    render();
  });

  function mount() {
    const row = document.querySelector('.cal-hero__cta-row');
    if (!row) return;
    button = document.createElement('button');
    button.type = 'button';
    button.className = 'cal-cta cal-cta--ghost';
    button.id = 'calendar-install';
    button.textContent = 'Installer l’application';
    button.setAttribute('aria-controls', 'calendar-install-help');
    button.hidden = true;
    // Le CSS du site peut donner display:flex aux boutons ; hidden doit rester prioritaire.
    const hideCss = document.createElement('style');
    hideCss.textContent = '#calendar-install[hidden],#calendar-install-help[hidden]{display:none!important} #calendar-install-help{color:var(--cal-muted,#a0a5b0);font-size:.77rem;line-height:1.55;margin:.6rem 0 0;max-width:38rem;}';
    document.head.append(hideCss);
    row.append(button);

    help = document.createElement('p');
    help.id = 'calendar-install-help';
    help.hidden = true;
    help.setAttribute('role', 'status');
    row.insertAdjacentElement('afterend', help);
    button.addEventListener('click', async () => {
      if (deferredPrompt) {
        const promptEvent = deferredPrompt;
        deferredPrompt = null;
        try {
          await promptEvent.prompt();
          const result = await promptEvent.userChoice;
          if (result.outcome === 'accepted') installed = true;
        } catch (_) {
          help.textContent = 'Installe le calendrier depuis le menu de ton navigateur, si disponible.';
          help.hidden = false;
        }
        render();
        return;
      }
      if (isAppleMobile()) {
        help.textContent = 'Dans Safari, touche Partager puis « Sur l’écran d’accueil », et confirme l’ajout. Cette installation ne demande aucune autorisation de notification.';
        help.hidden = !help.hidden;
      }
    });
    render();
    const media = window.matchMedia('(display-mode: standalone)');
    if (media.addEventListener) media.addEventListener('change', render);
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', mount, {once: true});
  } else mount();

  window.addEventListener('load', () => {
    navigator.serviceWorker.register(new URL('calendar-sw.js', base), {
      scope: page.pathname,
      updateViaCache: 'none'
    }).catch(error => {
      // L'application web reste parfaitement utilisable sans service worker.
      console.warn('Installation du calendrier indisponible :', error.message);
    });
  }, {once: true});
})();
