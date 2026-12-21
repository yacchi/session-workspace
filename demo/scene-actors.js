(() => {
    const BEAT = 800;
    const GLIDE = 500;
    const FADE = 250;
    const KEY = 150;
    const READ = 1600;
    const RESUMING = 1500;
    const GROUPS = {
        dev: { title: "dev", color: "orange" },
        prod: { title: "prod", color: "red" },
    };

    const stage = document.getElementById("stage");
    const tabstrip = document.getElementById("tabstrip");
    const viewport = document.getElementById("viewport");
    const action = document.getElementById("action");
    const popupSlot = document.getElementById("popup-slot");
    const popup = document.getElementById("popup");
    const pointer = document.getElementById("pointer");

    let profilesByName = null;
    let fixtureError = null;
    let switched = null;

    fetch("./fixtures/popup.json")
        .then((response) => {
            if (!response.ok) {
                throw new Error("fixtures/popup.json: " + response.status);
            }
            return response.json();
        })
        .then((json) => {
            profilesByName = json.messages.GET_ACTIVE_CONFIGURATION.response.active.graph.profilesByName;
        })
        .catch((error) => {
            fixtureError = error;
        });

    const colour = (name) => profilesByName[name].color.replace("#", "");

    const popupUrl = (ctx) => "./popup.html?" + new URLSearchParams({
        lang: ctx.lang,
        theme: ctx.themePreference,
        sessions: "dev-admin",
    });

    const consoleUrl = (ctx, name, expired) => {
        const query = new URLSearchParams({
            color: colour(name),
            lang: ctx.lang,
            theme: ctx.themePreference,
        });
        if (expired) {
            query.set("expired", "1");
        }
        return "./console.html?" + query;
    };

    const loaded = new WeakSet();
    popup.addEventListener("load", () => loaded.add(popup));

    const navigate = (frame, url) => {
        loaded.delete(frame);
        frame.src = url;
    };

    window.addEventListener("message", (event) => {
        if (event.source === popup.contentWindow && event.data?.source === "arw-demo" && event.data.type === "switch") {
            switched = event.data.profile;
        }
    });

    const group = (id) => {
        const existing = tabstrip.querySelector(`.tab-group[data-group="${id}"]`);
        if (existing) {
            return existing;
        }
        const element = document.createElement("div");
        element.className = "tab-group";
        element.dataset.group = id;
        element.dataset.color = GROUPS[id].color;
        const chip = document.createElement("div");
        chip.className = "tab-group-chip";
        chip.textContent = GROUPS[id].title;
        element.append(chip);
        tabstrip.append(element);
        return element;
    };

    const addTab = (id, name) => {
        const tab = document.createElement("div");
        tab.className = "tab";
        tab.dataset.profile = name;
        const favicon = document.createElement("div");
        favicon.className = "tab-favicon";
        const title = document.createElement("div");
        title.className = "tab-title";
        tab.append(favicon, title);
        group(id).append(tab);
    };

    const addFrame = (ctx, name, expired) => {
        const frame = document.createElement("iframe");
        frame.className = "console-frame";
        frame.dataset.profile = name;
        frame.setAttribute("tabindex", "-1");
        frame.setAttribute("title", "");
        frame.addEventListener("load", () => loaded.add(frame));
        navigate(frame, consoleUrl(ctx, name, expired));
        viewport.append(frame);
        return frame;
    };

    const select = (name) => {
        for (const element of tabstrip.querySelectorAll(".tab")) {
            element.classList.toggle("active", element.dataset.profile === name);
        }
        for (const element of viewport.querySelectorAll(".console-frame")) {
            element.classList.toggle("active", element.dataset.profile === name);
        }
    };

    const openTab = async (ctx, id, name) => {
        const frame = addFrame(ctx, name, false);
        await ctx.until(() => loaded.has(frame), "console " + name);
        addTab(id, name);
        select(name);
    };

    const place = (x, y) => {
        pointer.style.setProperty("--x", x + "px");
        pointer.style.setProperty("--y", y + "px");
    };

    const centre = (element) => {
        const s = stage.getBoundingClientRect();
        const scale = s.width / 1120 || 1;
        const r = element.getBoundingClientRect();
        if (element.ownerDocument === document) {
            return {
                x: (r.left + r.width / 2 - s.left) / scale,
                y: (r.top + r.height / 2 - s.top) / scale,
            };
        }
        const frame = element.ownerDocument.defaultView.frameElement;
        const f = frame.getBoundingClientRect();
        return {
            x: (f.left - s.left) / scale + frame.clientLeft + r.left + r.width / 2,
            y: (f.top - s.top) / scale + frame.clientTop + r.top + r.height / 2,
        };
    };

    const press = async (ctx, locate, label) => {
        await ctx.until(locate, label);
        const point = centre(locate());
        place(point.x, point.y);
        pointer.classList.remove("hidden");
        await ctx.wait(GLIDE);
        await ctx.until(locate, label);
        pointer.classList.remove("press");
        void pointer.offsetWidth;
        pointer.classList.add("press");
        return locate();
    };

    const doc = () => popup.contentDocument;

    const row = (name) => {
        const rows = doc()?.querySelectorAll(`button.profile[data-profile-name="${name}"]`) ?? [];
        for (const element of rows) {
            if (element.getClientRects().length > 0) {
                return element;
            }
        }
        return null;
    };

    const type = async (ctx, text) => {
        await ctx.until(() => doc()?.querySelector("#search"), "search");
        const search = doc().querySelector("#search");
        for (const ch of text) {
            search.value += ch;
            search.dispatchEvent(new popup.contentWindow.Event("input", { bubbles: true }));
            await ctx.wait(KEY);
        }
    };

    const reset = async (ctx) => {
        await ctx.until(() => {
            if (fixtureError) {
                throw fixtureError;
            }
            return profilesByName;
        }, "fixtures/popup.json");
        popupSlot.classList.remove("open");
        pointer.classList.remove("press");
        pointer.classList.add("hidden");
        place(560, 388);
        switched = null;
        tabstrip.replaceChildren();
        viewport.replaceChildren();
        if (ctx.scene === "chooser") {
            const tab = document.createElement("div");
            tab.className = "tab active";
            tab.dataset.profile = "chooser";
            const favicon = document.createElement("div");
            favicon.className = "tab-favicon";
            const title = document.createElement("div");
            title.className = "tab-title";
            tab.append(favicon, title);
            tabstrip.append(tab);
            const frame = document.createElement("iframe");
            frame.className = "console-frame active";
            frame.dataset.profile = "chooser";
            frame.setAttribute("tabindex", "-1");
            frame.setAttribute("title", "");
            frame.addEventListener("load", () => loaded.add(frame));
            navigate(frame, "./chooser.html?" + new URLSearchParams({ theme: ctx.themePreference }));
            viewport.append(frame);
            await ctx.until(() => loaded.has(frame) && frame.contentWindow.arwChooser, "chooser");
            return;
        }
        addTab("dev", "dev-admin");
        const frame = addFrame(ctx, "dev-admin", ctx.scene === "resume");
        select("dev-admin");
        navigate(popup, popupUrl(ctx));
        await ctx.until(() => loaded.has(frame), "console dev-admin");
        await ctx.until(() => loaded.has(popup) && doc()?.querySelector("button.profile"), "popup rows");
    };

    const openPopup = async (ctx) => {
        await press(ctx, () => action, "action");
        popupSlot.classList.add("open");
        await ctx.wait(FADE);
    };

    const closePopup = async (ctx) => {
        popupSlot.classList.remove("open");
        await ctx.wait(FADE);
    };

    const sameAccount = async (ctx) => {
        await ctx.wait(BEAT);
        await openPopup(ctx);
        await ctx.milestone("popup-open");
        await type(ctx, "dev");
        await ctx.milestone("typed:dev");
        const devRow = await press(ctx, () => row("dev-developer"), "row dev-developer");
        devRow.click();
        await ctx.milestone("pressed:dev-developer");
        const dialogTitle = () => (doc()?.querySelector("#same-account-dialog")?.open
            ? doc().querySelector("#same-account-title")?.textContent.trim()
            : "");
        await ctx.until(() => dialogTitle(), "same-account dialog");
        await ctx.note("dialogTitle", dialogTitle());
        await ctx.milestone("dialog");
        await ctx.wait(READ);
        const add = await press(ctx, () => doc()?.querySelector("#same-account-add"), "same-account-add");
        switched = null;
        add.click();
        await ctx.milestone("chose:add");
        await ctx.until(() => switched === "dev-developer", "switch dev-developer");
        await ctx.milestone("switch:dev-developer");
        await closePopup(ctx);
        await openTab(ctx, "dev", "dev-developer");
        await ctx.milestone("tab:dev-developer");
        await ctx.milestone("end");
    };

    const sideBySide = async (ctx) => {
        await ctx.wait(BEAT);
        await openPopup(ctx);
        await ctx.milestone("popup-open");
        await type(ctx, "prod");
        await ctx.milestone("typed:prod");
        const prodRow = await press(ctx, () => row("prod-admin"), "row prod-admin");
        switched = null;
        prodRow.click();
        await ctx.milestone("pressed:prod-admin");
        await ctx.until(() => switched === "prod-admin", "switch prod-admin");
        await ctx.milestone("switch:prod-admin");
        await closePopup(ctx);
        await openTab(ctx, "prod", "prod-admin");
        await ctx.milestone("tab:prod-admin");
        await ctx.wait(BEAT);
        await press(ctx, () => tabstrip.querySelector('.tab[data-profile="dev-admin"]'), "tab dev-admin");
        select("dev-admin");
        await ctx.milestone("tab-select:dev-admin");
        await ctx.wait(BEAT);
        await press(ctx, () => tabstrip.querySelector('.tab[data-profile="prod-admin"]'), "tab prod-admin");
        select("prod-admin");
        await ctx.milestone("tab-select:prod-admin");
        await ctx.milestone("end");
    };

    const resume = async (ctx) => {
        const frame = viewport.querySelector('.console-frame[data-profile="dev-admin"]');
        const inner = () => frame.contentDocument;
        await ctx.until(() => inner()?.querySelector("#console-expired"), "expired");
        await ctx.milestone("expired");
        await ctx.wait(BEAT);
        if (!frame.contentWindow.arwConsole.showResumePrompt("dev-admin")) {
            throw new Error("resume prompt refused");
        }
        await ctx.until(() => inner()?.querySelector("#arw-resume-prompt button")
            && inner().querySelector("#arw-resume-prompt").innerText.trim(), "resume prompt");
        await ctx.note("prompt", inner().querySelector("#arw-resume-prompt").innerText);
        await ctx.milestone("prompt");
        await ctx.wait(READ);
        const button = await press(ctx, () => inner()?.querySelector("#arw-resume-prompt button"), "resume button");
        button.click();
        await ctx.until(() => button.disabled, "resume pressed");
        await ctx.milestone("pressed:resume");
        await ctx.wait(RESUMING);
        navigate(frame, consoleUrl(ctx, "dev-admin", false));
        await ctx.until(() => loaded.has(frame) && !inner()?.querySelector("#console-expired, #arw-resume-prompt"), "reload dev-admin");
        await ctx.milestone("reloaded");
        await ctx.milestone("end");
    };

    const chooser = async (ctx) => {
        const frame = viewport.querySelector('.console-frame[data-profile="chooser"]');
        await ctx.milestone("plain");
        await ctx.wait(READ);
        if (!frame.contentWindow.arwChooser.attach()) {
            throw new Error("chooser script attached twice");
        }
        await ctx.until(() => frame.contentWindow.arwChooser.named() === 4, "chooser names");
        await ctx.note("names", [...frame.contentDocument.querySelectorAll("[data-arw-session-name]")].map((e) => e.textContent).join(","));
        await ctx.milestone("named");
        await ctx.wait(READ);
        await ctx.milestone("end");
    };

    const SCENES = {
        chooser,
        "same-account": sameAccount,
        resume,
        "side-by-side": sideBySide,
    };

    const run = (ctx) => {
        if (!Object.hasOwn(SCENES, ctx.scene)) {
            return Promise.reject(new Error("unknown scene: " + ctx.scene));
        }
        return SCENES[ctx.scene](ctx);
    };

    window.arwSceneActors = { reset, run };
})();
