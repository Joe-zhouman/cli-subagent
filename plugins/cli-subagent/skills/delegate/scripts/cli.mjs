#!/usr/bin/env node
import { existsSync, mkdirSync, readFileSync, readdirSync, renameSync, statSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join, resolve, delimiter, dirname, isAbsolute } from 'node:path';
import { parseArgs } from 'node:util';
import { fork, spawn, spawnSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { setTimeout as sleep } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';

const home = resolve(process.env.CLI_SUBAGENT_HOME || join(homedir(), '.cli-subagent'));
const jobs = join(home, 'jobs');
const config = join(home, 'config.json');
const windows = process.platform === 'win32';
const choices = {
  agy: { permission: 'plan accept-edits auto sandbox bypass', effort: 'none low medium high xhigh max' },
  pi: { permission: 'readonly no-tools', effort: 'off minimal low medium high xhigh max' },
  codebuddy: { permission: 'default plan acceptEdits dontAsk auto bypassPermissions dangerously-skip-permissions', effort: 'minimal low medium high xhigh max' },
};
const help = `cli-subagent · node scripts/cli.mjs <命令> [参数]
  doctor [CLI]                     用实际启动配置检查版本
  setup [CLI]                      查看本地默认值
  setup CLI [--model ID] [--effort LEVEL] [--permission MODE]
                                   只更新指定字段，填 inherit 清除该项
  setup CLI --command 程序 [--arg 固定参数 ...]  可用绝对路径，参数按顺序传递
  setup CLI --prepend-path 目录    在本 CLI 的 PATH 前添加目录，可重复
  setup CLI --env NAME=值          设置子进程环境变量，可重复，明文保存
  setup CLI --env-from NAME=来源   每次从父环境读取，适合密钥
  setup CLI --unset-env NAME       删除指定覆盖，恢复继承
  setup CLI --clear-args | --clear-path   清空固定参数或前置目录
  setup CLI --reset                清除该 CLI 的全部默认值
  run CLI "任务" [--cwd DIR] [--bg] [--timeout 秒]
  resume ID "追问" [--bg] [--timeout 秒]   沿用原工作目录和会话
  list                             列出最近 30 个任务
  status ID | wait ID [--timeout 秒] | cancel ID
  help | --help                    显示帮助

run / resume 支持 --file UTF8文件 或 --file - 从标准输入读取，替代位置参数。
--bg 立即返回任务 ID。默认前台等待。wait 超时只结束等待，任务超时则终止进程。
--dry-run 预览原生命令参数，不执行。可用 model、effort、permission 单次覆盖，不写回。
所有命令输出 JSON（帮助除外）。退出码 0 成功，1 任务未成功，2 用法或本地错误。
未配置的字段沿用 CLI 自身行为。bypass、bypassPermissions 和 dangerously-skip-permissions 会放宽权限。
${Object.entries(choices).map(([cli,c]) => cli+'\n  permission  '+c.permission+'\n  effort      '+c.effort).join('\n')}
配置：${config}
任务：${jobs}`;

function check(ok, message) { if (!ok) throw new Error(message); }
function print(value) { console.log(JSON.stringify(value, null, 2)); }
function read(path) { return JSON.parse(readFileSync(path, 'utf8').replace(/^\uFEFF/, '')); }
function save(path, value) {
  const tmp = path + '.' + randomUUID();
  writeFileSync(tmp, JSON.stringify(value, null, 2), { mode: 0o600 });
  renameSync(tmp, path);
}
function target(cli) {
  check(Object.hasOwn(choices, cli), 'CLI 必须是 agy、pi 或 codebuddy');
  return cli;
}
const fields = ['model','effort','permission'];
const multi = ['arg','prepend-path','env','env-from','unset-env'];
const switches = ['reset','clear-args','clear-path'];
const envKey = name => windows ? name.toUpperCase() : name;
function variable(name) {
  check(/^[A-Za-z_][A-Za-z0-9_]*$/.test(name), '环境变量名无效');
  return envKey(name);
}
function configure(current = {}, v) {
  const launch = {...current};
  if (v.command !== undefined) {
    check(v.command.trim() && (isAbsolute(v.command) || !/[\\/]/.test(v.command)), '程序请使用绝对路径或命令名');
    if (v.command === 'inherit') delete launch.command;
    else launch.command = v.command;
    delete launch.args;
  }
  check(!(v.arg && v['clear-args']) && !(v['prepend-path'] && v['clear-path']), '不能同时设置和清空同一字段');
  if (v.arg) launch.args = v.arg;
  if (v['clear-args']) delete launch.args;
  if (v['prepend-path']) {
    check(v['prepend-path'].every(p => isAbsolute(p) && !p.includes(delimiter)), '前置目录需要独立的绝对路径');
    launch.paths = v['prepend-path'];
  }
  if (v['clear-path']) delete launch.paths;
  const env = Object.assign(Object.create(null),launch.env);
  for (const key of ['env','env-from']) {
    for (const item of v[key] || []) {
      const i = item.indexOf('=');
      check(i > 0,'需要 NAME=VALUE');
      const value = item.slice(i+1);
      env[variable(item.slice(0,i))] = key === 'env' ? value : {from:variable(value)};
    }
  }
  for (const name of v['unset-env'] || []) delete env[variable(name)];
  if (Object.keys(env).length) launch.env = env;
  else delete launch.env;
  return launch;
}
function show(value) {
  console.log(JSON.stringify(value,(key,item) => key === 'env'
    ? Object.fromEntries(Object.entries(item).map(([k,v]) => [k,typeof v === 'string' ? '***' : v]))
    : item,2));
}
function merge(cli, current, updates) {
  const {launch,...next} = current || {};
  for (const key of fields) {
    if (updates[key] === 'inherit') delete next[key];
    else if (updates[key] !== undefined) next[key] = updates[key];
  }
  for (const [key,value] of Object.entries(next)) {
    check(fields.includes(key) && typeof value === 'string' && /^[^\s-][^\s\0]*$/u.test(value), '无效配置字段或值：'+key);
    if (key !== 'model') check(choices[cli][key].split(' ').includes(value), key+' 可选值：'+choices[cli][key]);
  }
  const start = configure(launch,updates);
  if (Object.keys(start).length) next.launch = start;
  return next;
}

// The worker receives this profile over IPC. Never put launch settings in job JSON.
function invocation(cli, launch = {}) {
  const env = Object.create(null);
  for (const [key,value] of Object.entries(process.env)) env[envKey(key)] = value;
  for (const [key,value] of Object.entries(launch.env || {})) {
    if (typeof value === 'string') env[key] = value;
    else {
      check(process.env[value.from] !== undefined,'缺少父环境变量 '+value.from);
      env[key] = process.env[value.from];
    }
  }
  if (launch.paths) env.PATH = [...launch.paths,env.PATH].filter(Boolean).join(delimiter);
  const command = launch.command || cli;
  const prefix = launch.args || [];
  if (!windows) return {cmd:command,prefix,env};

  // Resolve standard npm wrappers without passing any arguments through cmd.exe.
  const dirs = (env.PATH || '').split(delimiter).map(d => d.replaceAll('"','')).filter(isAbsolute);
  const bases = isAbsolute(command) ? [command] : dirs.map(d => join(d,command));
  for (const base of bases) {
    const exact = /\.(exe|cmd|ps1)$/i.test(base);
    const exe = exact ? base : base+'.exe';
    if (/\.exe$/i.test(exe) && existsSync(exe)) return {cmd:exe,prefix,env};
    const shim = exact ? base : base+'.cmd';
    if (!/\.(cmd|ps1)$/i.test(shim) || !existsSync(shim)) continue;
    const dir = dirname(shim);
    const match = readFileSync(shim,'utf8').match(/"(?:%dp0%|\$basedir)[\\/](node_modules[^"]+)"/i);
    if (match && existsSync(join(dir,match[1]))) {
      const node = [dir,...dirs].map(d => join(d,'node.exe')).find(existsSync) || process.execPath;
      return {cmd:node,prefix:[join(dir,match[1]),...prefix],env};
    }
  }
  throw new Error('无法启动 '+command+'，请用 setup '+cli+' --command 指定程序或 Node 及入口文件');
}
function argsFor(cli, {model,effort,permission}, session) {
  const args = cli === 'pi' ? ['--mode','json','-p'] : ['--output-format','json'];
  if (cli === 'codebuddy') args.push('-p');
  if (session) args.push({agy:'--conversation',pi:'--session',codebuddy:'--resume'}[cli],session);
  if (model) args.push('--model',model);
  if (effort) args.push(cli === 'pi' ? '--thinking' : '--effort',effort);
  if (permission) {
    if (cli === 'pi') args.push(...(permission === 'readonly' ? ['--tools','read,grep,find,ls'] : ['--no-tools']), '--no-mcp');
    if (cli === 'codebuddy') {
      if (permission === 'dangerously-skip-permissions') args.push('--dangerously-skip-permissions');
      else args.push('--permission-mode', permission);
    }
    if (cli === 'agy') {
      if (permission === 'sandbox') args.push('--sandbox');
      else if (permission === 'bypass') args.push('--dangerously-skip-permissions');
      else args.push('--mode',permission);
    }
  }
  return args;
}

