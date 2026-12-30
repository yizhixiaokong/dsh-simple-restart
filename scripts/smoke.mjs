#!/usr/bin/env node
/**
 * Offline smoke checks for dsh-simple-restart.
 *
 * No restart is ever attempted here. The checks pin down the parts that fail
 * silently in a live harness: the client half must hand exactly one
 * General-settings row to the slot registry, the host half must register
 * exactly one route, and both halves must agree on that route's path — a
 * mismatch shows up in the browser as a button that reports "请求失败" while
 * the host log stays empty.
 *
 * Run it with `npm test` or `node scripts/smoke.mjs`.
 */
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

const root = dirname(dirname(fileURLToPath(import.meta.url)))
const read = (relative) => readFileSync(join(root, relative), 'utf8')

/** The seats this package fills with the default placement. */
const EXPECTED_SEATS = [
	'settings.general.item#dsh-simple-restart',
	'sidebar.panellist#dsh-simple-restart',
	'main#dsh-simple-restart',
	'plugins.row.config#dsh-simple-restart#simple-restart',
	'plugins.bundle.config#dsh-simple-restart',
]

const failures = []
/**
 * Run one check, record its outcome, and keep going.
 * @param {string} name - what is being asserted, in one line.
 * @param {Function} body - the check; throw to fail.
 */
async function check(name, body) {
	try {
		await body()
		console.log('  ok    ' + name)
	} catch (error) {
		failures.push(name)
		const message = String((error && error.message) || error)
		console.log('  FAIL  ' + name + '\n        ' + message.split('\n').join('\n        '))
	}
}

/* ------------------------------------------------------------------ *
 * 1. Declaration order inside the client factory.
 *
 * See the longer note in the sibling package: a `const` declared below `apply`
 * is in its temporal dead zone when apply runs, and that throws during profile
 * boot, taking every later plugin row down with it.
 * ------------------------------------------------------------------ */
await check('client factory declares every binding before apply()', () => {
	const lines = read('lib/client.js').split('\n')
	const applyLine = lines.findIndex((line) => /^\t\tfunction apply\(ctx\)/.test(line))
	assert.ok(applyLine > 0, 'no factory-scope `function apply(ctx)` found in lib/client.js')

	const bindings = []
	lines.forEach((line, index) => {
		const match = /^\t\t(?:const|let|var)\s+([A-Za-z_$][\w$]*)/.exec(line)
		if (match) bindings.push({ name: match[1], line: index })
	})
	assert.ok(
		bindings.some((binding) => binding.line < applyLine),
		'the factory scan found no bindings at all — the indentation changed',
	)
	const later = bindings.filter((binding) => binding.line > applyLine)
	// apply() is the last factory binding: nothing below it can be in its TDZ.
	if (later.length === 0) return
	const body = lines.slice(applyLine, later[0].line).join('\n')
	const offenders = later
		.filter((binding) => new RegExp('\\b' + binding.name + '\\b').test(body))
		.map((binding) => binding.name + ' (line ' + (binding.line + 1) + ')')
	assert.deepEqual(offenders, [], 'read before initialization inside apply(): ' + offenders.join(', '))
})

/* ------------------------------------------------------------------ *
 * 2. Materialize the client bundle and apply it to a stub context.
 * ------------------------------------------------------------------ */
/** A React stand-in: only what a registration-time pass can reach. */
function reactStub() {
	return {
		createElement: (type, props, ...children) => ({ type, props: props || {}, children }),
		memo: (component) => component,
		Fragment: Symbol('Fragment'),
		useState: (initial) => [typeof initial === 'function' ? initial() : initial, () => {}],
		useEffect: () => {},
		useRef: (initial) => ({ current: initial }),
		useMemo: (factory) => factory(),
		useCallback: (callback) => callback,
	}
}

/** Load lib/client.js, capturing the entry it hands to the module loader. */
function loadClientEntry() {
	const source = read('lib/client.js')
	const previous = { window: globalThis.window }
	let entry = null
	globalThis.window = { __ModuleLoader__: { load: (value) => { entry = value } } }
	const React = reactStub()
	try {
		const factory = new Function('window', 'module', 'exports', 'require', source + '\n//# smoke\n')
		const module = { exports: {} }
		factory(globalThis.window, module, module.exports, (name) => {
			assert.equal(name, 'react', 'the client bundle may only require("react")')
			return React
		})
	} finally {
		if (previous.window === undefined) delete globalThis.window
		else globalThis.window = previous.window
	}
	assert.ok(entry && typeof entry.factory === 'function', 'the bundle never called window.__ModuleLoader__.load()')
	return entry
}

