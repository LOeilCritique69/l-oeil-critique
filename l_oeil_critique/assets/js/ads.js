(() => {
    "use strict";

    // Garder les annonces automatiques désactivées dans le compte AdSense.
    const publisher = "ca-pub-4853981456641483";
    const slots = { top: "6792970480", bottom: "5399997766" };

    function createBox(position) {
        const box = document.createElement("aside");
        box.className = "oc-global-ad";
        box.dataset.position = position;
        box.setAttribute("aria-label", "Publicité");

        const label = document.createElement("span");
        label.className = "oc-global-ad-label";
        label.textContent = "Publicité";
        box.append(label);
        return box;
    }

    function requestAd(box) {
        if (box.hidden || box.querySelector("ins")) return;

        // AdSense choisit le premier <ins> libre. Ne créer celui du bas
        // qu'à son approche, même si la page s'ouvre sur une ancre.
        const ad = document.createElement("ins");
        ad.className = "adsbygoogle";
        ad.dataset.adClient = publisher;
        ad.dataset.adSlot = slots[box.dataset.position];
        ad.dataset.fullWidthResponsive = "false";
        box.append(ad);

        try {
            (window.adsbygoogle = window.adsbygoogle || []).push({});
        } catch (error) {
            box.hidden = true;
            console.warn("Publicité non chargée", error);
        }
    }

    function init() {
        if (document.querySelector(".oc-global-ad, ins.adsbygoogle")) return;

        // En dehors des grilles et des lecteurs, y compris sur les articles sans <main>.
        const top = createBox("top");
        const bottom = createBox("bottom");
        const header = document.querySelector("body > #siteHeader");
        const footer = document.querySelector("body > footer");
        if (header) header.after(top);
        else document.body.prepend(top);
        if (footer) footer.before(bottom);
        else document.body.append(bottom);

        let observer;
        if ("IntersectionObserver" in window) {
            observer = new IntersectionObserver(entries => {
                for (const entry of entries) {
                    if (!entry.isIntersecting) continue;
                    observer.unobserve(entry.target);
                    requestAd(entry.target);
                }
            }, { rootMargin: "200px 0px" });
            observer.observe(top);
            observer.observe(bottom);
        } else {
            requestAd(top);
            requestAd(bottom);
        }

        if (document.querySelector('script[src*="pagead/js/adsbygoogle.js"]')) return;
        const script = document.createElement("script");
        script.async = true;
        script.crossOrigin = "anonymous";
        script.src = "https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=" + publisher;
        script.onerror = () => {
            observer?.disconnect();
            top.hidden = bottom.hidden = true;
        };
        document.head.append(script);
    }

    if (document.readyState === "loading") {
        document.addEventListener("DOMContentLoaded", init, { once: true });
    } else {
        init();
    }
})();