function parseReply(cli, raw) {
  if (cli === 'pi') {
    let session, last;
    for (const line of raw.split(/\r?\n/)) {
      if (!line.trim()) continue;
      let e;
      try { e = JSON.parse(line); } catch { continue; }
      if (e.type === 'agent_settled') check(!e.aborted,'Pi 已中止');
      if (e.type === 'session') session = e.id;
      if (e.type === 'message_end' && e.message?.role === 'assistant') last = e.message;
      if (e.type === 'agent_end') last = e.messages?.findLast(m => m.role === 'assistant') ?? last;
    }
    check(last && !['error','aborted','length','toolUse'].includes(last.stopReason), last?.errorMessage || 'Pi 未正常结束：'+(last?.stopReason || '无回复'));
    return {session, reply:last.content.filter(b => b.type === 'text').map(b => b.text).join('\n')};
  }
  let data;
  try { data = JSON.parse(raw); }
  catch { throw new Error(cli+' 返回了无效 JSON'); }
  if (cli === 'agy') {
    const body = data.result ?? data;
    check(!body.error && body.status !== 'ERROR', body.error?.message || body.error || 'agy 请求失败');
    return {session:body.conversation_id, reply:body.response};
  }
  // CodeBuddy can return a transcript. Only extract its terminal result.
  if (Array.isArray(data)) data = data.findLast(event => event?.type === 'result');
  check(data && typeof data === 'object', 'CodeBuddy 缺少最终结果事件');
  check(!data.is_error && !data.error && (!data.subtype || data.subtype === 'success'), data.result || data.error?.message || data.error || 'CodeBuddy 请求失败');
  return {session:data.session_id,reply:data.result};
}

