(() => {
    const LANGS = ["en", "ja", "zh-CN", "zh-TW", "ko", "de", "fr", "es", "pt-BR"];
    const THEMES = ["light", "dark", "system"];
    const STILL = {
        "same-account": "dialog",
        resume: "prompt",
        "side-by-side": "end",
        chooser: "named",
    };

    class Cancelled extends Error {
        constructor() {
            super("cancelled");
            this.name = "Cancelled";
        }
    }

    const q = new URLSearchParams(location.search);
    const scene = q.get("scene");
    const lang = LANGS.includes(q.get("lang")) ? q.get("lang") : "en";
    let themePreference = THEMES.includes(q.get("theme")) ? q.get("theme") : "system";
    const speedQuery = Number(q.get("speed"));
    const speed = Number.isFinite(speedQuery) && speedQuery >= 1 ? speedQuery : 1;
    const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;

    const html = document.documentElement;
    const root = document.getElementById("scene-root");
    const stage = document.getElementById("stage");
    const toggle = document.getElementById("scene-toggle");
    const schemeQuery = matchMedia("(prefers-color-scheme: dark)");

    if (reduced) {
        html.classList.add("reduced-motion");
    }
    html.lang = lang;
    html.dataset.sceneState = "loading";

    const systemTheme = () => (schemeQuery.matches ? "dark" : "light");
    let theme = themePreference === "system" ? systemTheme() : themePreference;
    html.dataset.theme = theme;

    let state = "loading";
    let strings = null;
    let actors = null;
    let currentToken = null;
    let currentCtx = null;
    let inView = false;
    let visible = document.visibilityState === "visible";
    let running = false;
    let elapsed = 0;
    let since = 0;
    let timer = null;
    const waiters = new Set();

    window.arwScene = {
        scene,
        lang,
        cycles: 0,
        milestones: [],
        texts: {},
        error: null,
        play,
        pause,
    };

    const setScale = () => {
        root.style.setProperty("--scene-scale", String(root.clientWidth / 1120));
    };
    setScale();
    new ResizeObserver(setScale).observe(root);

    new IntersectionObserver((entries) => {
        const last = entries[entries.length - 1];
        inView = last.isIntersecting && last.intersectionRatio >= 0.5;
        updateClock();
    }, { threshold: 0.5 }).observe(root);

    document.addEventListener("visibilitychange", () => {
        visible = document.visibilityState === "visible";
        updateClock();
    });

    toggle.addEventListener("click", () => {
        if (state === "playing") {
            pause();
        } else {
            play();
        }
    });

    schemeQuery.addEventListener("change", () => {
        if (themePreference !== "system") {
            return;
        }
        theme = systemTheme();
        html.dataset.theme = theme;
        if (currentCtx) {
            currentCtx.theme = theme;
        }
    });

    window.addEventListener("message", (event) => {
        if (event.source !== window.parent) {
            return;
        }
        const data = event.data;
        if (!data || data.source !== "arw-demo-host" || !THEMES.includes(data.theme)) {
            return;
        }
        themePreference = data.theme;
        theme = themePreference === "system" ? systemTheme() : themePreference;
        html.dataset.theme = theme;
        if (currentCtx) {
            currentCtx.theme = theme;
            currentCtx.themePreference = themePreference;
        }
        for (const frame of stage.querySelectorAll("iframe")) {
            if (frame.contentWindow) {
                frame.contentWindow.postMessage(data, "*");
            }
        }
    });

    stage.addEventListener("load", (event) => {
        const frame = event.target;
        if (!(frame instanceof HTMLIFrameElement) || !frame.hasAttribute("src")) {
            return;
        }
        const src = new URL(frame.getAttribute("src"), location.href);
        if (src.searchParams.get("theme") === themePreference) {
            return;
        }
        if (frame.contentWindow) {
            frame.contentWindow.postMessage({ source: "arw-demo-host", theme: themePreference }, "*");
        }
    }, true);

    function now() {
        return elapsed + (running ? performance.now() - since : 0);
    }

    function updateClock() {
        const next = state === "playing" && visible && inView;
        if (next !== running) {
            if (running) {
                elapsed += performance.now() - since;
            } else {
                since = performance.now();
            }
            running = next;
        }
        schedule();
    }

    function schedule() {
        clearTimeout(timer);
        timer = null;
        if (!running || waiters.size === 0) {
            return;
        }
        let due = Infinity;
        for (const w of waiters) {
            due = Math.min(due, w.due);
        }
        timer = setTimeout(fire, Math.max(0, due - now()));
    }

    function fire() {
        timer = null;
        const t = now();
        for (const w of [...waiters]) {
            if (w.due <= t) {
                waiters.delete(w);
                w.token.waiters.delete(w);
                w.resolve();
            }
        }
        schedule();
    }

    function setState(next) {
        state = next;
        html.dataset.sceneState = next;
        const action = next === "playing" ? "pause" : "play";
        toggle.dataset.action = action;
        if (strings) {
            toggle.setAttribute("aria-label", strings[action]);
            toggle.title = strings[action];
        }
        updateClock();
    }

    function makeCtx({ instant, reduced: reducedRun }) {
        const token = {
            cancelled: false,
            waiters: new Set(),
            polls: new Set(),
            pending: new Set(),
            cancel() {
                if (token.cancelled) {
                    return;
                }
                token.cancelled = true;
                for (const w of token.waiters) {
                    waiters.delete(w);
                    w.reject(new Cancelled());
                }
                token.waiters.clear();
                for (const poll of [...token.polls]) {
                    poll.reject(new Cancelled());
                }
                for (const reject of token.pending) {
                    reject(new Cancelled());
                }
                token.pending.clear();
                schedule();
            },
        };

        const ctx = {
            scene,
            lang,
            theme,
            themePreference,
            speed,
            instant,
            reduced: reducedRun,
            wait(ms) {
                if (token.cancelled) {
                    return Promise.reject(new Cancelled());
                }
                if (instant) {
                    return Promise.resolve();
                }
                return new Promise((resolve, reject) => {
                    const w = { due: now() + ms / speed, resolve, reject, token };
                    waiters.add(w);
                    token.waiters.add(w);
                    schedule();
                });
            },
            until(pred, label, timeoutMs = 10000) {
                if (token.cancelled) {
                    return Promise.reject(new Cancelled());
                }
                return new Promise((resolve, reject) => {
                    let interval = null;
                    let timeout = null;
                    const stop = () => {
                        clearInterval(interval);
                        clearTimeout(timeout);
                        token.polls.delete(poll);
                    };
                    const fail = (e) => {
                        stop();
                        reject(e);
                    };
                    const poll = { reject: fail };
                    const check = () => {
                        let value;
                        try {
                            value = pred();
                        } catch (e) {
                            fail(e);
                            return;
                        }
                        if (value) {
                            stop();
                            resolve(value);
                        }
                    };
                    token.polls.add(poll);
                    interval = setInterval(check, 50);
                    timeout = setTimeout(() => fail(new Error("timeout: " + label)), timeoutMs);
                    check();
                });
            },
            milestone(name) {
                if (token.cancelled) {
                    return Promise.reject(new Cancelled());
                }
                arwScene.milestones.push(name);
                if (instant && name === STILL[scene]) {
                    setState("still");
                    return new Promise((_resolve, reject) => {
                        token.pending.add(reject);
                    });
                }
                return Promise.resolve();
            },
            note(key, text) {
                if (token.cancelled) {
                    throw new Cancelled();
                }
                arwScene.texts[key] = text;
            },
            Cancelled,
        };

        currentToken = token;
        currentCtx = ctx;
        return ctx;
    }

    function fail(e) {
        if (e instanceof Cancelled) {
            return;
        }
        if (currentToken) {
            currentToken.cancel();
        }
        arwScene.error = String((e && e.message) || e);
        setState("error");
    }

    async function loop() {
        try {
            for (;;) {
                const ctx = makeCtx({ instant: false, reduced: false });
                await actors.reset(ctx);
                if (state === "loading") {
                    setState("playing");
                }
                arwScene.milestones = [];
                await actors.run(ctx);
                arwScene.cycles += 1;
                await ctx.wait(3000);
            }
        } catch (e) {
            fail(e);
        }
    }

    async function fastForward() {
        try {
            const ctx = makeCtx({ instant: true, reduced: true });
            await actors.reset(ctx);
            setState("playing");
            arwScene.milestones = [];
            await actors.run(ctx);
        } catch (e) {
            fail(e);
        }
    }

    async function play() {
        if (state === "paused") {
            setState("playing");
            return;
        }
        if (state !== "still" && !(state === "ended" && reduced)) {
            return;
        }
        currentToken.cancel();
        setState("playing");
        await new Promise((resolve) => setTimeout(resolve, 0));
        try {
            const ctx = makeCtx({ instant: false, reduced: true });
            await actors.reset(ctx);
            arwScene.milestones = [];
            await actors.run(ctx);
            arwScene.cycles += 1;
            setState("ended");
        } catch (e) {
            fail(e);
        }
    }

    function pause() {
        if (state === "playing") {
            setState("paused");
        }
    }

    async function loadStrings() {
        let json;
        try {
            const res = await fetch("./scene-strings.json");
            if (!res.ok) {
                throw new Error(String(res.status));
            }
            json = await res.json();
        } catch (e) {
            throw new Error("strings: " + ((e && e.message) || e));
        }
        return json[lang] || json.en;
    }

    async function start() {
        try {
            strings = await loadStrings();
            if (!Object.hasOwn(STILL, scene)) {
                throw new Error("unknown scene: " + scene);
            }
            const candidate = window.arwSceneActors;
            if (!candidate || typeof candidate.reset !== "function" || typeof candidate.run !== "function") {
                throw new Error("missing window.arwSceneActors");
            }
            actors = candidate;
            if (reduced) {
                fastForward();
            } else {
                loop();
            }
        } catch (e) {
            fail(e);
        }
    }

    start();
})();
