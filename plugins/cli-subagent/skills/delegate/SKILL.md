---
name: delegate
description: 当用户要求通过本机 agy、Pi 或 CodeBuddy 执行任务、并行检查、继续已有会话或查询后台任务时使用。
---

以本文件所在目录为基准，定位 `scripts/cli.mjs`，用绝对路径执行。保留用户项目的工作目录。以下用 `<脚本>` 代表脚本路径。若 node 不在 PATH，用本机已确认的 Node 可执行文件绝对路径启动脚本。

1. 按用户指定的 CLI 和任务边界派发。未指定目标时，用 `node "<脚本>" doctor` 查看可用 CLI，结合用户要求选择。不要向多个服务重复发送同一份资料，除非用户要求对比。
2. 直接执行 `node "<脚本>" run pi "检查测试失败的原因，只返回证据和建议" --cwd "<项目目录>"`。把 pi 换成 agy 或 codebuddy 即可。复杂任务用 `--file "<UTF-8 文件>"` 替换任务文本。
3. 耗时任务加 `--bg`，记录返回的 id。并行时分别启动独立任务，再逐个收集结果。避免不同任务同时修改同一文件。前置任务成功后再派发依赖任务。
4. 用 `node "<脚本>" wait <id> --timeout 60` 等待。返回 running 表示任务仍在执行，可继续等待。用 `status <id>` 查询、`list` 找回 ID、`cancel <id>` 停止。不要因等待超时重复派发。
5. 仅在 state 为 done 时采用 reply，核对关键结论和文件变更。失败时检查 error 和 diagnostic，转述前去除敏感信息。要追问时用 `node "<脚本>" resume <id> "补充问题"`，后续使用新返回的 id。

如用户有特殊调用要求或遇到兼容性问题，阅读[进阶调用](references/advanced.md)。