await check('client bundle applies and fills its seats', async () => {
	const entry = loadClientEntry()
	assert.equal(entry.id, 'dsh-simple-restart', 'unexpected module id: ' + String(entry.id))
	const plugin = entry.factory((name) => {
		assert.equal(name, 'react')
		return reactStub()
	})
	assert.equal(plugin.name, 'dsh-simple-restart', 'unexpected plugin name: ' + String(plugin.name))
	assert.deepEqual(plugin.inject, ['slots', 'locale', 'std:timer'], 'the client half must inject the slot, locale and timer services')

	const seats = []
	const sheets = []
	const locales = []
	const disposers = []
	const slots = {
		inject(name, factory) {
			const dispose = factory()
			return typeof dispose === 'function' ? dispose : () => {}
		},
		register(options, component) {
			seats.push(options.name + '#' + String(options.key ?? options.id ?? ''))
			assert.equal(typeof component, 'function', 'seat ' + options.name + ' got no component')
			return () => {}
		},
	}
	const locale = {
		register(namespace, dictionaries) {
			locales.push({ namespace, dictionaries })
			return () => {}
		},
		bind() {
			return (key) => key
		},
	}
	const ctx = {
		get(name) {
			if (name === 'slots') return slots
			if (name === 'locale') return locale
			if (name === 'std:timer') return undefined
			return undefined
		},
		effect(body) {
			disposers.push(body())
			return () => {}
		},
		on() {
			return () => {}
		},
	}
	plugin.apply(ctx)
	// The placement read is async; the fallback is the default "both".
	await new Promise((resolve) => setTimeout(resolve, 0))

	assert.deepEqual(seats, EXPECTED_SEATS, 'registered seats changed')
	assert.equal(locales.length, 1, 'the client half must register its locale dictionaries')
	assert.equal(locales[0].namespace, 'dsh-simple-restart', 'the locale namespace changed')
	assert.equal(sheets.length, 0, 'this client half injects no stylesheet')
	for (const dispose of disposers) {
		if (typeof dispose === 'function') dispose()
	}
})

/* ------------------------------------------------------------------ *
 * 2b. README badges are well formed.
 *
 * A shields.io static badge is `label-message-color`, and a literal dash
 * inside a part has to be doubled. Getting that wrong does not fail loudly:
 * the service answers HTTP 200 with an SVG that reads "404: badge not found",
 * which a status-only check never sees. Park the escaped dashes before
 * splitting so `dsh--plugin` counts as one part.
 * ------------------------------------------------------------------ */
await check('the configuration seat targets this bundle row', () => {
	const patch = read('cordis.patch.yml')
	const match = /-\s*id:\s*([A-Za-z0-9._-]+)/.exec(patch)
	assert.ok(match, 'cordis.patch.yml declares no row id')
	const manifest = JSON.parse(read('package.json'))
	const source = read('lib/client.js')
	const key = manifest.name + '#' + match[1]
	assert.ok(source.includes('"' + key + '"'), 'the config slot key must be `<package name>#<row id>` (expected ' + key + ')')
})

await check('the manifest declares the host requirement where the market reads it', () => {
	const manifest = JSON.parse(read('package.json'))
	const range = '>=0.4.0-rc.1 <0.5.0'
	// The plugin market derives its compatibility line from the published
	// manifest — engines.dsh first, then any @deepseek-ai/dsh* peer. Dropping
	// either silently reverts the market to "undeclared". The range must carry
	// both bounds: `includePrerelease` matching makes an open upper bound admit
	// 0.4.0-rc runtimes but NOT 0.4.0 final, which would strand the plugin.
	assert.equal(manifest.engines?.dsh, range, 'engines.dsh must state the supported range')
	for (const name of ['@deepseek-ai/dsh-client-locale', '@deepseek-ai/dsh-client-ui-settings', '@deepseek-ai/dsh-host-webserver']) {
		assert.equal(manifest.peerDependencies?.[name], range, name + ' must state the same range')
	}
	assert.equal(manifest.dependencies?.['@deepseek-ai/schemastery'], '~3.21.0', 'the Config schema needs schemastery at runtime')
	assert.equal(manifest.dsh?.compatibility, undefined, 'dsh.compatibility is not read by any dsh release')
})

