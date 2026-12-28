/**
 * Client half of dsh-simple-restart.
 *
 * Two surfaces over one Host route: a row in Settings → General and a
 * sidebar panel entry that opens a full panel. Where they appear is the
 * plugin row's `placement` config, read once from the Host's own read-only
 * info route. The restart itself still runs through the Host's guarded route;
 * the client never invents an outcome — a refusal is shown as text.
 *
 * This file is this package's `./client` bundle, in the same factory form
 * every web plugin hands to `window.__ModuleLoader__`: no imports, the
 * bundler-owned `require("react")` seed, and a plain-Cordis plugin exported as
 * `{ name, inject, apply }`.
 */
// A runtime without the client module loader has nowhere to put this half:
// skip it instead of throwing while the script evaluates.
if (typeof window !== "undefined" && window.__ModuleLoader__ && typeof window.__ModuleLoader__.load === "function") window.__ModuleLoader__.load({
	id: "dsh-simple-restart",
	factory: (require) => {
		var module = { exports: {} };
		var exports = module.exports;
		Object.defineProperty(exports, Symbol.toStringTag, { value: "Module" });

		const React = require("react");

		/** This package's locale namespace. */
		const NS = "dsh-simple-restart";
		/** The Host route that performs the restart. */
		const ROUTE = "/dsh-simple-restart/api/restart";
		/** The Host route that reports the placement config. */
		const INFO_ROUTE = "/dsh-simple-restart/api/info";
		/** The Host route that reads and writes the placement overrides. */
		const CONFIG_ROUTE = "/dsh-simple-restart/api/config";
		/** The additive seat for one General-settings row. */
		const SETTINGS_SLOT = "settings.general.item";
		/** This plugin's panel id, and its seat key in `main`. */
		const PANEL_ID = "dsh-simple-restart";
		/** The Plugin Manager's row-configuration seat, keyed by `<package name>#<row id>`. */
		const CONFIG_SLOT = "plugins.row.config";
		/** This bundle's row in `cordis.patch.yml` (`dsh-simple-restart#simple-restart`). */
		const CONFIG_KEY = "dsh-simple-restart#simple-restart";
		/** The Plugin Manager's package-page configuration seat, keyed by the bundle name. */
		const BUNDLE_CONFIG_SLOT = "plugins.bundle.config";
		/** This bundle's package name. */
		const BUNDLE_CONFIG_KEY = "dsh-simple-restart";
		/** How long a primed "确认重启？" stays armed. */
		const CONFIRM_MS = 5000;

		const FOCUS_RING = { outline: "2px solid var(--dsw-alias-interactive-bg-hover-accent, rgba(77,107,254,.75))", outlineOffset: "-1px" };

		/**
		 * The General section's own row recipe (mirrored from the shipped rows
		 * like Language / Permission): 16px vertical padding under a hairline
		 * separator, a flex-1 text column with a 48px gutter, and a borderless
		 * 36px pill control filled with `bg-module-platform`.
		 */
		const S = {
			row: { display: "flex", alignItems: "center", gap: "8px", padding: "16px 0", borderBottom: ".5px solid var(--dsw-alias-border-l2, rgba(127,127,127,.2))" },
			text: { display: "flex", flexDirection: "column", flex: 1, gap: "4px", minWidth: 0, paddingRight: "48px" },
			label: { color: "var(--dsw-alias-label-primary, inherit)", fontSize: "14px", fontWeight: 400, lineHeight: "22px" },
			hint: { fontSize: "12px", lineHeight: "18px", color: "var(--dsw-alias-label-tertiary, rgba(140,140,150,1))" },
			hintError: { fontSize: "12px", lineHeight: "18px", color: "var(--dsw-alias-state-error-primary, #f85149)" },
			hintOk: { fontSize: "12px", lineHeight: "18px", color: "var(--dsw-alias-state-success-primary, #3fb950)" },
			control: { flex: "none" },
			btn: { display: "inline-flex", alignItems: "center", gap: "12px", flex: "none", boxSizing: "border-box", height: "36px", padding: "0 14px", border: "none", borderRadius: "18px", background: "var(--dsw-alias-bg-module-platform, var(--dsw-alias-interactive-bg-hover, rgba(127,127,127,.12)))", color: "var(--dsw-alias-label-primary, inherit)", font: "inherit", fontSize: "14px", lineHeight: "22px", cursor: "pointer", transition: "background .12s ease, color .12s ease" },
			btnHover: { background: "var(--dsw-alias-interactive-bg-hover, rgba(127,127,127,.18))" },
			btnDanger: { color: "var(--dsw-alias-state-error-primary, #f85149)" },
			btnDangerHover: { background: "var(--dsw-alias-interactive-bg-hover-danger, rgba(248,81,73,.14))" },
			btnBusy: { opacity: .6, cursor: "default" },
			panel: { maxWidth: "640px", margin: "0 auto", padding: "32px 24px", display: "flex", flexDirection: "column", gap: "12px" },
			configBlock: { marginTop: "22px", paddingTop: "18px", borderTop: ".5px solid var(--dsw-alias-border-l2, rgba(127,127,127,.24))" },
			heading: { margin: 0, fontSize: "20px", lineHeight: "28px", fontWeight: 600, color: "var(--dsw-alias-label-primary, inherit)" },
			body: { margin: 0, fontSize: "13px", lineHeight: "20px", color: "var(--dsw-alias-label-secondary, rgba(110,110,120,1))" },
			status: { margin: 0, fontSize: "12px", lineHeight: "18px", color: "var(--dsw-alias-label-tertiary, rgba(140,140,150,1))" },
			message: { margin: 0, fontSize: "12px", lineHeight: "18px" },
			form: { display: "flex", flexDirection: "column", gap: "18px", maxWidth: "640px", padding: "16px 0" },
			field: { display: "flex", flexDirection: "column", alignItems: "flex-start", gap: "6px" },
			select: { boxSizing: "border-box", height: "36px", minWidth: "220px", padding: "0 10px", border: ".5px solid var(--dsw-alias-border-l2, rgba(127,127,127,.3))", borderRadius: "10px", background: "var(--dsw-alias-bg-module-platform, rgba(127,127,127,.08))", color: "var(--dsw-alias-label-primary, inherit)", font: "inherit", fontSize: "14px" },
			actions: { display: "flex", alignItems: "center", gap: "12px" },
			configHeader: { display: "flex", alignItems: "center", justifyContent: "space-between", gap: "16px", paddingTop: "10px" },
			segmented: { display: "inline-flex", flex: "none", gap: "2px", padding: "2px", borderRadius: "10px", background: "var(--dsw-alias-interactive-bg-hover, rgba(127,127,127,.14))" },
			segment: { boxSizing: "border-box", height: "30px", padding: "0 14px", border: "none", borderRadius: "8px", background: "transparent", color: "var(--dsw-alias-label-secondary, rgba(110,110,120,1))", font: "inherit", fontSize: "13px", lineHeight: "20px", cursor: "pointer", whiteSpace: "nowrap" },
			segmentActive: { background: "var(--dsw-alias-bg-module-platform, #fff)", color: "var(--dsw-alias-label-primary, inherit)", boxShadow: "0 1px 2px rgba(0,0,0,.10), 0 0 0 .5px var(--dsw-alias-border-l2, rgba(127,127,127,.25))" },
			segmentBusy: { opacity: .6, cursor: "default" },
		};

		const EN = {
			"settings.label": "Restart dsh web",
			"settings.hint": "Restart the host to apply plugin changes that need a restart. This page disconnects briefly.",
			"settings.button": "Restart",
			"settings.confirm": "Confirm restart?",
			"settings.retry": "Retry",
			"settings.busy": "Restarting…",
			"panel.label": "Restart",
			"panel.title": "Restart dsh web",
			"panel.hint": "Restart the host with the same launch arguments. Only same-origin loopback requests are accepted.",
			"panel.status": "Host pid {pid} · port {port} · supervisor: {supervisor}",
			"panel.unavailable": "Host information is unavailable.",
			"panel.button": "Restart host",
			"panel.confirm": "Confirm restart?",
			"panel.retry": "Retry",
			"panel.busy": "Restarting…",
			"supervisor.none": "none",
			"supervisor.systemd": "systemd",
			"result.selfExit": "Restart scheduled: host pid {pid}, unit {unit} starts it again in {signalMs} ms. This page will disconnect.",
			"result.helper": "Restart scheduled: host pid {pid}, helper {helperPid}. This page will disconnect. Log: {logErr}",
			"result.failed": "Restart failed: {error}",
			"config.summary": "Placement: {placement}",
			"config.placement": "Show the restart entry in",
			"config.placement.hint": "Keep at least one entry; changes apply immediately.",
			"config.saved": "Saved and applied.",
			"config.rejected": "The configuration changed elsewhere. Reload the page and try again.",
			"config.failed": "Save failed: {error}",
			"config.loading": "Loading configuration…",
			"config.unavailable": "Configuration is unavailable.",
			"config.readonly": "This profile is read-only.",
			"placement.both": "Sidebar + Settings",
			"placement.sidebar": "Sidebar only",
			"placement.settings": "Settings only",
		};

		const ZH = {
			"settings.label": "重启 dsh web",
			"settings.hint": "重启宿主以应用需要重启才生效的插件改动；重启时本页会短暂断开。",
			"settings.button": "重启",
			"settings.confirm": "确认重启？",
			"settings.retry": "重试",
			"settings.busy": "正在重启…",
			"panel.label": "重启",
			"panel.title": "重启 dsh web",
			"panel.hint": "用同一套启动参数重新拉起宿主；只接受同源 loopback 请求。",
			"panel.status": "宿主 pid {pid} · 端口 {port} · 监管：{supervisor}",
			"panel.unavailable": "暂时拿不到宿主信息。",
			"panel.button": "重启宿主",
			"panel.confirm": "确认重启？",
			"panel.retry": "重试",
			"panel.busy": "正在重启…",
			"supervisor.none": "无",
			"supervisor.systemd": "systemd",
			"result.selfExit": "已排程重启：宿主 pid {pid}，unit {unit} 将在 {signalMs} ms 后重新拉起；本页即将断开。",
			"result.helper": "已排程重启：宿主 pid {pid}，交接 helper {helperPid}；本页即将断开，日志 {logErr}",
			"result.failed": "重启失败：{error}",
			"config.summary": "显示位置：{placement}",
			"config.placement": "重启入口显示在",
			"config.placement.hint": "至少保留一处；点击即生效。",
			"config.saved": "已保存，已生效。",
			"config.rejected": "配置已在别处变更，请刷新页面后重试。",
			"config.failed": "保存失败：{error}",
			"config.loading": "正在读取配置…",
			"config.unavailable": "配置暂时不可用。",
			"config.readonly": "当前 profile 为只读。",
			"placement.both": "侧栏 + 设置",
			"placement.sidebar": "仅侧栏",
			"placement.settings": "仅设置",
		};

		/**
		 * One restart request against this package's own route.
		 * @param {(key: string, params?: object) => string} t - this package's translator.
		 * @returns {Promise<{ ok: boolean, text: string }>} the outcome to display.
		 */
		async function requestRestart(t) {
			let response;
			try {
				response = await fetch(ROUTE, { method: "POST", headers: { accept: "application/json" } });
			} catch (error) {
				return { ok: false, text: t("result.failed", { error: String((error && error.message) || error) }) };
			}
			const body = await response.json().catch(() => null);
			if (response.ok && body && body.ok === true) {
				if (body.mode === "self-exit") {
					return {
						ok: true,
						text: t("result.selfExit", { pid: body.pid, unit: body.unit, signalMs: body.signalMs }),
					};
				}
				return {
					ok: true,
					text: t("result.helper", { pid: body.pid, helperPid: body.helperPid, logErr: body.logErr || "" }),
				};
			}
			return { ok: false, text: t("result.failed", { error: String((body && body.error) || ("HTTP " + response.status)) }) };
		}

		/**
		 * Read the Host's placement config. The client bundle is served before
		 * this route is reachable in some boot orders, so a failure is a normal
		 * default, not an error worth showing.
		 * @returns {Promise<object | null>} the info body, or null.
		 */
		async function fetchInfo() {
			try {
				const response = await fetch(INFO_ROUTE, { headers: { accept: "application/json" } });
				if (!response.ok) return null;
				const body = await response.json();
				return body && body.ok === true ? body : null;
			} catch {
				return null;
			}
		}

		/**
		 * The sidebar row's icon. The sidebar renders this component as the
		 * whole row content, so it must fill the requested size and inherit
		 * the row's active/hover color through `currentColor`.
		 * @param {{ size?: number }} props - the sidebar's icon props.
		 */
		function PanelIcon(props) {
			const size = props && Number.isFinite(props.size) ? props.size : 18;
			return React.createElement("svg", {
				width: size,
				height: size,
				viewBox: "0 0 24 24",
				fill: "none",
				"aria-hidden": "true",
			},
				React.createElement("path", {
					d: "M20 12a8 8 0 1 1-2.34-5.66",
					stroke: "currentColor",
					strokeWidth: 1.8,
					strokeLinecap: "round",
				}),
				React.createElement("path", {
					d: "M20 4v5h-5",
					stroke: "currentColor",
					strokeWidth: 1.8,
					strokeLinecap: "round",
					strokeLinejoin: "round",
				}));
		}

		/**
		 * Build the General-settings row component.
		 * @param {(key: string, params?: object) => string} t - this package's translator.
		 * @param {{ timeout?: Function } | undefined} timer - the client timer service, when present.
		 */
		function makeSettingsRow(t, timer) {
			return function RestartRow() {
				const phasePair = React.useState("idle");
				const phase = phasePair[0];
				const setPhase = phasePair[1];
				const messagePair = React.useState("");
				const message = messagePair[0];
				const setMessage = messagePair[1];
				const hoverPair = React.useState(false);
				const hovered = hoverPair[0];
				const setHovered = hoverPair[1];
				const focusPair = React.useState(false);
				const focused = focusPair[0];
				const setFocused = focusPair[1];

				/** First press arms for {@link CONFIRM_MS}; a second press runs it. */
				const onPress = () => {
					if (phase === "restarting") return;
					if (phase !== "confirm") {
						setPhase("confirm");
						if (timer !== undefined && typeof timer.timeout === "function") {
							timer.timeout(() => setPhase((current) => (current === "confirm" ? "idle" : current)), CONFIRM_MS);
						}
						return;
					}
					setPhase("restarting");
					setMessage("");
					requestRestart(t).then((result) => {
						setPhase(result.ok ? "done" : "error");
						setMessage(result.text);
					}, (failure) => {
						setPhase("error");
						setMessage(String((failure && failure.message) || failure));
					});
				};

				const busy = phase === "restarting";
				const danger = phase === "confirm";
				const style = Object.assign({}, S.btn,
					danger ? S.btnDanger : null,
					busy ? S.btnBusy : null,
					focused ? FOCUS_RING : null,
					(!busy && hovered) ? (danger ? S.btnDangerHover : S.btnHover) : null);
				const hintStyle = phase === "error" ? S.hintError : (phase === "done" ? S.hintOk : S.hint);
				const hint = phase === "restarting"
					? t("settings.busy")
					: (message !== "" ? message : t("settings.hint"));

				return React.createElement("div", { style: S.row },
					React.createElement("div", { style: S.text },
						React.createElement("span", { style: S.label }, t("settings.label")),
						React.createElement("span", { style: hintStyle }, hint)),
					React.createElement("button", {
						type: "button",
						style: style,
						disabled: busy,
						onClick: onPress,
						onMouseEnter: () => setHovered(true),
						onMouseLeave: () => setHovered(false),
						onFocus: () => setFocused(true),
						onBlur: () => setFocused(false),
					}, busy ? t("settings.busy") : (danger ? t("settings.confirm") : (phase === "error" ? t("settings.retry") : t("settings.button")))));
			};
		}

		/**
		 * Build the sidebar panel component: host facts, the same two-step
		 * restart, the outcome text, and the placement editor so the panel can
		 * be configured from the page it opens.
		 * @param {(key: string, params?: object) => string} t - this package's translator.
		 * @param {{ timeout?: Function } | undefined} timer - the client timer service, when present.
		 * @param {() => object | null} configSection - renders the placement editor.
		 */
		function makePanel(t, timer, configSection) {
			return function RestartPanel() {
				const infoPair = React.useState(null);
				const info = infoPair[0];
				const setInfo = infoPair[1];
				const phasePair = React.useState("idle");
				const phase = phasePair[0];
				const setPhase = phasePair[1];
				const messagePair = React.useState("");
				const message = messagePair[0];
				const setMessage = messagePair[1];

				React.useEffect(() => {
					let live = true;
					fetchInfo().then((value) => { if (live) setInfo(value); });
					return () => { live = false; };
				}, []);

				const onPress = () => {
					if (phase === "restarting") return;
					if (phase !== "confirm") {
						setPhase("confirm");
						if (timer !== undefined && typeof timer.timeout === "function") {
							timer.timeout(() => setPhase((current) => (current === "confirm" ? "idle" : current)), CONFIRM_MS);
						}
						return;
					}
					setPhase("restarting");
					setMessage("");
					requestRestart(t).then((result) => {
						setPhase(result.ok ? "done" : "error");
						setMessage(result.text);
					}, (failure) => {
						setPhase("error");
						setMessage(String((failure && failure.message) || failure));
					});
				};

				const busy = phase === "restarting";
				const danger = phase === "confirm";
				const status = info === null
					? t("panel.unavailable")
					: t("panel.status", {
						pid: info.pid,
						port: info.port,
						supervisor: info.supervisor === "systemd" ? t("supervisor.systemd") : t("supervisor.none"),
					});
				const style = Object.assign({}, S.btn,
					danger ? S.btnDanger : null,
					busy ? S.btnBusy : null);
				const messageStyle = Object.assign({}, S.message,
					phase === "error" ? S.hintError : (phase === "done" ? S.hintOk : S.hint));

				const buttonLabel = busy
					? t("panel.busy")
					: (danger ? t("panel.confirm") : (phase === "error" ? t("panel.retry") : t("panel.button")));
				const button = React.createElement("button", {
					type: "button",
					style: style,
					disabled: busy,
					onClick: onPress,
				}, buttonLabel);
				const messageNode = message !== "" ? React.createElement("p", { style: messageStyle }, message) : null;
				const configNode = typeof configSection === "function" ? configSection() : null;

				return React.createElement("div", { style: S.panel },
					React.createElement("h2", { style: S.heading }, t("panel.title")),
					React.createElement("p", { style: S.body }, t("panel.hint")),
					React.createElement("p", { style: S.status }, status),
					React.createElement("div", null, button, messageNode),
					configNode === null ? null : React.createElement("div", { style: S.configBlock }, configNode));
			};
		}

		/**
		 * Map a placement value to its localized label.
		 * @param {(key: string, params?: object) => string} t - this package's translator.
		 * @param {string} placement - one of "both" | "sidebar" | "settings".
		 */
		function placementLabel(t, placement) {
			if (placement === "sidebar") return t("placement.sidebar");
			if (placement === "settings") return t("placement.settings");
			return t("placement.both");
		}

		/**
		 * The Plugin Manager's configuration component. It is registered on both
		 * the bundle page and this bundle's row, and the sidebar panel renders the
		 * same component so placement can be changed from wherever the user is.
		 * It owns its values, because the Host persists the overrides and no
		 * settings-document namespace is needed. A pick saves at once and
		 * re-registers the surfaces, so nothing needs a reload.
		 * @param {(key: string, params?: object) => string} t - this package's translator.
		 * @param {{ get: () => ('both' | 'sidebar' | 'settings'), update: (placement: 'both' | 'sidebar' | 'settings') => void }} surfaces - live placement state.
		 */
		function makeConfigPanel(t, surfaces) {
			return function RestartConfig(props) {
				const view = props === undefined || props === null ? "page" : props.view;
				const storedPair = React.useState(surfaces.get());
				const stored = storedPair[0];
				const setStored = storedPair[1];
				const busyPair = React.useState(false);
				const busy = busyPair[0];
				const setBusy = busyPair[1];
				const noticePair = React.useState("");
				const notice = noticePair[0];
				const setNotice = noticePair[1];
				const errorPair = React.useState("");
				const error = errorPair[0];
				const setError = errorPair[1];

				React.useEffect(() => {
					let live = true;
					fetch(CONFIG_ROUTE, { credentials: "same-origin", headers: { accept: "application/json" } })
						.then((response) => (response.ok ? response.json() : null))
						.then((body) => {
							if (!live || body === null || body.ok !== true) return;
							const next = body.placement === "sidebar" || body.placement === "settings" ? body.placement : "both";
							setStored(next);
							surfaces.update(next);
						}, () => {});
					return () => { live = false; };
				}, []);

				if (view === "summary") {
					return React.createElement("span", null, t("config.summary", { placement: placementLabel(t, stored) }));
				}

				/** Persist one placement, then adopt what the Host reports back. */
				const save = (placement) => {
					setBusy(true);
					setError("");
					setNotice("");
					fetch(CONFIG_ROUTE, {
						method: "POST",
						credentials: "same-origin",
						headers: { "content-type": "application/json" },
						body: JSON.stringify({ placement }),
					}).then((response) => {
						return response.json().catch(() => null).then((body) => {
							if (!response.ok || body === null || body.ok !== true) {
								throw new Error(body !== null && typeof body.error === "string" ? body.error : ("HTTP " + response.status));
							}
							return body;
						});
					}).then((body) => {
						setBusy(false);
						const applied = body.placement === "sidebar" || body.placement === "settings" ? body.placement : "both";
						setStored(applied);
						surfaces.update(applied);
						setNotice(t("config.saved"));
					}, (failure) => {
						setBusy(false);
						setError(t("config.failed", { error: String((failure && failure.message) || failure) }));
					});
				};

				const pick = (value) => {
					if (busy || value === stored) return;
					save(value);
				};

				const segments = React.createElement("div", { style: S.segmented, role: "group", "aria-label": t("config.placement") },
					["both", "sidebar", "settings"].map((value) => React.createElement("button", {
						key: value,
						type: "button",
						style: Object.assign({}, S.segment, value === stored ? S.segmentActive : null, busy ? S.segmentBusy : null),
						"aria-pressed": value === stored,
						disabled: busy,
						onClick: () => pick(value),
					}, t("placement." + value))));
				const noticeNode = error !== ""
					? React.createElement("p", { style: S.hintError }, error)
					: (notice !== "" ? React.createElement("p", { style: S.hintOk }, notice) : null);

				return React.createElement("div", { style: S.form },
					React.createElement("div", { style: S.configHeader },
						React.createElement("span", { style: S.label }, t("config.placement")),
						segments),
					React.createElement("span", { style: S.hint }, t("config.placement.hint")),
					noticeNode);
			};
		}

		/**
		 * The plugin body: read placement, register only the seats it asks for,
		 * and let the configuration component re-register them when the user
		 * picks a different placement. Every seat is owned by this fiber, so
		 * unloading removes whatever is registered.
		 * @param {object} ctx - the client Cordis context.
		 */
		function mount(ctx) {
			const slots = ctx.get("slots");
			const locale = ctx.get("locale");
			if (slots === undefined || locale === undefined) return;
			const timer = ctx.get("std:timer");

			ctx.effect(() => locale.register(NS, { en: EN, zh: ZH }), "dsh-simple-restart: locale");
			const t = locale.bind(NS);

			let disposed = false;
			let placement = "both";
			let surfaceDisposers = [];

			/** A stable seat that renders whatever ConfigPanel currently is. */
			let ConfigPanel = null;
			const ConfigSeat = (props) => (ConfigPanel === null ? null : React.createElement(ConfigPanel, props));

			const SettingsRow = makeSettingsRow(t, timer);
			const Panel = makePanel(t, timer, () => React.createElement(ConfigSeat));

			const disposeSurfaces = () => {
				const pending = surfaceDisposers;
				surfaceDisposers = [];
				for (const dispose of pending) {
					try { dispose(); } catch (failure) { console.warn("dsh-simple-restart: disposing a seat failed", failure); }
				}
			};
			/** Keep a seat's disposer only when the runtime returned one. */
			const own = (seat) => { if (typeof seat === "function") surfaceDisposers.push(seat); };

			/** Mount the seats the current placement asks for. */
			const registerSurfaces = () => {
				if (placement !== "sidebar") {
					own(slots.inject(SETTINGS_SLOT, () => slots.register({
						name: SETTINGS_SLOT,
						id: PANEL_ID,
						order: 90,
						locale: NS,
						label: () => t("settings.label"),
					}, SettingsRow)));
				}
				if (placement !== "settings") {
					own(slots.inject("sidebar.panellist", () => slots.register({
						name: "sidebar.panellist",
						id: PANEL_ID,
						order: 90,
						locale: NS,
						label: () => t("panel.label"),
					}, PanelIcon)));
					own(slots.inject("main", () => slots.register({
						name: "main",
						key: PANEL_ID,
						locale: NS,
					}, Panel)));
				}
			};

			/** Re-mount the seats, keeping a refused seat out of the page instead of throwing. */
			const syncSurfaces = () => {
				disposeSurfaces();
				try {
					registerSurfaces();
				} catch (error) {
					console.warn("dsh-simple-restart: registering a surface failed: " + String((error && error.message) || error));
				}
			};

			const surfaces = {
				get: () => placement,
				update: (next) => {
					const applied = next === "sidebar" || next === "settings" ? next : "both";
					if (applied === placement) return;
					placement = applied;
					syncSurfaces();
				},
			};

			ConfigPanel = makeConfigPanel(t, surfaces);
			syncSurfaces();
			ctx.effect(() => slots.inject(CONFIG_SLOT, () => slots.register({
				name: CONFIG_SLOT,
				key: CONFIG_KEY,
				locale: NS,
			}, ConfigSeat)), "dsh-simple-restart: row config");
			ctx.effect(() => slots.inject(BUNDLE_CONFIG_SLOT, () => slots.register({
				name: BUNDLE_CONFIG_SLOT,
				key: BUNDLE_CONFIG_KEY,
				locale: NS,
			}, ConfigSeat)), "dsh-simple-restart: bundle config");

			ctx.effect(() => () => {
				disposed = true;
				disposeSurfaces();
			}, "dsh-simple-restart: dispose");

			fetchInfo().then((info) => {
				if (disposed) return;
				surfaces.update(info === null ? null : info.placement);
			});
		}

		/**
		 * Activate both surfaces, but never raise into the client loader: a
		 * runtime without the slots or locale service leaves the page unchanged.
		 */
		function apply(ctx) {
			try {
				mount(ctx);
			} catch (error) {
				console.warn("dsh-simple-restart: not mounted on this runtime: " + String((error && error.message) || error));
			}
		}

		module.exports = { name: NS, inject: ["slots", "locale", "std:timer"], apply };
		return module.exports;
	}
});