function jobPath(id) {
  check(/^[0-9a-f]{8}-[0-9a-f-]{27}$/.test(id), '任务 ID 无效');
  return join(jobs,id+'.json');
}
function status(id) {
  const job = read(jobPath(id));
  if (job.state === 'running') {
    try { process.kill(job.worker,0); }
    catch (e) { if (e.code === 'ESRCH') return {...job,state:'lost',error:'后台进程已退出，未收到最终结果'}; }
  }
  return job;
}
function cancel(id) { writeFileSync(jobPath(id)+'.cancel',''); }
async function wait(id, seconds) {
  const deadline = seconds ? Date.now()+seconds*1000 : Infinity;
  while (true) {
    const job = status(id);
    if (job.state !== 'running' || Date.now() >= deadline) {
      if (job.state !== 'done') process.exitCode = 1;
      return print(job);
    }
    await sleep(300);
  }
}
async function worker({job,prompt,timeout,profile}) {
  const path = jobPath(job.id);
  job.worker = process.pid;
  job.state = 'running';
  save(path,job);
  process.send('ready');
  process.disconnect();
  let stdout = '', stderr = '', reason, timer, child;
  function stop(state) {
    if (reason || !child?.pid) return;
    reason = state;
    if (windows) {
      const killed = spawnSync('taskkill.exe',['/PID',String(child.pid),'/T','/F'],{windowsHide:true});
      if (killed.status !== 0) child.kill();
    } else {
      try { process.kill(-child.pid,'SIGKILL'); } catch { child.kill(); }
    }
  }
  try {
    const {cmd,prefix,env} = invocation(job.cli,profile);
    child = spawn(cmd,[...prefix,...job.args],{env,cwd:job.cwd,windowsHide:true,detached:!windows});
    child.stdout.setEncoding('utf8').on('data',data => {
      stdout += data;
      if (stdout.length > 32*1024*1024) stop('output_limit');
    });
    child.stderr.setEncoding('utf8').on('data',data => { stderr = (stderr+data).slice(-4096); });
    child.stdin.on('error',e => { stderr += e.message; });
    child.stdin.end(prompt);
    const deadline = timeout ? Date.now()+timeout*1000 : Infinity;
    timer = setInterval(() => {
      if (existsSync(path+'.cancel')) stop('cancelled');
      else if (Date.now() >= deadline) stop('timeout');
    },200);
    job.exitCode = await new Promise((resolve,reject) => child.once('error',reject).once('close',resolve));
    check(!reason,reason);
    check(job.exitCode === 0,'CLI 退出码 '+job.exitCode);
    const result = parseReply(job.cli,stdout);
    check(typeof result.reply === 'string' && result.reply.trim(),'未收到文本结果');
    Object.assign(job,result,{state:'done'});
  } catch (error) {
    job.state = reason || 'failed';
    job.error = error.message;
    if (stderr) job.diagnostic = stderr.slice(-2000);
  } finally {
    clearInterval(timer);
    job.finished = new Date().toISOString();
    save(path,job);
  }
}