await check('the manifest exports the metadata files the plugin manager reads', () => {
	const manifest = JSON.parse(read('package.json'))
	assert.equal(manifest.exports?.['./locale/*.json'], './locale/*.json', 'locale JSON is not exported')
	assert.equal(manifest.exports?.['./icon'], './icon.svg', 'the icon is not exported')
	for (const entry of ['locale/*.json', 'docs', 'icon.svg']) {
		assert.ok(manifest.files?.includes(entry), 'files[] is missing ' + entry)
	}
	assert.equal(manifest.dsh?.client?.immediately, true, 'the client bundle should be prefetched')
	for (const locale of ['locale/en.json', 'locale/zh.json']) {
		const parsed = JSON.parse(read(locale))
		assert.equal(typeof parsed.meta?.title, 'string', locale + ' has no meta.title')
		assert.equal(typeof parsed.meta?.description, 'string', locale + ' has no meta.description')
	}
	assert.ok(read('docs/DETAIL.md').length > 0, 'docs/DETAIL.md is empty')
	assert.ok(read('icon.svg').includes('<svg'), 'icon.svg is not an SVG')
})

await check('README badges are well-formed', () => {
	for (const file of ['README.md', 'README.zh.md']) {
		const urls = read(file).match(/https:\/\/img\.shields\.io\/badge\/[^)\s"']+/g) ?? []
		assert.ok(urls.length > 0, file + ' has no shields.io badge — did the badge markup change?')
		for (const url of urls) {
			const path = url.replace('https://img.shields.io/badge/', '').replace(/\.svg$/, '')
			const parts = path.replaceAll('--', '\u0000').split('-')
			assert.equal(
				parts.length,
				3,
				file + ': ' + url + ' splits into ' + parts.length + ' parts, not label-message-color — a dash inside a part must be doubled (dsh--plugin)',
			)
			for (const part of parts) {
				assert.ok(part.length > 0, file + ': ' + url + ' has an empty part')
			}
		}
	}
})

/* ------------------------------------------------------------------ *
 * 3. The host half registers its route — and both halves agree on the path.
 * ------------------------------------------------------------------ */
const host = await import(pathToFileURL(join(root, 'lib/index.js')).href)
const routes = []

await check('host half exposes inject/apply/Config', () => {
	assert.deepEqual(host.inject, ['webServer'], 'the host half must inject the web server')
	assert.equal(typeof host.apply, 'function', 'no host apply() exported')
	assert.equal(typeof host.Config, 'function', 'no Config schema exported')
})

await check('the Config export carries the placement defaults', () => {
	const defaults = host.Config({})
	assert.equal(defaults.placement, 'both', 'the default placement must be both')
	assert.equal('sidebarOrder' in defaults, false, 'sidebarOrder must not be a config key')
	assert.equal(defaults.selfExitDelayMs, 1500, 'the default self-exit delay must be 1500')
	assert.equal(defaults.allowRestart, undefined, 'allowRestart must stay unset by default')
	assert.equal(host.Config({ placement: 'sidebar' }).placement, 'sidebar', 'placement must validate')
})

await check('host half registers the info, config, and restart routes', () => {
	const labels = []
	host.apply({
		webServer: {
			register(route) {
				routes.push(route)
				return () => {}
			},
		},
		get: () => undefined,
		effect(body, label) {
			labels.push(String(label || ''))
			body()
			return () => {}
		},
	})
	assert.equal(routes.length, 3, 'expected the info, config, and restart routes')
	const info = routes.find((route) => route.path === '/dsh-simple-restart/api/info')
	const config = routes.find((route) => route.path === '/dsh-simple-restart/api/config')
	const restart = routes.find((route) => route.path === '/dsh-simple-restart/api/restart')
	assert.ok(info, 'the info route is not registered')
	assert.ok(config, 'the config route is not registered')
	assert.ok(restart, 'the restart route is not registered')
	assert.equal(info.kind, 'exact', 'the info endpoint is an exact route')
	assert.equal(restart.kind, 'exact', 'the restart endpoint is an exact route')
	assert.equal(typeof info.handler, 'function', 'the info route has no handler')
	assert.equal(typeof config.handler, 'function', 'the config route has no handler')
	assert.equal(typeof restart.handler, 'function', 'the restart route has no handler')
	assert.ok(
		labels.some((label) => label.includes('/dsh-simple-restart/api/info')),
		'the info route effect carries no diagnostic label: ' + JSON.stringify(labels),
	)
	assert.ok(
		labels.some((label) => label.includes('/dsh-simple-restart/api/config')),
		'the config route effect carries no diagnostic label: ' + JSON.stringify(labels),
	)
	assert.ok(
		labels.some((label) => label.includes('/dsh-simple-restart/api/restart')),
		'the restart route effect carries no diagnostic label: ' + JSON.stringify(labels),
	)
})

await check('client and host agree on every route path', () => {
	const clientPath = /const ROUTE = "([^"]+)"/.exec(read('lib/client.js'))
	const hostPath = /const ROUTE = '([^']+)'/.exec(read('lib/index.js'))
	const clientInfo = /const INFO_ROUTE = "([^"]+)"/.exec(read('lib/client.js'))
	const hostInfo = /const INFO_ROUTE = '([^']+)'/.exec(read('lib/index.js'))
	const clientConfig = /const CONFIG_ROUTE = "([^"]+)"/.exec(read('lib/client.js'))
	const hostConfig = /const CONFIG_ROUTE = '([^']+)'/.exec(read('lib/index.js'))
	assert.ok(clientPath, 'the client half no longer names its restart route')
	assert.ok(hostPath, 'the host half no longer names its restart route')
	assert.ok(clientInfo, 'the client half no longer names its info route')
	assert.ok(hostInfo, 'the host half no longer names its info route')
	assert.equal(clientPath[1], hostPath[1], 'the two halves post to different restart paths')
	assert.ok(clientConfig, 'the client half no longer names its config route')
	assert.ok(hostConfig, 'the host half no longer names its config route')
	assert.equal(clientInfo[1], hostInfo[1], 'the two halves read different info paths')
	assert.equal(clientConfig[1], hostConfig[1], 'the two halves use different config paths')
	assert.ok(routes.some((route) => route.path === hostPath[1]), 'the declared restart path is not registered')
	assert.ok(routes.some((route) => route.path === hostInfo[1]), 'the declared info path is not registered')
	assert.ok(routes.some((route) => route.path === hostConfig[1]), 'the declared config path is not registered')
})

