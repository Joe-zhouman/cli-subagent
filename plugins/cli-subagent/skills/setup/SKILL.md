---
name: setup
description: 用户手动设置或查看 cli-subagent 的启动路径、环境变量和本机默认值。
disable-model-invocation: true
---

仅在用户主动调用时执行。从当前技能目录定位 `../delegate/scripts/cli.mjs`，下文用 `<脚本>` 代表绝对路径。若 node 不在 PATH，用已确认的 Node 绝对路径启动。

先执行 `node "<脚本>" setup` 查看已有默认值，执行 `node "<脚本>" --help` 获取各 CLI 的取值。用户未指定要修改的字段时，列出当前设置并询问目标 CLI 和想改的值。不要替用户挑选模型或放宽权限。

配置启动程序、固定参数、NVM 路径或环境变量时，先读[启动配置](references/launch.md)。确认路径和用户指定的值后再写入。密钥只引用已有环境变量名。修改后用 `doctor <cli>` 验证，不更改系统 PATH 或全局 Node 版本。

只传用户明确指定的字段。例如：

```powershell
node "<脚本>" setup pi --model "provider/model" --effort high --permission readonly
node "<脚本>" setup agy --effort inherit
node "<脚本>" setup codebuddy --reset
```

inherit 仅清除对应字段，--reset 清除整个目标 CLI 的默认值。修改前说明 bypass、bypassPermissions 或 dangerously-skip-permissions 会放宽审批。完成后运行 `setup <cli>` 核实并汇报。只写插件的用户级配置，不修改 CLI 自身的设置或凭据。
