---
name: setup
description: 用户手动设置或查看 cli-subagent 的启动路径、环境变量和本机默认值。
disable-model-invocation: true
---

仅在用户主动调用时执行。从当前技能目录定位 `../delegate/scripts/cli.mjs`，下文用 `<脚本>` 代表绝对路径。若 node 不在 PATH，用已确认的 Node 绝对路径启动。

## 先检测路径

先运行 `node "<脚本>" doctor <cli>` 检查目标 CLI 的启动路径，再运行 `node "<脚本>" setup` 查看已有默认值，运行 `node "<脚本>" --help` 获取各 CLI 的取值。需要核对实际位置时，Windows 用 `Get-Command` / `where.exe`，macOS/Linux 用 `command -v`；不要把交互式终端别名或函数当作程序路径。

若未检测到目标 CLI：

1. 先询问用户本机是否已经安装该 CLI（可能装在自定义目录、NVM 其他版本或未加入 PATH）。若已安装，定位程序后按[启动配置](references/launch.md)用 `--command` 或 `--prepend-path` 配置，不要重复安装。
2. 用户确认未安装并同意安装时，按官网安装命令帮助安装；先说明将执行的命令与全局安装影响，安装后运行 `doctor <cli>` 验证。若新入口不在 PATH，用 `--command`/`--prepend-path` 配置，不要擅自更改系统 PATH 或全局 Node 版本。登录、API key 与权限确认仍由用户完成。

官网安装信息：

- Pi（<https://pi.dev/>）：`npm install -g --ignore-scripts @earendil-works/pi-coding-agent`；官网另有 Windows `powershell -c "irm https://pi.dev/install.ps1 | iex"`、macOS/Linux `curl -fsSL https://pi.dev/install.sh | sh`。
- CodeBuddy（<https://www.codebuddy.ai/cli>）：`npm install -g @tencent-ai/codebuddy-code`（需 Node.js ≥ 18.20；官网另有原生安装器）。验证 `codebuddy --version`。
- Antigravity CLI `agy`（<https://antigravity.google/docs/getting-started/?tab=cli>）：Windows PowerShell `irm https://antigravity.google/cli/install.ps1 | iex`（默认目录 `%LOCALAPPDATA%\agy\bin`），macOS/Linux `curl -fsSL https://antigravity.google/cli/install.sh | bash`。验证 `agy --version`。

## 修改默认值

用户未指定要修改的字段时，列出当前设置并询问目标 CLI 和想改的值。不要替用户挑选模型或放宽权限。

不知道模型 ID 时不要猜测：先查官网或官方文档，或在 CLI 内查看可用模型（例如 Pi 内 `/model`、`codebuddy --help` 的 `--model` 支持列表、`agy --help`），确认 `provider/model` 或模型 ID 后再写入。官网地址见上。

配置启动程序、固定参数、NVM 路径或环境变量时，先读[启动配置](references/launch.md)。确认路径和用户指定的值后再写入。密钥只引用已有环境变量名。修改后用 `doctor <cli>` 验证，不更改系统 PATH 或全局 Node 版本。

只传用户明确指定的字段。例如：

```powershell
node "<脚本>" setup pi --model "provider/model" --effort high --permission readonly
node "<脚本>" setup agy --effort inherit
node "<脚本>" setup codebuddy --reset
```

inherit 仅清除对应字段，--reset 清除整个目标 CLI 的默认值。修改前说明 bypass、bypassPermissions 或 dangerously-skip-permissions 会放宽审批。完成后运行 `setup <cli>` 核实并汇报。只写插件的用户级配置，不修改 CLI 自身的设置或凭据。