/* ------------------------------------------------------------------ *
 * 4. The supervisor decision table.
 *
 * These branches decide whether the button does anything at all on a
 * supervised host — and which of the two restarts it uses. They are pure, so
 * they are checked here without a harness, a unit, or a restart.
 * ------------------------------------------------------------------ */
await check('the owning unit is read off a cgroup path', () => {
	const cgroup = (path) => '0::' + path + '\n'
	assert.deepEqual(
		host.owningUnitFrom(cgroup('/user.slice/user-1000.slice/user@1000.service/app.slice/dsh-web.service')),
		{ unit: 'dsh-web.service', userUnit: true },
	)
	assert.deepEqual(host.owningUnitFrom(cgroup('/system.slice/dsh.service')), { unit: 'dsh.service', userUnit: false })
	// The user manager supervises nothing but itself, so reaching it means the walk left the owning unit.
	assert.equal(host.owningUnitFrom(cgroup('/user.slice/user-1000.slice/user@1000.service')), null)
	// A transient scope (systemd-run --user --scope) has no owning unit either.
	assert.equal(host.owningUnitFrom(cgroup('/user.slice/user-1000.slice/user@1000.service/app.slice/run-abc.scope')), null)
	// A scope nested under a service still belongs to that service.
	assert.deepEqual(
		host.owningUnitFrom(cgroup('/user.slice/user-1000.slice/user@1000.service/app.slice/dsh-web.service/landlock-1.scope')),
		{ unit: 'dsh-web.service', userUnit: true },
	)
	assert.equal(host.owningUnitFrom(''), null)
})

await check('Restart=always under a supervisor becomes a self-exit', () => {
	const plan = host.planRestart({
		supervisor: 'systemd',
		owner: { unit: 'dsh-web.service', userUnit: true },
		restartPolicy: 'always',
		preventExitStatus: '',
		isMainProcess: true,
	})
	assert.equal(plan.mode, 'self-exit', 'a unit that restarts on any exit needs no helper')
	assert.equal(plan.unit, 'dsh-web.service', 'the report must name the unit that takes over')
})

await check('a self-exit needs this process to be the unit main process', () => {
	for (const isMainProcess of [false, null, undefined]) {
		const plan = host.planRestart({
			supervisor: 'systemd',
			owner: { unit: 'dsh-web.service', userUnit: true },
			restartPolicy: 'always',
			preventExitStatus: '',
			isMainProcess,
		})
		assert.equal(plan.mode, 'refused', 'isMainProcess=' + String(isMainProcess) + ' must not self-exit')
		assert.match(plan.reason, /main process/)
		assert.match(plan.reason, /allowRestart: true/)
	}
})