async function launch(request) {
  const proc = fork(fileURLToPath(import.meta.url),[],{detached:true,stdio:['ignore','ignore','ignore','ipc'],windowsHide:true});
  await new Promise((resolve,reject) => {
    proc.once('error',reject);
    proc.once('exit',() => reject(new Error('后台启动失败')));
    proc.once('message',resolve);
    proc.send(request);
  });
  proc.unref();
}
async function main() {
  const {values:v,positionals:[command,...pos]} = parseArgs({allowPositionals:true,options:{
    ...Object.fromEntries([...fields,'command','file','cwd','timeout'].map(k => [k,{type:'string'}])),
    ...Object.fromEntries(multi.map(k => [k,{type:'string',multiple:true}])),
    ...Object.fromEntries(switches.map(k => [k,{type:'boolean'}])),
    bg:{type:'boolean'},'dry-run':{type:'boolean'},help:{type:'boolean',short:'h'}
  }});
  if (v.help || !command || command === 'help') return console.log(help);
  const run = command === 'run' || command === 'resume';
  const allowed = run ? [...fields,'file','bg','dry-run','timeout',...(command === 'run'?['cwd']:[])]
    : command === 'setup' ? [...fields,'command',...multi,...switches] : command === 'wait' ? ['timeout'] : [];
  for (const key of Object.keys(v)) check(allowed.includes(key),'该命令不支持 --'+key);
  const timeout = Number(v.timeout);
  if (v.timeout !== undefined) check(Number.isFinite(timeout) && timeout > 0,'超时必须是正秒数');
  const [name,text] = pos;
  if (command === 'list') check(!pos.length,'无需参数');
  if (command === 'doctor') {
    check(pos.length <= 1,'doctor 最多指定一个 CLI');
    const defaults = existsSync(config) ? read(config) : {};
    return print((name ? [target(name)] : Object.keys(choices)).map(cli => {
      try {
        const {cmd,prefix,env} = invocation(cli,defaults[cli]?.launch);
        const r = spawnSync(cmd,[...prefix,'--version'],{env,encoding:'utf8',timeout:15000,windowsHide:true});
        check(r.status === 0,r.error?.message || r.stderr || '版本检查失败');
        return {cli,cmd,version:(r.stdout || r.stderr).trim()};
      } catch(e) { process.exitCode = 1; return {cli,error:e.message}; }
    }));
  }
  if (command === 'list') {
    const ids = existsSync(jobs) ? readdirSync(jobs).filter(f => f.endsWith('.json')).map(f => f.slice(0,-5)) : [];
    return print(ids.map(status).sort((a,b) => b.started.localeCompare(a.started)).slice(0,30)
      .map(({id,cli,state,cwd,started}) => ({id,cli,state,cwd,started})));
  }
  if (['wait','cancel','status'].includes(command)) {
    check(pos.length === 1,'需要一个任务 ID');
    if (command === 'status') return print(status(name));
    if (command === 'cancel' && status(name).state === 'running') cancel(name);
    return wait(name,command === 'cancel'?10:timeout);
  }
  check(run || command === 'setup','未知命令，请用 --help');
  const defaults = existsSync(config) ? read(config) : {};
  if (command === 'setup') {
    check(pos.length <= 1,'setup 一次只设置一个 CLI');
    if (name) target(name);
    if (!Object.keys(v).length) return show(name ? defaults[name] || {} : defaults);
    target(name);
    check(!v.reset || Object.keys(v).length === 1,'--reset 不能与其他设置混用');
    const next = v.reset ? {} : merge(name,defaults[name],v);
    if (Object.keys(next).length) defaults[name] = next;
    else delete defaults[name];
    mkdirSync(home,{recursive:true,mode:0o700});
    save(config,defaults);
    return show(next);
  }
  check(pos.length === (v.file === undefined ? 2 : 1),'需要指定 CLI 或任务 ID，并提供一条任务文本或 --file');
  const parent = command === 'resume' ? status(name) : null;
  if (parent) check(parent.state === 'done' && typeof parent.session === 'string' && /^[\w-]+$/.test(parent.session),'该任务没有可续接的会话');
  const cli = target(parent?.cli ?? name);
  const cwd = parent?.cwd ?? resolve(v.cwd ?? '.');
  check(statSync(cwd).isDirectory(),'工作目录无效');
  const args = argsFor(cli,merge(cli,defaults[cli],v),parent?.session);
  if (v['dry-run']) return print({cli,cwd,args});
  const prompt = text ?? readFileSync(v.file === '-' ? 0 : v.file,'utf8').replace(/^\uFEFF/,'');
  check(prompt.trim(),'任务不能为空');
  mkdirSync(jobs,{recursive:true,mode:0o700});
  const id = randomUUID();
  const job = {id,cli,cwd,args,parent:parent?.id,started:new Date().toISOString()};
  await launch({job,prompt,timeout,profile:defaults[cli]?.launch});
  if (v.bg) return print({id,cli});
  process.once('SIGINT',() => cancel(id));
  return wait(id);
}
if (process.send) process.once('message',worker);
else main().catch(error => { console.error(JSON.stringify({error:error.message})); process.exitCode = 2; });
