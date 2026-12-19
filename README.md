# cli-subagent

用一个 Node.js 脚本调用本机已安装并登录的 agy、Pi 和 CodeBuddy。需要 Node.js 22 或更新版本，无需 npm install。插件包含通用清单和 Codex 清单。直接在本目录执行以下命令即可使用脚本。

## 首次使用

```powershell
node scripts/cli.mjs doctor
node scripts/cli.mjs --help
node scripts/cli.mjs setup
node scripts/cli.mjs run pi "说明当前项目的测试入口" --dry-run
```

`doctor` 检查版本。去掉 `--dry-run` 才会向目标 CLI 提交任务，可能消耗对应账户额度。工作目录默认为调用脚本时所在的目录。脚本通过标准输入传递任务，支持中文、多行和引号。

## 用户设置

可手动调用插件的 `setup` 技能，也可直接运行命令。以下示例按需选择。

```powershell
node scripts/cli.mjs setup agy --permission sandbox
node scripts/cli.mjs setup pi --model "provider/model" --effort high --permission readonly
node scripts/cli.mjs setup codebuddy --permission plan
node scripts/cli.mjs setup pi --effort inherit
node scripts/cli.mjs setup codebuddy --reset
```

将 provider/model 换成实际模型。首次使用无需设置，插件不会主动指定模型、推理强度或权限。每次只更新传入字段。配置位于 `~/.cli-subagent/config.json`，跨项目共享。设置技能声明禁止隐式调用，具体由宿主执行。单次覆盖和权限含义见[进阶调用](skills/delegate/references/advanced.md)。

## 编排示例

下例从 PowerShell 同时启动两个独立任务，再收集结果。默认会使用各自已有的权限。处理敏感项目时先确认服务和可访问范围。

```powershell
$a = node scripts/cli.mjs run agy "只读检查文档中的过期路径" --bg | ConvertFrom-Json
$b = node scripts/cli.mjs run codebuddy "只读检查测试覆盖范围" --bg | ConvertFrom-Json
node scripts/cli.mjs list
node scripts/cli.mjs wait $a.id
node scripts/cli.mjs wait $b.id
node scripts/cli.mjs resume $b.id "列出最优先补的三个测试"
```

- `run` 默认前台等待。后台任务由独立进程管理，不需要常驻服务。每个任务启动一个 CLI，调用方控制并发数。并行写入请用独立目录。
- `status ID` 查询状态，`cancel ID` 请求终止进程树，不会撤销已写入的文件。`run --timeout 120` 限制执行时长，`wait --timeout 120` 仅限制本次等待。默认不限时。
- `resume` 需要成功结果中有原生 session，工作目录和 CLI 沿用原任务。会话被原生 CLI 清除后无法恢复。多个任务有依赖时，检查前置任务 state 为 done，再把必要的 reply 传给下一步。
- `~/.cli-subagent/jobs` 保存任务参数、目录、会话 ID、回复或错误片段，可能含敏感信息。任务原文通过进程间通信传递，目标 CLI 可自行保存会话。记录不会自动删除，清理已完成记录也会移除对应的续接入口。可用环境变量 `CLI_SUBAGENT_HOME` 指向独立的绝对路径。
- 输出 JSON。done 表示收到正常回复，仍需核实实际工作。failed、timeout、cancelled、output_limit、lost 分别表示失败、超时、取消、输出超过限制、后台进程丢失。若提示缺少 CLI，请检查 PATH。Windows 支持 exe 和标准 npm cmd 启动器。

## 验证与来源

`node --test tests/cli.test.mjs` 使用临时目录和模拟 CLI，不访问模型。真实安装可用 doctor 和各自的 --help 检查。

任务 ID、异步收集与原生会话续接借鉴 [Cospan](https://github.com/keli-wen/cospan)。[Pi 适配参考](https://github.com/kj1534/cospan/blob/master/src/runtime/drivers/pi.mjs)使用 JSON 事件流。CodeBuddy 适配根据本机命令行接口实现。运行时不依赖 Cospan 或 Orca。