await check('RestartPreventExitStatus=SIGTERM overrides Restart=always', () => {
	for (const preventExitStatus of ['SIGTERM', 'TERM', '15', '143', 'SIGINT SIGTERM']) {
		const plan = host.planRestart({
			supervisor: 'systemd',
			owner: { unit: 'dsh-web.service', userUnit: true },
			restartPolicy: 'always',
			preventExitStatus,
			isMainProcess: true,
		})
		assert.equal(plan.mode, 'refused', 'PreventExitStatus=' + preventExitStatus + ' suppresses the exit restart')
		assert.match(plan.reason, /RestartPreventExitStatus/)
	}
	for (const preventExitStatus of [null, '', 'SIGINT', 'SIGHUP', 'SIGKILL']) {
		const plan = host.planRestart({
			supervisor: 'systemd',
			owner: { unit: 'dsh-web.service', userUnit: true },
			restartPolicy: 'always',
			preventExitStatus,
			isMainProcess: true,
		})
		assert.equal(plan.mode, 'self-exit', 'PreventExitStatus=' + String(preventExitStatus) + ' does not cover SIGTERM')
	}
	// systemd hands the property back as text; parse it the same way it is written.
	assert.equal(host.preventsSignalRestart('SIGTERM'), true)
	assert.equal(host.preventsSignalRestart('SIGKILL 143'), true)
	assert.equal(host.preventsSignalRestart('SIGINT, SIGHUP'), false)
	assert.equal(host.preventsSignalRestart(null), false)
	assert.equal(host.preventsSignalRestart(undefined), false)
})

await check('a supervisor that does not restart a clean exit is still refused', () => {
	for (const restartPolicy of ['on-failure', 'on-abnormal', 'on-success', 'no', null]) {
		const plan = host.planRestart({
			supervisor: 'systemd',
			owner: { unit: 'dsh-web.service', userUnit: true },
			restartPolicy,
		})
		assert.equal(plan.mode, 'refused', 'Restart=' + String(restartPolicy) + ' does not cover a signal exit')
		assert.match(plan.reason, /allowRestart: true/)
	}
})

await check('a supervisor with no owning unit is refused, not guessed at', () => {
	const plan = host.planRestart({ supervisor: 'systemd', owner: null, restartPolicy: null })
	assert.equal(plan.mode, 'refused')
	assert.match(plan.reason, /owning unit/)
})

await check('no supervisor, or an explicit allowRestart, keeps the helper', () => {
	assert.equal(host.planRestart({ supervisor: null, owner: null, restartPolicy: null }).mode, 'helper')
	assert.equal(
		host.planRestart({
			supervisor: 'systemd',
			owner: { unit: 'dsh-web.service', userUnit: true },
			restartPolicy: 'on-failure',
			allowRestart: true,
		}).mode,
		'helper',
	)
})

await check('allowRestart: false still refuses everywhere', () => {
	assert.equal(host.planRestart({ supervisor: null, owner: null, restartPolicy: null, allowRestart: false }).mode, 'refused')
	assert.equal(
		host.planRestart({
			supervisor: 'systemd',
			owner: { unit: 'dsh-web.service', userUnit: true },
			restartPolicy: 'always',
			allowRestart: false,
		}).mode,
		'refused',
	)
})

/* ------------------------------------------------------------------ *
 * 5. Trusted-proxy relaxation (allowTrustedProxy / DSH_RESTART_TRUST_PROXY).
 *
 * Behind a reverse proxy every request carries a forwarding header, which the
 * strict guard rejects — so the restart button 403s in every proxied
 * deployment. The opt-in flag relaxes the two transport checks (loopback peer
 * and no-forwarding-header) but never the Origin === Host check, so a cross-
 * site page still cannot restart the host. These checks pin both halves: the
 * relaxation works, and the CSRF fence survives it. The restart route is
 * driven with allowRestart:false so a passed guard lands in a refused plan
 * and no restart is ever scheduled.
 * ------------------------------------------------------------------ */

/** A request stand-in carrying only the headers and peer the guards read. */
function guardReq({ method = 'POST', remote = '127.0.0.1', host, origin, forwarded } = {}) {
	const headers = {}
	if (host !== undefined) headers.host = host
	if (origin !== undefined) headers.origin = origin
	if (forwarded !== undefined) Object.assign(headers, forwarded)
	return { method, socket: { remoteAddress: remote }, headers }
}

