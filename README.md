# cli-subagent

用一个 Node.js 脚本调用本机已安装并登录的 agy、Pi 和 CodeBuddy。需要 Node.js 22 或更新版本，无需 npm install。插件包含通用清单、Codex 清单、Claude Code 清单与 ZCode 清单，以及 DSH 适配。

## 安装到 Codex

需要支持插件市场的 Codex CLI、Git，以及可运行的 Node.js 和目标 CLI。在任意目录运行：

```powershell
codex plugin marketplace add Joe-zhouman/cli-subagent --ref main
codex plugin add cli-subagent@joe-zhouman
```

安装后新开 Codex 会话，在技能选择器中选择 `cli-subagent:delegate` 或 `cli-subagent:setup`。例如，输入「用 Pi 检查当前项目的测试入口，不修改文件」。设置技能仅供手动调用。插件安装不会安装目标 CLI 或替它们登录；手动 `setup` 技能会先检测目标 CLI，未找到时先询问本机是否已安装，用户同意后按官网命令协助安装。

本地开发时，可以在仓库根目录用 `codex plugin marketplace add .` 替换第一条命令。同一市场名称只选一个来源。市场配置见 [.agents/plugins/marketplace.json](.agents/plugins/marketplace.json)。目录遵循 [Codex 插件打包指南](https://developers.openai.com/plugins/build/plugins) 和 [Agent Skills 规范](https://agentskills.io/specification)。

## 安装到 Claude Code

在 Claude Code 2.1.181 上验证清单可被识别（`claude plugin validate --strict` 通过，`claude plugin details` 列出 `delegate`、`setup` 两个技能）。需要支持插件市场的 Claude Code、Git，以及可运行的 Node.js 和目标 CLI。在任意目录运行：

```powershell
claude plugin marketplace add Joe-zhouman/cli-subagent
claude plugin install cli-subagent@joe-zhouman
```

本地开发时，可以在仓库根目录用 `claude plugin marketplace add .` 替换第一条命令；同一市场名称只保留一个来源。安装后新开 Claude Code 会话（或会话内 `/reload-plugins`），`delegate` 技能按任务描述自动调用（例如「用 Pi 检查当前项目的测试入口，不修改文件」），也可用 `/cli-subagent:delegate` 手动调用；`setup` 技能仅由用户通过 `/cli-subagent:setup` 手动调用。插件安装不会安装目标 CLI 或替它们登录；手动 `setup` 技能在用户确认后可按官网命令协助安装。清单可用 `claude plugin validate --strict .` 校验。适用版本：本机实测 Claude Code 2.1.181（需支持插件市场，最低版本未逐一确认）。
## 安装到 ZCode

在 ZCode Desktop 4.2.1（随附 zcode CLI 0.18.4）上验证。仓库根目录包含 ZCode 市场清单 [marketplace.json](marketplace.json) 与插件清单 [plugins/cli-subagent/.zcode-plugin/plugin.json](plugins/cli-subagent/.zcode-plugin/plugin.json)，复用 `skills/delegate`、`skills/setup`。

界面安装：打开 **插件市场 / Plugin Marketplace** → **添加 / Add** → **添加插件市场 / Add Plugin Marketplace**，粘贴本仓库根目录（或 GitHub 仓库地址）；在 **个人 / Personal** 中找到市场 `joe-zhouman` 下的 `CLI Subagent` 并安装，然后在 **设置 → 插件** 中启用。

命令行安装（使用 ZCode 随附的 zcode CLI）：

```powershell
zcode plugins validate .
zcode plugins marketplace add Joe-zhouman/cli-subagent
zcode plugins install cli-subagent@joe-zhouman
```

本地开发时可用仓库根目录替换第一条命令中的仓库地址；修改清单后先 `zcode plugins marketplace update joe-zhouman`，再 `zcode plugins update cli-subagent`。

安装后新开 ZCode 任务，在技能选择器选择或直接描述任务让模型调用 `delegate` 技能（例如「用 Pi 检查当前项目的测试入口，不修改文件」）；`setup` 技能仅由用户手动调用。插件安装不会安装目标 CLI 或替它们登录；手动 `setup` 技能在用户确认后可按官网命令协助安装。清单可用 `zcode plugins validate .` 校验。

Windows 桌面安装目录里随附的 CLI 位于 `resources\glm\zcode.cjs`，可用 Node 直接运行；直接运行该文件时需设置 `ZCODE_BUILTIN_PROVIDER_CONFIG_FILE` 与 `ZCODE_PERSONAL_PROVIDER_CONFIG_FILE` 指向内置/个人 provider 配置。若已通过官方方式安装 `zcode` 命令，直接使用上面的 `zcode plugins ...` 命令即可。

## 从源码运行

下面的 PowerShell 示例均在仓库根目录执行。脚本和参考文档随 [delegate](plugins/cli-subagent/skills/delegate/SKILL.md) 技能分发，[setup](plugins/cli-subagent/skills/setup/SKILL.md) 复用同一个脚本。

```powershell
$cli = "./plugins/cli-subagent/skills/delegate/scripts/cli.mjs"
```

## 首次使用

```powershell
node $cli doctor
node $cli --help
node $cli setup
node $cli run pi "说明当前项目的测试入口" --dry-run
```

`doctor` 检查版本。去掉 `--dry-run` 才会向目标 CLI 提交任务，可能消耗对应账户额度。工作目录默认为调用脚本时所在的目录。脚本通过标准输入传递任务，支持中文、多行和引号。

## 用户设置

可手动调用插件的 `setup` 技能，也可直接运行命令。以下示例按需选择。

```powershell
node $cli setup agy --permission sandbox
node $cli setup pi --model "provider/model" --effort high --permission readonly
node $cli setup codebuddy --permission plan
node $cli setup codebuddy --permission dangerously-skip-permissions
node $cli setup pi --effort inherit
node $cli setup codebuddy --reset
```

将 provider/model 换成实际模型。首次使用无需设置，插件不会主动指定模型、推理强度或权限。每次只更新传入字段。配置位于 `~/.cli-subagent/config.json`，跨项目共享。设置技能声明禁止隐式调用，具体由宿主执行。单次覆盖和权限含义见[进阶调用](plugins/cli-subagent/skills/delegate/references/advanced.md)。

`setup` 技能会先检测目标 CLI 路径；未检测到时会先询问本机是否已安装，确认未安装并同意后按官网命令协助安装（官方地址：Pi <https://pi.dev/>，CodeBuddy <https://www.codebuddy.ai/cli>，Antigravity CLI <https://antigravity.google/docs/getting-started/?tab=cli>）。模型 ID 不确定时以官网、官方文档或 CLI 自身列表为准，不要猜测。

## 指定启动程序和环境变量

目标 CLI 不在 PATH 时可以直接设置绝对路径。使用 NVM 时，可以指定 Node 和入口文件，也可以只给某个 CLI 补充 PATH。

```powershell
node $cli setup agy --command 'D:\Tools\agy.exe'
node $cli setup pi --command 'D:\Node 22\node.exe' --arg 'D:\Tools\pi\cli.js'
node $cli setup codebuddy --prepend-path 'D:\Tools\npm' --env 'LANG=zh_CN.UTF-8'
node $cli setup pi --env-from 'OPENAI_API_KEY=MY_PI_KEY'
node $cli doctor pi
```

以上路径仅为示例。`--env-from` 只保存来源名，适合密钥。`--env` 明文保存普通值。固定参数和环境设置只通过 setup 配置。若 Node 本身不在 PATH，使用 `& "D:\Node 22\node.exe" $cli doctor` 启动脚本。详见[启动方式、NVM 与清除设置](plugins/cli-subagent/skills/setup/references/launch.md)。

## 编排示例

下例从 PowerShell 同时启动两个独立任务，再收集结果。默认会使用各自已有的权限。处理敏感项目时先确认服务和可访问范围。

```powershell
$a = node $cli run agy "只读检查文档中的过期路径" --bg | ConvertFrom-Json
$b = node $cli run codebuddy "只读检查测试覆盖范围" --bg | ConvertFrom-Json
node $cli list
node $cli wait $a.id
node $cli wait $b.id
node $cli resume $b.id "列出最优先补的三个测试"
```

- `run` 默认前台等待。后台任务由独立进程管理，不需要常驻服务。每个任务启动一个 CLI，调用方控制并发数。并行写入请用独立目录。
- `status ID` 查询状态，`cancel ID` 请求终止进程树，不会撤销已写入的文件。`run --timeout 120` 限制执行时长，`wait --timeout 120` 仅限制本次等待。默认不限时。
- `resume` 需要成功结果中有原生 session，工作目录和 CLI 沿用原任务。会话被原生 CLI 清除后无法恢复。多个任务有依赖时，检查前置任务 state 为 done，再把必要的 reply 传给下一步。
- `~/.cli-subagent/jobs` 保存任务参数、目录、会话 ID、回复或错误片段，可能含敏感信息。任务原文通过进程间通信传递，目标 CLI 可自行保存会话。记录不会自动删除，清理已完成记录也会移除对应的续接入口。可用环境变量 `CLI_SUBAGENT_HOME` 指向独立的绝对路径。
- 输出 JSON。done 表示收到正常回复，仍需核实实际工作。failed、timeout、cancelled、output_limit、lost 分别表示失败、超时、取消、输出超过限制、后台进程丢失。若提示缺少 CLI，请检查启动配置。Windows 支持 exe 和标准 npm cmd、ps1 启动器。

## 验证与来源

`node --test tests/cli.test.mjs tests/dsh.test.mjs tests/plugins.test.mjs tests/zcode.test.mjs` 使用临时目录和模拟 CLI，不访问模型。运行 `node --test tests/live.test.mjs` 默认跳过联网测试。设置 `$env:CLI_SUBAGENT_LIVE="1"` 后运行该测试会向每个 CLI 发出两次真实请求，消耗账户额度并留下原生会话。测试从临时目录发起，不读取插件的日常默认配置。

任务 ID、异步收集与原生会话续接借鉴 [Cospan](https://github.com/keli-wen/cospan)。[Pi 适配参考](https://github.com/kj1534/cospan/blob/master/src/runtime/drivers/pi.mjs)使用 JSON 事件流。CodeBuddy 适配根据本机命令行接口实现。运行时不依赖 Cospan 或 Orca。

## 安装到 DeepSeek Harness (DSH)

适用于 DSH 0.3.0-rc.4。安装需在 PATH 上提供 pnpm。推荐先从本地检出验证。在仓库根目录运行：

```powershell
dsh plugin --profile desktop add "$((Get-Location).Path)"
```

重新打开 DSH Desktop 会话，调用 `cli-subagent-delegate`，例如「用 Pi 只读检查当前项目的测试入口，不修改文件」。`cli-subagent-setup` 只能由用户显式选择。若使用其他 DSH profile，把 desktop 换成相应 profile 名。目标 CLI 的安装与登录按官网准备（`setup` 技能可先检测并在用户确认后协助安装）；登录完成后按需配置模型。

DSH 版只注册技能，复用 Codex 版的脚本和说明，不注册 DSH 原生 subagent provider，也不会修改 CLI 默认权限。运行需要宿主可用的 shell；派发的任务会使用目标 CLI 自己的权限，不要把宿主权限和目标 CLI 权限视为相同。
