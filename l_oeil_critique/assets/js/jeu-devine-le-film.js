
(() => {
    "use strict";

    const CONFIG = {
        database: "assets/data/cineguess.json",
        storage: "cineguess_v2",
        imageBase: "https://image.tmdb.org/t/p/w780",
        timezone: "Europe/Paris",
        attempts: 6,
        rounds: 10,
        duration: 60
    };

    const CATEGORIES = {
        movie: "Film",
        tv: "Série",
        anime: "Anime",
        mixed: "Toutes les catégories"
    };

    const MODES = {
        daily: "Défi quotidien",
        classic: "Classique",
        survival: "Survie",
        timed: "Contre-la-montre",
        marathon: "Marathon"
    };

    const CHALLENGES = {
        poster: "Affiche mystère",
        backdrop: "Arrêt sur image",
        synopsis: "Synopsis mystère",
        cast: "Casting mystère",
        pixel: "Image pixelisée",
        year: "Année mystère",
        chronology: "Chronologie"
    };

    const DIFFICULTIES = {
        easy: { blur: 12, attempts: 6, multiplier: 1 },
        normal: { blur: 22, attempts: 5, multiplier: 1.25 },
        hard: { blur: 32, attempts: 4, multiplier: 1.5 },
        expert: { blur: 45, attempts: 3, multiplier: 2 }
    };

    const $ = id => document.getElementById(id);

    let database = [];
    let dailySchedule = {};
    let game = null;
    let timer = null;
    let pendingMode = "classic";
    let lastSettings = null;
    let loading = false;

    const defaultStorage = () => ({
        daily: {},
        records: {},
        wins: 0,
        played: 0,
        perfect: 0,
        categories: {
            movie: { wins: 0, played: 0 },
            tv: { wins: 0, played: 0 },
            anime: { wins: 0, played: 0 }
        }
    });

    function readStorage() {
        try {
            const saved = JSON.parse(
                localStorage.getItem(CONFIG.storage) || "{}"
            );

            const defaults = defaultStorage();

            return {
                ...defaults,
                ...saved,
                daily: saved.daily || {},
                records: saved.records || {},
                categories: {
                    ...defaults.categories,
                    ...(saved.categories || {})
                }
            };
        } catch {
            return defaultStorage();
        }
    }

    let stats = readStorage();

    function saveStorage() {
        try {
            localStorage.setItem(
                CONFIG.storage,
                JSON.stringify(stats)
            );
        } catch (error) {
            console.warn("Sauvegarde locale indisponible.", error);
        }
    }

    function normalize(value) {
        return String(value || "")
            .toLowerCase()
            .normalize("NFD")
            .replace(/[\u0300-\u036f]/g, "")
            .replace(/œ/g, "oe")
            .replace(/æ/g, "ae")
            .replace(/&/g, " et ")
            .replace(/\b(viii|vii|vi|iv|iii|ii|ix|v|x|i)\b/g, match => ({
                i: "1",
                ii: "2",
                iii: "3",
                iv: "4",
                v: "5",
                vi: "6",
                vii: "7",
                viii: "8",
                ix: "9",
                x: "10"
            })[match])
            .replace(/[^a-z0-9]/g, "");
    }

    function aliases(item) {
        return [
            item.title,
            item.original_title,
            ...(Array.isArray(item.aliases) ? item.aliases : [])
        ].filter(Boolean);
    }

    function matchesTitle(value, item) {
        const normalized = normalize(value);

        return normalized.length > 0 &&
            aliases(item).some(title =>
                normalize(title) === normalized
            );
    }

    function shuffle(items) {
        const result = [...items];

        for (let i = result.length - 1; i > 0; i--) {
            const j = Math.floor(Math.random() * (i + 1));
            [result[i], result[j]] = [result[j], result[i]];
        }

        return result;
    }

    function random(items) {
        return items[Math.floor(Math.random() * items.length)];
    }

    function dateKey(date = new Date()) {
        const parts = new Intl.DateTimeFormat("en-CA", {
            timeZone: CONFIG.timezone,
            year: "numeric",
            month: "2-digit",
            day: "2-digit"
        }).formatToParts(date);

        const values = Object.fromEntries(
            parts.map(part => [part.type, part.value])
        );

        return `${values.year}-${values.month}-${values.day}`;
    }

    function previousDay(key) {
        const date = new Date(`${key}T12:00:00Z`);
        date.setUTCDate(date.getUTCDate() - 1);
        return date.toISOString().slice(0, 10);
    }

    function dailyKey(category, date = dateKey()) {
        return `${date}:${category}`;
    }

    function imageUrl(path) {
        if (!path) return "";

        if (path.startsWith("https://")) {
            return path;
        }

        return CONFIG.imageBase + path;
    }

    function text(id, value) {
        $(id).textContent = String(value ?? "");
    }

    function showScreen(screen) {
        [
            "cg-home",
            "cg-game",
            "cg-results",
            "cg-loading",
            "cg-error"
        ].forEach(id => {
            $(id).hidden = id !== screen;
        });
    }

    function createElement(tag, content, className = "") {
        const element = document.createElement(tag);

        element.textContent = content;

        if (className) {
            element.className = className;
        }

        return element;
    }

    function validItem(item) {
        return item &&
            item.id !== undefined &&
            typeof item.title === "string" &&
            ["movie", "tv", "anime"].includes(item.category);
    }

    async function loadDatabase() {
        if (loading) return;

        loading = true;
        showScreen("cg-loading");

        try {
            const response = await fetch(CONFIG.database, {
                cache: "no-cache"
            });

            if (!response.ok) {
                throw new Error(`Erreur HTTP ${response.status}`);
            }

            const data = await response.json();

            database = (
                Array.isArray(data) ? data : data.items || []
            ).filter(validItem);

            dailySchedule = data.daily || {};

            if (!database.length) {
                throw new Error("La base ne contient aucune œuvre.");
            }

            renderHome();
            showScreen("cg-home");

        } catch (error) {
            console.error(error);

            text(
                "error-message",
                "La cinémathèque est temporairement indisponible."
            );

            showScreen("cg-error");

        } finally {
            loading = false;
        }
    }

    function getPool(category) {
        return database.filter(item =>
            category === "mixed" || item.category === category
        );
    }

    function getDailyItem(category, date) {
        const scheduled = dailySchedule[date]?.[category];

        if (scheduled === undefined || scheduled === null) {
            return null;
        }

        return database.find(item =>
            item.category === category &&
            String(item.id) === String(scheduled)
        ) || null;
    }

    function getStreak() {
        const completedDates = new Set(
            Object.entries(stats.daily)
                .filter(([, result]) => result.completed)
                .map(([key]) => key.slice(0, 10))
        );

        let date = dateKey();
        let streak = 0;

        if (!completedDates.has(date)) {
            date = previousDay(date);
        }

        while (completedDates.has(date)) {
            streak++;
            date = previousDay(date);
        }

        return streak;
    }

    function renderHome() {
        const today = dateKey();
        let completed = 0;

        ["movie", "tv", "anime"].forEach(category => {
            const result = stats.daily[dailyKey(category)];
            const status = $(`daily-${category}-status`);

            const card = document.querySelector(
                `[data-action="daily"][data-category="${category}"]`
            );

            const available = Boolean(
                getDailyItem(category, today)
            );

            card.classList.toggle(
                "is-completed",
                Boolean(result?.completed)
            );

            card.disabled = !available && !result?.completed;

            if (result?.completed) {
                completed++;

                status.textContent = result.won
                    ? `Réussi · ${result.attempts}/6`
                    : "Terminé";

            } else if (result) {
                status.textContent = "Reprendre";

            } else {
                status.textContent = available
                    ? "Jouer"
                    : "Bientôt disponible";
            }
        });

        text("daily-date", today);
        text("daily-completed", `${completed} / 3 défis terminés`);

        $("daily-progress").value = completed;

        text("home-streak", getStreak());
        text("home-wins", stats.wins);

        text(
            "home-record",
            Math.max(0, ...Object.values(stats.records))
        );
    }

    function updateCountdown() {
        const now = new Date();

        const parts = new Intl.DateTimeFormat("fr-FR", {
            timeZone: CONFIG.timezone,
            hour: "2-digit",
            minute: "2-digit",
            second: "2-digit",
            hourCycle: "h23"
        }).formatToParts(now);

        const values = Object.fromEntries(
            parts.map(part => [part.type, part.value])
        );

        const elapsed =
            Number(values.hour) * 3600 +
            Number(values.minute) * 60 +
            Number(values.second);

        const remaining = 86400 - elapsed;

        const hours = Math.floor(remaining / 3600);
        const minutes = Math.floor((remaining % 3600) / 60);
        const seconds = remaining % 60;

        text(
            "daily-countdown",
            [hours, minutes, seconds]
                .map(value => String(value).padStart(2, "0"))
                .join(":")
        );
    }

    function availableChallenges(item) {
        const modes = [];

        if (item.poster_path) {
            modes.push("poster", "pixel");
        }

        if (item.backdrop_path) {
            modes.push("backdrop");
        }

        if (item.overview) {
            modes.push("synopsis");
        }

        if (item.cast?.length) {
            modes.push("cast");
        }

        if (Number(item.year)) {
            modes.push("year");
        }

        return modes;
    }

    function pickChallenge(item, requested) {
        const available = availableChallenges(item);

        if (requested === "chronology") {
            return "chronology";
        }

        if (available.includes(requested)) {
            return requested;
        }

        return random(available) || "poster";
    }

    function startDaily(category) {
        const date = dateKey();
        const key = dailyKey(category, date);
        const saved = stats.daily[key];

        const item = getDailyItem(category, date);

        if (!item) {
            if (saved?.completed) {
                displayDailyResult(saved);
            }

            return;
        }

        if (saved?.completed) {
            displayDailyResult(saved);
            return;
        }

        stopTimer();

        game = {
            mode: "daily",
            category,
            difficulty: "normal",
            challenge: "poster",
            answerMode: "text",
            date,
            key,
            item,
            round: 1,
            score: 0,
            combo: 0,
            lives: 3,
            maxAttempts: CONFIG.attempts,
            history: saved?.history || [],
            hints: saved?.hints || 0,
            results: [],
            finished: false,
            active: true
        };

        game.challenge = pickChallenge(item, "poster");

        showScreen("cg-game");
        renderRound();
        saveDailyProgress();
    }

    function startFree(settings) {
        stopTimer();

        const pool = getPool(settings.category).filter(item =>
            availableChallenges(item).length > 0
        );

        if (!pool.length) {
            text("error-message", "Aucune œuvre disponible.");
            showScreen("cg-error");
            return;
        }

        lastSettings = { ...settings };

        game = {
            ...settings,
            pool: shuffle(pool),
            used: new Set(),
            round: 0,
            score: 0,
            combo: 0,
            lives: 3,
            maxAttempts:
                DIFFICULTIES[settings.difficulty].attempts,
            results: [],
            deadline: Date.now() + CONFIG.duration * 1000,
            finished: false,
            active: false
        };

        showScreen("cg-game");
        nextRound();

        if (settings.mode === "timed") {
            timer = setInterval(updateTimer, 200);
            updateTimer();
        }
    }

    function nextRound() {
        if (!game || game.finished) return;

        if (
            game.mode === "classic" &&
            game.round >= CONFIG.rounds
        ) {
            finishGame();
            return;
        }

        if (
            game.mode === "survival" &&
            game.lives <= 0
        ) {
            finishGame();
            return;
        }

        if (
            game.mode === "timed" &&
            Date.now() >= game.deadline
        ) {
            finishGame();
            return;
        }

        let available = game.pool.filter(item =>
            !game.used.has(`${item.category}:${item.id}`)
        );

        if (!available.length) {
            game.used.clear();
            available = game.pool;
        }

        game.item = random(available);

        game.used.add(
            `${game.item.category}:${game.item.id}`
        );

        game.round++;
        game.history = [];
        game.hints = 0;
        game.active = true;

        game.currentChallenge = pickChallenge(
            game.item,
            game.challenge
        );

        if (game.currentChallenge === "chronology") {
            prepareChronology();
        }

        renderRound();
    }

    function prepareChronology() {
        const pool = getPool(game.item.category)
            .filter(item => Number(item.year));

        const others = shuffle(pool.filter(item =>
            item.id !== game.item.id &&
            Number(item.year) !== Number(game.item.year)
        ));

        const second = others[0];

        const third = others.find(item =>
            second && Number(item.year) !== Number(second.year)
        );

        if (!second || !third || !Number(game.item.year)) {
            game.currentChallenge = pickChallenge(
                game.item,
                "poster"
            );

            return;
        }

        game.chronology = shuffle([
            game.item,
            second,
            third
        ]);

        game.expectedOrder = [...game.chronology]
            .sort((a, b) => Number(a.year) - Number(b.year))
            .map(item => item.title);
    }

    function currentChallenge() {
        return game.mode === "daily"
            ? game.challenge
            : game.currentChallenge;
    }

    function renderRound() {
        const item = game.item;
        const challenge = currentChallenge();

        text("game-category", CATEGORIES[item.category]);
        text("game-mode", MODES[game.mode]);
        text("round-number", game.round);
        text("challenge-label", CHALLENGES[challenge]);

        $("guess-input").value = "";
        $("guess-input").disabled = false;
        $("submit-guess").disabled = false;
        $("guess-suggestions").hidden = true;
        $("next-round").hidden = true;
        $("guess-feedback").className = "";

        text("guess-feedback", "");

        $("guess-form").hidden = false;
        $("choice-answers").hidden = true;

        $("reveal-hint").disabled = false;
        $("skip-guess").disabled = false;

        renderMetrics();
        renderAttempts();
        renderVisual();
        renderHints();
        renderHistory();

        if (challenge === "chronology") {
            renderChronologyChoices();

        } else if (
            game.answerMode === "choice" ||
            challenge === "year"
        ) {
            renderChoices();
        }
    }

    function renderMetrics() {
        text("game-score", game.score);
        text("game-combo", game.combo);

        $("game-lives").hidden =
            game.mode !== "survival";

        text("game-lives", `${game.lives} vies`);

        $("game-timer").hidden =
            game.mode !== "timed";
    }

    function renderAttempts() {
        const container = $("attempt-indicators");

        container.replaceChildren();

        for (let i = 0; i < game.maxAttempts; i++) {
            const entry = game.history[i];

            const element = createElement(
                "span",
                "",
                entry
                    ? entry.correct
                        ? "correct"
                        : entry.skipped
                            ? "skipped"
                            : "wrong"
                    : ""
            );

            element.setAttribute(
                "aria-label",
                `Tentative ${i + 1}`
            );

            container.append(element);
        }
    }

    function renderVisual(reveal = false) {
        const item = game.item;
        const challenge = currentChallenge();
        const image = $("mystery-image");
        const mysteryText = $("mystery-text");
        const container = $("mystery-visual");

        const progress = Math.min(
            1,
            (game.history.length + game.hints) /
                Math.max(1, game.maxAttempts - 1)
        );

        const difficulty = DIFFICULTIES[game.difficulty];

        const blur = reveal
            ? 0
            : Math.max(0, difficulty.blur * (1 - progress));

        image.hidden = true;
        mysteryText.hidden = true;

        image.style.filter = "";
        image.style.transform = "";
        image.style.imageRendering = "";

        $("mystery-overlay").style.background = "transparent";

        container.classList.toggle(
            "is-landscape",
            challenge === "backdrop"
        );

        if (reveal) {
            image.src = imageUrl(item.poster_path);
            image.hidden = !item.poster_path;

            if (!item.poster_path) {
                mysteryText.hidden = false;
                mysteryText.textContent = item.title;
            }

        } else if (challenge === "synopsis") {
            mysteryText.hidden = false;
            mysteryText.textContent = redactTitle(
                item.overview,
                item
            );

        } else if (challenge === "cast") {
            mysteryText.hidden = false;

            mysteryText.textContent = item.cast
                .slice(0, Math.min(5, 2 + game.history.length))
                .join(" · ");

        } else if (challenge === "year") {
            mysteryText.hidden = false;
            mysteryText.textContent = item.title;

        } else if (challenge === "chronology") {
            mysteryText.hidden = false;

            mysteryText.textContent = game.chronology
                .map(item => item.title)
                .join(" • ");

        } else {
            const path = challenge === "backdrop"
                ? item.backdrop_path
                : item.poster_path;

            image.hidden = false;

            if (challenge === "pixel") {
                image.src = path
                    ? `https://image.tmdb.org/t/p/w92${path}`
                    : "";

                image.style.imageRendering = "pixelated";
                image.style.filter = `blur(${blur / 3}px)`;

            } else {
                image.src = imageUrl(path);
                image.style.filter = `blur(${blur}px)`;
            }

            image.style.transform = "scale(1.05)";
        }

        text(
            "challenge-instruction",
            challenge === "year"
                ? "Retrouve son année de sortie."
                : challenge === "chronology"
                    ? "Classe les œuvres de la plus ancienne à la plus récente."
                    : "Les indices rendent le défi progressivement plus facile."
        );

        const bar = $("reveal-progress");
        bar.replaceChildren();

        for (let i = 0; i < 6; i++) {
            bar.append(
                createElement(
                    "span",
                    "",
                    reveal || i / 5 <= progress
                        ? "active"
                        : ""
                )
            );
        }
    }

    function redactTitle(value, item) {
        let result = String(value || "");

        aliases(item)
            .filter(title => title.length >= 4)
            .forEach(title => {
                const escaped = title.replace(
                    /[.*+?^${}()|[\]\\]/g,
                    "\\$&"
                );

                result = result.replace(
                    new RegExp(escaped, "gi"),
                    "████"
                );
            });

        return result;
    }

    function hintList() {
        const item = game.item;

        return [
            item.genres?.length
                ? `Genre : ${item.genres.join(", ")}`
                : null,

            currentChallenge() !== "year" && item.year
                ? `Année : ${item.year}`
                : null,

            item.country
                ? `Pays : ${item.country}`
                : null,

            item.cast?.length
                ? `Casting : ${item.cast.slice(0, 2).join(", ")}`
                : null,

            item.overview
                ? `Synopsis : ${redactTitle(item.overview, item)}`
                : null
        ].filter(Boolean);
    }

    function renderHints() {
        const container = $("revealed-hints");
        const hints = hintList();

        container.replaceChildren();

        hints.slice(0, game.hints).forEach(hint => {
            container.append(createElement("div", hint));
        });

        $("reveal-hint").disabled =
            !game.active ||
            game.hints >= hints.length;
    }

    function revealHint() {
        if (!game?.active) return;

        if (game.hints >= hintList().length) return;

        game.hints++;

        renderHints();
        renderVisual();

        if (game.mode === "daily") {
            saveDailyProgress();
        }
    }

    function renderHistory() {
        const container = $("guess-history");

        container.replaceChildren();

        game.history.forEach(entry => {
            const prefix = entry.correct
                ? "✓"
                : entry.skipped
                    ? "—"
                    : "✗";

            container.append(
                createElement(
                    "div",
                    `${prefix} ${entry.value}`,
                    entry.correct ? "correct" : "wrong"
                )
            );
        });
    }

    function renderSuggestions() {
        const input = $("guess-input");
        const container = $("guess-suggestions");

        container.replaceChildren();

        if (!game?.active) {
            container.hidden = true;
            return;
        }

        const query = normalize(input.value);

        if (query.length < 2) {
            container.hidden = true;
            return;
        }

        const matches = getPool(game.item.category)
            .filter(item =>
                aliases(item).some(title =>
                    normalize(title).includes(query)
                )
            )
            .sort((a, b) =>
                a.title.localeCompare(b.title, "fr")
            )
            .slice(0, 8);

        matches.forEach(item => {
            const button = createElement(
                "button",
                `${item.title}${item.year ? ` (${item.year})` : ""}`
            );

            button.type = "button";
            button.setAttribute("role", "option");

            button.addEventListener("click", () => {
                input.value = item.title;
                container.hidden = true;
                input.focus();
            });

            container.append(button);
        });

        container.hidden = !matches.length;
    }

    function renderChoices() {
        const container = $("choice-answers");
        const item = game.item;

        $("guess-form").hidden = true;
        container.hidden = false;
        container.replaceChildren();

        let options;

        if (currentChallenge() === "year") {
            const year = Number(item.year);

            options = shuffle([
                year,
                year - 2,
                year + 3,
                year - 5
            ]).map(String);

        } else {
            const others = shuffle(
                getPool(item.category).filter(other =>
                    other.id !== item.id &&
                    !matchesTitle(other.title, item)
                )
            );

            const titles = [...new Set(
                others.map(other => other.title)
            )].slice(0, 3);

            options = shuffle([item.title, ...titles]);
        }

        options.forEach(value => {
            const button = createElement("button", value);

            button.type = "button";

            button.addEventListener("click", () => {
                submitGuess(value);
                button.disabled = true;
            });

            container.append(button);
        });
    }

    function renderChronologyChoices() {
        const container = $("choice-answers");

        $("guess-form").hidden = true;
        container.hidden = false;
        container.replaceChildren();

        let selected = [];

        game.chronology.forEach(item => {
            const button = createElement("button", item.title);

            button.type = "button";

            button.addEventListener("click", () => {
                if (!game.active) return;

                selected.push(item.title);
                button.disabled = true;

                button.textContent =
                    `${selected.length}. ${item.title}`;

                if (selected.length === 3) {
                    const correct = selected.every(
                        (title, index) =>
                            title === game.expectedOrder[index]
                    );

                    submitGuess(
                        selected.join(" → "),
                        false,
                        correct
                    );

                    if (game.active) {
                        renderChronologyChoices();
                    }
                }
            });

            container.append(button);
        });
    }

    function submitGuess(
        value,
        skipped = false,
        forcedCorrect = null
    ) {
        if (!game?.active || game.finished) return;

        if (!skipped && !String(value).trim()) return;

        let correct = false;

        if (!skipped) {
            if (forcedCorrect !== null) {
                correct = forcedCorrect;

            } else if (currentChallenge() === "year") {
                correct = Number(value) === Number(game.item.year);

            } else {
                correct = matchesTitle(value, game.item);
            }
        }

        game.history.push({
            value: skipped ? "Tentative passée" : String(value),
            correct,
            skipped
        });

        $("guess-input").value = "";
        $("guess-suggestions").hidden = true;

        renderAttempts();
        renderHistory();

        if (correct) {
            finishRound(true);
            return;
        }

        if (game.history.length >= game.maxAttempts) {
            finishRound(false);
            return;
        }

        feedback(
            skipped
                ? "Tentative passée. Un indice est débloqué."
                : "Ce n'est pas la bonne réponse.",
            skipped ? "info" : "wrong"
        );

        if (game.hints < hintList().length) {
            game.hints++;
        }

        renderHints();
        renderVisual();

        if (game.mode === "daily") {
            saveDailyProgress();
        }
    }

    function feedback(message, type) {
        const element = $("guess-feedback");

        element.textContent = message;
        element.className = type;
    }

    function finishRound(won) {
        if (!game?.active) return;

        game.active = false;

        const attempts = game.history.length;

        let points = 0;

        if (won) {
            game.combo++;

            const base = Math.max(
                10,
                100 -
                    (attempts - 1) * 15 -
                    game.hints * 8
            );

            const multiplier = game.mode === "daily"
                ? 1
                : DIFFICULTIES[game.difficulty].multiplier;

            points = Math.round(
                base * multiplier +
                Math.max(0, game.combo - 1) * 5
            );

            game.score += points;

            stats.wins++;
            stats.categories[game.item.category].wins++;

            if (attempts === 1 && game.hints === 0) {
                stats.perfect++;
            }

        } else {
            game.combo = 0;

            if (game.mode === "survival") {
                game.lives--;
            }
        }

        stats.played++;
        stats.categories[game.item.category].played++;

        const result = {
            id: game.item.id,
            category: game.item.category,
            title: game.item.title,
            poster: game.item.poster_path,
            won,
            attempts,
            hints: game.hints,
            points,
            history: [...game.history]
        };

        game.results.push(result);

        renderMetrics();
        renderVisual(true);

        feedback(
            won
                ? `Bonne réponse : ${game.item.title} · +${points} pts`
                : `La réponse était : ${game.item.title}`,
            won ? "correct" : "wrong"
        );

        $("guess-input").disabled = true;
        $("submit-guess").disabled = true;
        $("reveal-hint").disabled = true;
        $("skip-guess").disabled = true;

        $("choice-answers")
            .querySelectorAll("button")
            .forEach(button => button.disabled = true);

        if (game.mode === "daily") {
            stats.daily[game.key] = {
                ...result,
                date: game.date,
                completed: true
            };

            game.finished = true;
        }

        saveStorage();

        $("next-round").hidden = false;

        $("next-round").textContent =
            game.mode === "daily" ||
            (game.mode === "classic" &&
                game.round >= CONFIG.rounds) ||
            (game.mode === "survival" &&
                game.lives <= 0)
                ? "Voir mon résultat"
                : "Manche suivante";
    }

    function saveDailyProgress() {
        if (!game || game.mode !== "daily") return;

        stats.daily[game.key] = {
            date: game.date,
            id: game.item.id,
            category: game.category,
            completed: false,
            history: [...game.history],
            hints: game.hints
        };

        saveStorage();
    }

    function stopTimer() {
        clearInterval(timer);
        timer = null;
    }

    function updateTimer() {
        if (!game || game.mode !== "timed") return;

        const seconds = Math.max(
            0,
            Math.ceil((game.deadline - Date.now()) / 1000)
        );

        text("game-timer", `${seconds}s`);

        $("game-timer").classList.toggle(
            "is-urgent",
            seconds <= 10
        );

        if (seconds === 0) {
            finishGame();
        }
    }

    function finishGame() {
        if (!game) return;

        stopTimer();

        game.active = false;
        game.finished = true;

        const key = [
            game.mode,
            game.category,
            game.difficulty,
            game.challenge,
            game.answerMode
        ].join(":");

        stats.records[key] = Math.max(
            stats.records[key] || 0,
            game.score
        );

        saveStorage();

        const wins = game.results.filter(
            result => result.won
        ).length;

        text("result-title", "Partie terminée");
        text("result-score", `${game.score} pts`);

        text(
            "result-description",
            `${wins} œuvre(s) trouvée(s) sur ${game.results.length}.`
        );

        text(
            "result-details",
            `Record personnel : ${stats.records[key]} points`
        );

        $("result-poster").hidden = true;
        $("play-again").hidden = false;

        renderResultGrid(game.results.map(result => ({
            correct: result.won
        })));

        $("share-result").dataset.message =
            `CinéGuess — ${MODES[game.mode]}\n` +
            `${game.score} points · ${wins} bonnes réponses\n` +
            location.href.split("#")[0];

        showScreen("cg-results");
    }

    function displayDailyResult(result) {
        stopTimer();

        text(
            "result-title",
            result.won ? "Défi réussi !" : "Défi terminé"
        );

        text("result-description", result.title);
        text("result-score", `${result.points || 0} pts`);

        text(
            "result-details",
            result.won
                ? `Trouvé en ${result.attempts}/6 tentatives`
                : "Rendez-vous demain pour un nouveau défi."
        );

        $("result-poster").hidden = !result.poster;

        if (result.poster) {
            $("result-poster").src = imageUrl(result.poster);
        }

        $("play-again").hidden = true;

        renderResultGrid(result.history || []);

        const squares = (result.history || [])
            .map(entry => entry.correct ? "🟩" : "🟥")
            .join("");

        $("share-result").dataset.message =
            `CinéGuess — ${CATEGORIES[result.category]}\n` +
            `${result.date} · ${result.won ? result.attempts : "X"}/6\n` +
            `${squares}\n` +
            location.href.split("#")[0];

        showScreen("cg-results");
    }

    function renderResultGrid(results) {
        const container = $("result-grid");

        container.replaceChildren();

        results.forEach(result => {
            container.append(
                createElement(
                    "span",
                    "",
                    result.correct ? "correct" : "wrong"
                )
            );
        });
    }

    async function shareResult() {
        const message = $("share-result").dataset.message;

        if (!message) return;

        try {
            if (navigator.share) {
                await navigator.share({
                    title: "CinéGuess",
                    text: message
                });

            } else {
                await navigator.clipboard.writeText(message);

                text("share-result", "Résultat copié !");

                setTimeout(() => {
                    text("share-result", "Partager mon résultat");
                }, 2000);
            }

        } catch (error) {
            if (error.name !== "AbortError") {
                window.prompt("Copie ton résultat :", message);
            }
        }
    }

    function renderStats() {
        const summary = $("stats-summary");
        summary.replaceChildren();

        [
            `Œuvres trouvées : ${stats.wins}`,
            `Manches terminées : ${stats.played}`,
            `Série quotidienne : ${getStreak()} jour(s)`,
            `Réussite : ${
                stats.played
                    ? Math.round(stats.wins / stats.played * 100)
                    : 0
            } %`
        ].forEach(value => {
            summary.append(createElement("div", value));
        });

        const categories = $("category-stats");
        categories.replaceChildren();

        Object.entries(stats.categories).forEach(([key, value]) => {
            categories.append(
                createElement(
                    "div",
                    `${CATEGORIES[key]} : ${value.wins}/${value.played}`
                )
            );
        });

        const records = $("personal-records");
        records.replaceChildren();

        Object.entries(stats.records)
            .sort((a, b) => b[1] - a[1])
            .slice(0, 15)
            .forEach(([key, score]) => {
                const [mode, category, difficulty, challenge] =
                    key.split(":");

                records.append(
                    createElement(
                        "div",
                        `${MODES[mode]} · ${CATEGORIES[category]} · ` +
                        `${difficulty} · ${CHALLENGES[challenge] || challenge}` +
                        ` : ${score} pts`
                    )
                );
            });

        if (!records.children.length) {
            records.append(
                createElement("div", "Aucun record enregistré.")
            );
        }

        const tripleCrown = Object.entries(stats.daily)
            .some(([key, result]) => {
                if (!result.won) return false;

                const date = key.slice(0, 10);

                return ["movie", "tv", "anime"].every(category =>
                    stats.daily[dailyKey(category, date)]?.won
                );
            });

        const achievements = [
            ["Premier clap", "Trouver une œuvre", stats.wins >= 1],
            ["Œil de lynx", "Réussir sans indice", stats.perfect >= 1],
            ["Cinéphile", "Trouver 100 films", stats.categories.movie.wins >= 100],
            ["Sérivore", "Trouver 50 séries", stats.categories.tv.wins >= 50],
            ["Otaku", "Trouver 50 animés", stats.categories.anime.wins >= 50],
            ["Fidèle", "Jouer 7 jours de suite", getStreak() >= 7],
            ["Triple couronne", "Réussir les trois défis du jour", tripleCrown],
            ["Légende", "Trouver 500 œuvres", stats.wins >= 500]
        ];

        const achievementGrid = $("achievements-grid");
        achievementGrid.replaceChildren();

        achievements.forEach(([name, description, unlocked]) => {
            const card = createElement(
                "div",
                "",
                unlocked ? "unlocked" : "locked"
            );

            card.append(
                createElement("strong", `${unlocked ? "✓" : "○"} ${name}`),
                createElement("p", description)
            );

            achievementGrid.append(card);
        });

        const history = $("daily-history");
        history.replaceChildren();

        Object.entries(stats.daily)
            .filter(([, result]) => result.completed)
            .sort((a, b) => b[0].localeCompare(a[0]))
            .slice(0, 30)
            .forEach(([key, result]) => {
                history.append(
                    createElement(
                        "div",
                        `${key.slice(0, 10)} · ` +
                        `${CATEGORIES[result.category]} · ` +
                        `${result.won ? "Réussi" : "Échec"}`
                    )
                );
            });
    }

    function goHome() {
        stopTimer();

        if (game?.active && game.mode !== "daily") {
            if (!confirm("Abandonner la partie en cours ?")) {
                if (game.mode === "timed") {
                    timer = setInterval(updateTimer, 200);
                }

                return;
            }
        }

        game = null;

        renderHome();
        showScreen("cg-home");
    }

    function bindEvents() {
        document.querySelectorAll('[data-action="daily"]')
            .forEach(button => {
                button.addEventListener("click", () => {
                    startDaily(button.dataset.category);
                });
            });

        document.querySelectorAll("[data-mode]")
            .forEach(button => {
                button.addEventListener("click", () => {
                    pendingMode = button.dataset.mode;
                    $("settings-dialog").showModal();
                });
            });

        $("settings-form").addEventListener("submit", event => {
            event.preventDefault();

            $("settings-dialog").close();

            startFree({
                mode: pendingMode,
                category: $("category-select").value,
                challenge: $("challenge-select").value,
                difficulty: $("difficulty-select").value,
                answerMode: $("answer-select").value
            });
        });

        $("close-settings").addEventListener("click", () => {
            $("settings-dialog").close();
        });

        $("guess-form").addEventListener("submit", event => {
            event.preventDefault();
            submitGuess($("guess-input").value);
        });

        $("guess-input").addEventListener(
            "input",
            renderSuggestions
        );

        $("guess-input").addEventListener("keydown", event => {
            if (event.key === "Escape") {
                $("guess-suggestions").hidden = true;
            }

            if (event.key === "ArrowDown") {
                const first = $("guess-suggestions")
                    .querySelector("button");

                if (first && !$("guess-suggestions").hidden) {
                    event.preventDefault();
                    first.focus();
                }
            }
        });

        document.addEventListener("click", event => {
            if (!event.target.closest(".cg-search-wrapper")) {
                $("guess-suggestions").hidden = true;
            }
        });

        $("reveal-hint").addEventListener("click", revealHint);

        $("skip-guess").addEventListener("click", () => {
            submitGuess("", true);
        });

        $("next-round").addEventListener("click", () => {
            if (!game) return;

            if (game.mode === "daily") {
                displayDailyResult(stats.daily[game.key]);
            } else {
                nextRound();
            }
        });

        $("leave-game").addEventListener("click", goHome);
        $("back-home").addEventListener("click", goHome);

        $("play-again").addEventListener("click", () => {
            if (lastSettings) {
                startFree(lastSettings);
            } else {
                goHome();
            }
        });

        $("share-result").addEventListener("click", shareResult);

        $("open-stats").addEventListener("click", () => {
            renderStats();
            $("stats-dialog").showModal();
        });

        $("close-stats").addEventListener("click", () => {
            $("stats-dialog").close();
        });

        $("retry-loading").addEventListener("click", loadDatabase);

        $("mystery-image").addEventListener("error", () => {
            $("mystery-image").hidden = true;
            $("mystery-text").hidden = false;

            text(
                "mystery-text",
                "Image indisponible. Utilise les indices."
            );
        });
    }

    function init() {
        if (!$("cineguess")) return;

        bindEvents();
        updateCountdown();

        let currentDate = dateKey();

        setInterval(() => {
            updateCountdown();

            if (dateKey() !== currentDate) {
                currentDate = dateKey();
                loadDatabase();
            }
        }, 1000);

        loadDatabase();
    }

    if (document.readyState === "loading") {
        document.addEventListener("DOMContentLoaded", init);
    } else {
        init();
    }

})();
