# dsh-simple-restart

[English](README.md) | 中文

[![DSH](https://img.shields.io/badge/DeepSeek-Harness-blue)](https://github.com/deepseek-ai/deepseek-harness)
[![CI](https://github.com/yizhixiaokong/dsh-simple-restart/actions/workflows/ci.yml/badge.svg)](https://github.com/yizhixiaokong/dsh-simple-restart/actions/workflows/ci.yml)
[![license: MIT](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE)
[![dsh-plugin](https://img.shields.io/badge/dsh--plugin-installable-2ea44f)](https://github.com/topics/dsh-plugin)

一个 [DeepSeek Harness](https://github.com/deepseek-ai/deepseek-harness) 插件：把重启
入口放在你会去找的地方——**设置 → 通用**里的一行，以及默认出现在左侧栏的「重启」
面板。侧栏面板页和插件管理器的配置区都能当场切换显示位置（两边显示 / 仅侧栏 /
仅设置）。

它存在的原因是：客户端产物的插件改动只有宿主重启后才生效，而从终端做这件事意味着
要重新找到那个终端。本包拥有自己的路由与重启逻辑，不依赖任何其他插件。

## 截图

「设置 → 通用」里的那一行。

![设置页通用分区中的重启行](https://raw.githubusercontent.com/yizhixiaokong/dsh-simple-restart/HEAD/assets/01-settings-row.png)

5 秒内第二次点击确认；随后宿主让位给 helper，由后者用同一套启动参数拉起继任进程。

![同一行进入确认态](https://raw.githubusercontent.com/yizhixiaokong/dsh-simple-restart/HEAD/assets/02-confirm.png)

侧栏面板：显示当前宿主、重启按钮，以及「重启入口显示在」分段按钮。点击任意一段立即生效——没有保存按钮，也不需要刷新。

![带显示位置控制的侧栏面板](https://raw.githubusercontent.com/yizhixiaokong/dsh-simple-restart/HEAD/assets/03-sidebar-panel.png)

插件管理器里该插件的配置区也是同一个控件；即使侧栏入口被隐藏，也能在这里改回来。

![插件管理器中的显示位置控制](https://raw.githubusercontent.com/yizhixiaokong/dsh-simple-restart/HEAD/assets/04-config-section.png)

## 它做什么

1. 该行或侧栏面板向本包自己的宿主路由请求重启（第二次点击确认；已武装状态 5 秒后过期）。
2. 宿主检查自身的安全规则，然后二选一决定这次重启怎么走。
3. **unit 会在任意退出后重启自己**（`Restart=always`）：这次重启**就是**退出。宿主回
   `202`，等 `selfExitDelayMs`，然后给自己发信号，由 unit 拉起替代进程。全程没有分离
   进程参与，所以 `KillMode=control-group` 没有东西可杀，也不需要任何权限。只有本进程
   是该 unit 的 `MainPID`（systemd 重启的那个进程）、且 `RestartPreventExitStatus=`
   未包含 `SIGTERM` 时才走这条路径——该属性会覆盖 `Restart=`，那样退出后什么都不会被
   拉起。
4. **其余情况**：宿主拉起一个**分离（detached）的 helper**，并把确切的启动调用交给
   他——可执行文件、argv、工作目录。helper 等待监听端口空闲，启动替代进程，然后用最多
   20 秒确认它已绑定该端口。宿主在交接 500ms 后退出。
5. 两种方式殊途同归：浏览器页面短暂断开，并在新进程就绪后自行恢复。

如果交接之后出现任何问题，helper 会把诊断写入
`$TMPDIR/dsh-simple-restart-<timestamp>.err.log`（替代进程自身的 stdout/stderr 写到旁边的
`.out.log`）。否则，本该记录这个失败的进程恰恰就是刚刚退出的那个——这正是 helper
必须是一个独立程序、而不是宿主里的一个 `setTimeout` 的原因。

## 为什么必须有 helper

进程无法替换自身：它只能停止，而必须由别的东西在监听端口空闲**之后**启动继任者；
更早启动会以 `EADDRINUSE` 失败。因此重启是两个进程之间的握手，而第二个进程必须是
分离的——它要活过第一个。

“端口空闲”是通过**连接**端口来判断的，而不是绑定：一次试探性绑定恰恰会在替代进程
需要端口的那一刻占住它。

## 环境要求

| 要求 | 说明 |
| --- | --- |
| DSH 0.2.0-rc.1 – 0.3.x，web profile | 以 `engines.dsh` `>=0.2.0-rc.1 <0.4.0` 声明，并对 `@deepseek-ai/dsh-client-locale`、`@deepseek-ai/dsh-client-ui-settings`、`@deepseek-ai/dsh-host-webserver` 声明同区间的 peer。路由由 `webServer` 提供；设置行、侧栏入口与面板都是客户端侧的座位。见 [DSH 版本](#dsh-版本)。 |
| 同源 loopback 调用方 | 路由拒绝其他一切来源（见下文）。 |
| 未被 systemd 监管——或该 unit 会在任意退出后重启——或设置 `allowRestart: true` | systemd 默认的 `KillMode=control-group` 会把分离的 helper 连同 unit 一起杀掉，那样的重启之后什么都不会剩下。受监管时仍有两种可用形态：unit 带 `Restart=always`（重启即退出，且要求本进程是该 unit 的 `MainPID`、`RestartPreventExitStatus=` 未覆盖 `SIGTERM`），以及为「能承受 helper」的 unit（`KillMode=process`）显式设 `allowRestart: true`。 |
| 不处于调试器下 | 附着在本进程上的调试器无法跟随一次不带 `exec` 的重启。 |

### DSH 版本

下表的每个版本都以官方发布包启动，profile 里链接本仓库，再逐项探测。「宿主半边」
指 `GET /dsh-simple-restart/api/info` 返回 `200`；「客户端半边」指该 bundle 被编排进
启动图，并能从 `/plugins/…` 取到。

| DSH | 宿主半边 | 客户端半边 |
| --- | --- | --- |
| 0.3.0-rc.2（当前） | 已挂载 | 在图内 |
| 0.3.0-rc.1 | 已挂载 | 在图内 |
| 0.2.3-alpha.4 | 已挂载 | 在图内 |
| 0.2.2-rc.5 | 已挂载 | 在图内 |
| 0.2.1-rc.5 | 已挂载 | 在图内 |
| 0.2.0-rc.1 | 已挂载 | 在图内 |
| 0.1.7-rc.2 | 未加载 | 不在图内 |

低于下限也不会坏：0.1.7-rc.2 读到声明的 peer 区间后，在启动时用一行
`dsh: skipping profile bundle …` 跳过本 bundle，然后正常启动（已实测）。

## 安装

直接从 GitHub 安装——不必克隆（想固定版本就钉一个 tag）：

```sh
dsh plugin --profile web add "github:yizhixiaokong/dsh-simple-restart"
# 钉版本：dsh plugin --profile web add "github:yizhixiaokong/dsh-simple-restart#v0.2.1"
```

从克隆安装（需要改代码时）：

```sh
git clone https://github.com/yizhixiaokong/dsh-simple-restart.git
cd dsh-simple-restart
dsh plugin --profile web add "$PWD"
```

从 npm 安装：

```sh
dsh plugin --profile web add dsh-simple-restart
```

三种方式结果一致，也都不需要手工登记：`dsh plugin` 先跑 pnpm，再读取每个已安装依赖的
`package.json`——声明了 `dsh.bundle` 的包，其名字会被追加进
`dsh.profile.bundles`，由它挂载旁边的 [`cordis.patch.yml`](cordis.patch.yml)。

**随后请先从终端重启一次 `dsh web`**——客户端产物在启动时完成基线化，所以按钮要到
下一次启动后才会出现。此后这个按钮就能代劳了。

卸载：

```sh
dsh plugin --profile web remove dsh-simple-restart
```

## 使用

设置 → **通用 / General** → *重启 dsh web*，或侧栏的 *重启* 入口：

- 设置行是两步确认按钮；侧栏入口会打开一个面板，显示宿主 pid、端口与监管状态；
- 第一次点击武装按钮（`确认重启？`），5 秒内第二次点击即执行；
- 提示行随后显示正在让位的宿主 pid、helper 的 pid，以及诊断日志路径；
- 替代进程开始监听后，页面会自行恢复连接。

显示哪些入口由该行的 `placement` 配置决定（默认 `both`）。可以在插件管理器里改：
插件详情页有「配置」区，行的「配置」页打开同一份表单，侧栏面板页里也有同样的分段按钮；
也可以改下面的 YAML。在插件
管理器里保存的值写入 `~/.dsh/simple-restart/settings.json`，优先于 YAML；每次选择
立即生效，侧栏入口与设置行会即时重新注册，无需刷新页面。

## 配置

该行的 config 会传给宿主的 `apply`：

```yaml
# 在 profile 的 cordis.patch.yml 中，本包贡献的那一行的 config
- insert:
    - id: simple-restart
      name: dsh-simple-restart
      config:
        # unit 带 Restart=always 时可以不写：宿主会识别出「它会在任意退出后把进程
        # 拉起来」，从而走 self-exit 路径。
        allowRestart: true       # 显式强制走分离 helper 路径
        selfExitDelayMs: 1500
        placement: both          # both | sidebar | settings
```

| 键 | 类型 | 默认 | 含义 |
| --- | --- | --- | --- |
| `allowRestart` | `boolean` | 未设置——由宿主逐机判定 | `false` 直接拒绝重启；`true` 强制走分离 helper 路径。不设置时由宿主判定：无监管 → helper；检测到监管且 unit 的 `Restart=always`、本进程是其 `MainPID`、`RestartPreventExitStatus=` 未覆盖 `SIGTERM` → self-exit；其余受监管形态 → 拒绝。仅在确认该 unit 能承受分离 helper 时（`KillMode=process`）才设 `true`。 |
| `selfExitDelayMs` | `number` | `1500` | `202` 回执与自我退出信号之间的毫秒数，让浏览器先收到回执。仅在 self-exit 路径上使用。 |
| `placement` | `"both" \| "sidebar" \| "settings"` | `"both"` | 客户端挂载哪些入口。客户端启动时从宿主只读 info 路由读取；在插件管理器「配置」区保存的值优先于本键，并会立即重新注册各入口。 |

## HTTP 接口

三条精确路由：只读的 `GET /dsh-simple-restart/api/info`、
`GET`/`POST /dsh-simple-restart/api/config` 与
`POST /dsh-simple-restart/api/restart`。info 路由向 loopback 调用方返回宿主
pid、端口、监管状态与生效的 placement；config 路由读取同一组值，并把校验过的
placement 覆盖写入 `~/.dsh/simple-restart/settings.json`（读取限 loopback，写入
要求同源 loopback）；重启路由在拉起任何进程之前即完成围栏校验：

| 检查 | 拒绝方式 |
| --- | --- |
| 方法不是 POST | `405`，带 `Allow: POST` |
| socket 对端不是 `127.0.0.1`、`::1` 或 `::ffff:127.0.0.1` | `403` |
| 携带任何转发头（`forwarded`、`x-forwarded-for`、`x-real-ip`） | `403` |
| 缺少 `Origin`，或 `Origin` 的 host 不等于 `Host` | `403` |
| `allowRestart: false` | `403` |
| 检测到 systemd 监管，且该 unit 要么不会重启一次 `SIGTERM` 退出（`Restart=` 不是 `always`，或 `RestartPreventExitStatus=` 覆盖了 `SIGTERM`），要么本进程不是它的 `MainPID`；`allowRestart: true` 可覆盖 | `403` |
| 在 `process.execArgv` 中检测到调试器 | `403` |
| 已有重启排程 | `409` |

```jsonc
// 202 Accepted —— "self-exit"：由 unit 自己拉起替代进程
{
  "ok": true,
  "mode": "self-exit",
  "pid": 12345,                // 正在让位的宿主
  "unit": "dsh-web.service",   // 将拉起替代进程的 unit
  "signalMs": 1500             // 回执发出到信号之间的等待
}

// 202 Accepted —— "helper"：由分离的 helper 拉起替代进程
{
  "ok": true,
  "mode": "helper",
  "pid": 12345,          // 正在让位的宿主
  "helperPid": 12350,    // 分离的 helper
  "logOut": "/tmp/dsh-simple-restart-2026-09-15T10-00-00.out.log",
  "logErr": "/tmp/dsh-simple-restart-2026-09-15T10-00-00.err.log"
}
```

失败返回 `{"ok":false,"error":"…"}`，状态码见上表。

helper 以 `node -e <program>` 形式拉起，`detached` 且 `stdio: "ignore"`，并调用
`unref()`，因此从它存在的那一刻起就不再属于本进程的生命周期。启动调用以**数据**
形式交给它（`{ file, args, cwd }`），绝不通过重新执行一条 shell 命令行：当宿主是以
`node …/bin.js` 启动时，会复用绝对入口路径及其原始 `execArgv`/argv；否则退化为用
`PATH` 中的 `dsh` 可执行文件加原始参数。

## 限制与已知行为

- **分离，而非受管。** helper 一旦运行，本包就不再能控制它。用非常规包装方式启动的
  进程（shell 函数、容器 entrypoint），重启会退化为用相同 argv 运行 `dsh`——这对
  `dsh web` 是正确的，但不是对所有可能的包装方式都成立。
- **没有端口可等。** 如果 `Host` 中不含端口，helper 只等待 1.5 秒就启动替代进程。
- **只有 `Restart=always` 才算「会重启的监管者」。** `on-failure`、`on-abnormal`、
  `on-success` 都不会重启一个干净退出的进程——而信号产生的正是干净退出——这些 unit
  仍会被拒绝，而不是被留成死进程。`RestartPreventExitStatus=` 会覆盖 `Restart=`，因此
  在该属性里列出 `SIGTERM` 的 unit 也会被拒绝；self-exit 还要求本进程是该 unit 的
  `MainPID`：systemd 重启的是那个进程，而不是它的子进程。
- **环境变量按原样继承**，包括当前工作目录。
- **诊断日志留在临时目录**，不会被清理；它们很小，而能找到它们正是重点。

## 开发

```
lib/index.js        宿主部分——路由、守卫、监管者判定表、启动描述、分离 helper
lib/client.js       客户端产物——一行“通用”设置
cordis.patch.yml    本包贡献的那一行宿主配置
scripts/smoke.mjs   离线检查（不需要 Harness，也不会真的重启）
```

```sh
npm test          # node scripts/smoke.mjs
```

冒烟测试会用桩全局变量物化客户端产物，并把宿主部分应用到桩上下文。**它从不重启任何
东西。** 它检查客户端只填充一个设置座位、宿主只注册一条路由，且两半对路由路径的
认知一致——不一致在浏览器里的表现是这一行永远显示“请求失败”，而宿主日志一片空白。
它还会离线跑一遍监管者判定表：受监管的宿主拿到哪种重启，以及哪些形态仍被拒绝。

## 仓库说明

版本 tag 与 `package.json` 保持一致——当前这棵树是 `v0.2.1`。

`package.json`、`CHANGELOG.md`、徽章以及上文安装命令中的 `yizhixiaokong` 占位符代表本仓库
将要推送到的 GitHub 账号，发布前请替换。本仓库的提交使用中性的
`dsh-plugins <noreply@example.com>` 身份，以免把个人邮箱带进公开历史；若希望署自己
的名字，可设置 `git config user.name` / `user.email` 后在推送前执行
`git commit --amend --reset-author`。

### 关于名字

本插件开发时的名字是 `dsh-restart-button`。这个名字已经不可用：它已被
[`jiqiu0709/dsh-restart-button`](https://github.com/jiqiu0709/dsh-restart-button)
发布到 npm，并且还有多个 GitHub 仓库在用，因此本包以 `dsh-simple-restart` 发布。
改名同时消除了一处真实冲突——路由从其他重启插件也会注册的
`/dsh-restart/api/restart` 变为本包自己的 `/dsh-simple-restart/api/restart`。

### 进入插件市场

[awesome-dsh-plugin](https://github.com/awesome-dsh-plugin/awesome-dsh-plugin)
的插件列表由「一个插件一个 YAML 文件」生成，其 CI 会拿本仓库核对提交的形式。机械
层面的要求本仓库已经满足：`package.json` 中与 `cordis.patch.yml` 并列声明了
`dsh.bundle`；官方的 `@deepseek-ai/*` 包按规范声明为 `peerDependencies`；唯一的运行
依赖是 `@deepseek-ai/schemastery`（用于宿主的 `Config` schema），没有构建步骤。

请注意本插件与该列表上已有条目重合的部分：其中数条都是在 GUI 内重启 `dsh web`。本
插件补充了两点它们未声明的能力——检测到 systemd 监管时拒绝重启（systemd 默认的
`KillMode=control-group` 会连 helper 一起杀掉），以及用**连接**而非绑定来判断端口
是否空闲，使替代进程不会与旧进程争抢端口。

仓库所有者的操作：

1. 加上 `dsh-plugin` topic——
   `gh repo edit yizhixiaokong/dsh-simple-restart --add-topic dsh-plugin`；
2. 让仓库创建满 1 天（列表的 CI 会拒绝更年轻的仓库）；
3. 提一个 PR，只新增 `data/plugins/yizhixiaokong__dsh-simple-restart.yml`：

   ```yaml
   url: https://github.com/yizhixiaokong/dsh-simple-restart
   name: yizhixiaokong/dsh-simple-restart
   category: dev
   description:
     en: 'Adds a restart row to Settings → General and a sidebar panel that relaunch dsh web with the same invocation through a detached helper, with a placement config, a loopback-only info route, and a self-exit path for units that restart on any exit.'
     zh: '在「设置 → 通用」增加一行重启按钮，并在侧栏增加「重启」入口与面板：用相同启动参数、经分离的 helper 重新拉起 dsh web；显示位置由 placement 配置控制；带只读的 loopback info 路由；对 Restart=always 的 unit 走 self-exit。'
   ```

市场详情页的截图条读取与 `package.json` 并列的 `screenshots.json`；本仓库声明的是
`assets/01-settings-row.png`、`assets/02-confirm.png`、`assets/03-sidebar-panel.png`
与 `assets/04-config-section.png`，按此顺序展示。

### 发布到 npm

```sh
npm login --registry=https://registry.npmjs.org   # 镜像既不能登录，也不能发布
npm publish --registry=https://registry.npmjs.org
```

`npm publish --dry-run` 只打印将要上传的内容而不上传；`prepublishOnly` 会先跑一遍
`npm test`。已发布包的 `repository` 字段指回本仓库——列表据此把 npm 包与条目关联，
随后展示的就是更短的 `dsh plugin --profile web add dsh-simple-restart`，而不是 GitHub 形式。

## 许可证

[MIT](LICENSE)
