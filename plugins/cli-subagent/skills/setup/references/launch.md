# 自定义启动方式

先运行 `doctor <cli>`。若当前终端能调用目标程序，可用 PowerShell 的 `Get-Command pi,pi.cmd,node,agy,codebuddy.cmd -ErrorAction SilentlyContinue` 查看实际位置。不要把交互式终端里的别名或函数当作程序路径。确认用户希望固定版本还是跟随 NVM 切换。

以下示例从仓库根目录运行。在已安装的技能里，将 `$cli` 改为相对本文件的 `../../delegate/scripts/cli.mjs` 的绝对路径。如果启动插件本身的 Node 也不在 PATH，使用 `& "完整路径\node.exe" $cli ...`。子进程配置在脚本启动后才生效。

~~~powershell
$cli = './plugins/cli-subagent/skills/delegate/scripts/cli.mjs'

# 独立程序，路径可以含空格
node $cli setup agy --command 'D:\Tools\agy.exe'

# Windows NVM 固定某个版本，入口以实际 npm 安装为准
$nodeDir = Join-Path $env:NVM_HOME 'v22.17.0'
$entry = Join-Path $env:APPDATA 'npm\node_modules\@earendil-works\pi-coding-agent\dist\bundle\cli.js'
node $cli setup pi --command "$nodeDir\node.exe" --arg $entry --prepend-path $nodeDir

# 使用当前 NVM 链接和全局 npm 包所在目录
node $cli setup codebuddy --prepend-path $env:NVM_SYMLINK --prepend-path "$env:APPDATA\npm"

# 一个普通值和一个动态引用
node $cli setup pi --env 'PI_CODING_AGENT_DIR=D:\Profiles\pi' --env-from 'OPENAI_API_KEY=MY_PI_KEY'
node $cli doctor pi
~~~

示例中的目录和变量须真实存在。Windows 也可直接传标准 npm 的 .cmd 或 .ps1 路径。脚本依次查找包装器同目录、该 CLI 的 PATH 和当前脚本的 Node。若需要准确锁定运行时，显式传 Node 和入口文件。macOS/Linux 可将 NVM 的版本目录（如 `~/.nvm/versions/node/v22.17.0/bin`，先展开为绝对路径）传给 `--prepend-path`。无需执行 nvm use。

- `--command` 是程序名或绝对路径，不解析 shell 语句。每个 `--arg` 只传一个参数，以短横开头用 `--arg=--profile`。重复的 `--arg` 和 `--prepend-path` 分别整体替换旧列表，顺序不变。重新指定程序会清空旧固定参数。原生任务参数排在固定参数之后。
- `--env`、`--env-from` 按变量名增量更新。前者明文保存在本地 JSON 中，查看时隐藏值。后者只保存来源名，每次从启动脚本的父进程读取，来源不存在会报错。不要把密钥写入参数、聊天或普通配置。CLI 自己的输出仍可能包含敏感信息。
- `--unset-env NAME` 删除覆盖并恢复父进程继承。`--clear-args`、`--clear-path` 分别移除固定参数和前置目录。`--command inherit` 恢复目标 CLI 名并清空固定参数。只有 `--reset` 会连同模型、权限等一起重置。
- 这些设置只影响指定 CLI 的子进程。doctor、run 和 resume 都读取当前配置。doctor 只检查启动和版本，不验证登录。