/** A response stand-in that records the status and body the handler sends. */
function guardRes() {
	const sent = { status: null, body: null }
	return {
		sent,
		writeHead(status) {
			sent.status = status
			return this
		},
		end(chunk) {
			if (chunk !== undefined) sent.body = String(chunk)
			return this
		},
	}
}

/** Apply the host half with one plugin config; return its handlers keyed by path. */
function handlersFor(config) {
	const registered = []
	host.apply({
		webServer: {
			register(route) {
				registered.push(route)
				return () => {}
			},
		},
		get: () => undefined,
		effect(body) {
			body()
			return () => {}
		},
	}, config)
	const handlers = new Map()
	for (const route of registered) handlers.set(route.path, route.handler)
	return handlers
}

const RESTART_PATH = '/dsh-simple-restart/api/restart'
const INFO_PATH = '/dsh-simple-restart/api/info'

/** A proxy-shaped request: same-container proxy (loopback peer), an edge
 * forwarding header, and — for the state-changing routes — a same-origin pair. */
function proxyShapedRequest(method = 'POST') {
	return guardReq({
		method,
		host: 'dsh.example.com',
		origin: method === 'GET' ? undefined : 'https://dsh.example.com',
		forwarded: { 'x-forwarded-for': '203.0.113.10' },
	})
}

await check('the strict guard still rejects a proxied restart by default', () => {
	const res = guardRes()
	handlersFor({ allowRestart: false }).get(RESTART_PATH)(proxyShapedRequest(), res)
	assert.equal(res.sent.status, 403)
	assert.match(JSON.parse(res.sent.body).error, /restart is limited to same-origin loopback requests/)
})

await check('allowTrustedProxy lets a proxied restart through to the plan', () => {
	const res = guardRes()
	handlersFor({ allowRestart: false, allowTrustedProxy: true }).get(RESTART_PATH)(proxyShapedRequest(), res)
	// The guard passed: the 403 now comes from restartPlan (allowRestart:false),
	// which proves trustedRequest accepted the proxied request without restarting.
	assert.equal(res.sent.status, 403)
	const error = JSON.parse(res.sent.body).error
	assert.match(error, /allowRestart is false/)
	assert.doesNotMatch(error, /restart is limited/)
})

await check('DSH_RESTART_TRUST_PROXY enables the relaxation from the environment', () => {
	const previous = process.env.DSH_RESTART_TRUST_PROXY
	process.env.DSH_RESTART_TRUST_PROXY = '1'
	try {
		const res = guardRes()
		handlersFor({ allowRestart: false }).get(RESTART_PATH)(proxyShapedRequest(), res)
		const error = JSON.parse(res.sent.body).error
		assert.match(error, /allowRestart is false/)
		assert.doesNotMatch(error, /restart is limited/)
	} finally {
		if (previous === undefined) delete process.env.DSH_RESTART_TRUST_PROXY
		else process.env.DSH_RESTART_TRUST_PROXY = previous
	}
})

await check('the Origin fence survives the relaxation: a cross-site Origin is still refused', () => {
	const res = guardRes()
	handlersFor({ allowRestart: false, allowTrustedProxy: true }).get(RESTART_PATH)(guardReq({
		host: 'dsh.example.com',
		origin: 'https://evil.example',
		forwarded: { 'x-forwarded-for': '203.0.113.10' },
	}), res)
	assert.equal(res.sent.status, 403)
	assert.match(JSON.parse(res.sent.body).error, /restart is limited to same-origin loopback requests/)
})

await check('the strict guard still rejects a proxied info read by default', () => {
	const res = guardRes()
	handlersFor({}).get(INFO_PATH)(proxyShapedRequest('GET'), res)
	assert.equal(res.sent.status, 403)
	assert.match(JSON.parse(res.sent.body).error, /host information is limited to loopback requests/)
})

await check('allowTrustedProxy lets a proxied info read through', () => {
	const res = guardRes()
	handlersFor({ allowTrustedProxy: true }).get(INFO_PATH)(proxyShapedRequest('GET'), res)
	assert.equal(res.sent.status, 200)
	assert.equal(JSON.parse(res.sent.body).ok, true)
})

if (failures.length > 0) {
	console.error('\n' + failures.length + ' check(s) failed')
	process.exit(1)
}
console.log('\nall checks passed')
