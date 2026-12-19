# 进阶调用

仅在用户明确要求时调整本次调用。不要自动扩大权限或修改持久设置。
`run` 和 `resume` 都支持 `--model`、`--effort`、`--permission`。每个字段独立合并，单次参数优先，其次是该 CLI 的本地默认值，最后交给原生 CLI。单次传 `inherit` 可略过该字段的本地设置。续接时重新读取当前默认值，原生会话自身也可能保留设置。

```powershell
node "<脚本>" run pi "分析失败原因" --model "provider/model" --effort high --permission readonly --dry-run
node "<脚本>" resume <id> "核对输出" --permission inherit
```

`--dry-run` 只显示工作目录和参数，不校验模型可用性。脚本的 `--help` 列出全部可选值。

| CLI | 权限映射 | 推理强度 |
| --- | --- | --- |
| agy | plan、accept-edits、auto 传给 --mode。sandbox 启用 --sandbox。bypass 传 --dangerously-skip-permissions | --effort |
| pi | readonly 只启用 read、grep、find、ls。no-tools 禁用工具。两者都带 --no-mcp | --thinking |
| codebuddy | dangerously-skip-permissions 传 --dangerously-skip-permissions；其余原样传给 --permission-mode，包括区分大小写的 acceptEdits、dontAsk、bypassPermissions | --effort |

Pi 的工具筛选不提供操作系统隔离，扩展仍可能执行代码。plan 也不能作为文件系统隔离保证。涉及绕过审批的选项只在用户明确指定时使用。CLI 拒绝操作时报告原因，禁止自动切换为宽松模式。

若参数或输出与本机版本不一致，继续查看[原生命令](native.md)。
