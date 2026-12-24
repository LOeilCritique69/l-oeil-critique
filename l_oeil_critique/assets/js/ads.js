(() => {
    "use strict";

    const CONFIG = {
        enabled: true,

        publisher: "ca-pub-4853981456641483",

        slots: {
            top: "6792970480",
            bottom: "5399997766"
        },

        maxAdsPerPage: 2,

        excludedPages: [
            "calendrier.html",
            "404.html",
            "contact.html",
            "mentions-legales.html",
            "politique-confidentialite.html"
        ]
    };

    function loadAdSense() {
        if (document.querySelector(
            'script[src*="pagead/js/adsbygoogle.js"]'
        )) return;

        const script = document.createElement("script");

        script.async = true;
        script.crossOrigin = "anonymous";
        script.src =
            "https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client="
            + CONFIG.publisher;

        document.head.appendChild(script);
    }

    function createAd(position) {
        const container = document.createElement("aside");

        container.className = "oc-global-ad";
        container.setAttribute("aria-label", "Publicité");

        const label = document.createElement("span");
        label.className = "oc-global-ad-label";
        label.textContent = "Publicité";

        const ad = document.createElement("ins");

        ad.className = "adsbygoogle";
        ad.style.cssText =
            "display:inline-block;width:728px;height:90px";

        ad.dataset.adClient = CONFIG.publisher;
        ad.dataset.adSlot = CONFIG.slots[position];

        container.append(label, ad);

        return { container, ad };
    }

    function activateAd(ad) {
        const observer = new IntersectionObserver(entries => {
            if (!entries.some(entry => entry.isIntersecting)) return;

            if (ad.getBoundingClientRect().width < 728) return;

            observer.disconnect();

            loadAdSense();

            try {
                (window.adsbygoogle =
                    window.adsbygoogle || []).push({});
            } catch (error) {
                console.warn("Publicité :", error);
            }
        }, {
            rootMargin: "200px"
        });

        observer.observe(ad);

        const statusObserver = new MutationObserver(() => {
            if (ad.dataset.adStatus === "unfilled") {
                ad.closest(".oc-global-ad").hidden = true;
                statusObserver.disconnect();
            }
        });

        statusObserver.observe(ad, {
            attributes: true,
            attributeFilter: ["data-ad-status"]
        });
            }

    function init() {
        if (!CONFIG.enabled) return;

        const page = location.pathname.split("/").pop();

        if (CONFIG.excludedPages.includes(page)) return;
        if (window.innerWidth < 768) return;

        if (document.querySelector(".oc-global-ad")) return;

        const main = document.querySelector("main");

        if (!main || main.clientWidth < 748) return;

        const existing = document.querySelectorAll(
            "ins.adsbygoogle[data-ad-slot]"
        ).length;

        const remaining = CONFIG.maxAdsPerPage - existing;

        if (remaining <= 0) return;

        const bottom = createAd("bottom");

        main.appendChild(bottom.container);
        activateAd(bottom.ad);

        if (remaining >= 2) {
            const top = createAd("top");

            main.prepend(top.container);
            activateAd(top.ad);
        }
    }

    if (document.readyState === "loading") {
        document.addEventListener("DOMContentLoaded", init);
    } else {
        init();
    }
})();