import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, mkdirSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, delimiter } from 'node:path';
import { fileURLToPath } from 'node:url';

const script = fileURLToPath(new URL('../plugins/cli-subagent/skills/delegate/scripts/cli.mjs',import.meta.url));
const win = process.platform === 'win32';
const fake = `#!/usr/bin/env node
const fs = require('node:fs');
const cli = require('node:path').basename(process.argv[1],'.cjs');
const prompt = fs.readFileSync(0,'utf8');
const say = value => console.log(JSON.stringify(value));
if (prompt === 'slow') setTimeout(() => {},20000);
else if (prompt === 'missing') say([{type:'message',text:'private'}]);
else if (prompt === 'bad') say({is_error:true,result:'denied'});
else if (prompt === 'crash') process.exit(7);
else if (cli === 'agy') say({conversation_id:'agy-1',status:'DONE',response:prompt});
else if (cli === 'pi') {
  say({type:'session',id:'pi-1'});
  say({type:'message_end',message:{role:'assistant',content:[{type:'thinking',text:'hidden'},{type:'text',text:prompt}],stopReason:'stop'}});
  say({type:'agent_settled',aborted:prompt === 'abort'});
} else say([{type:'message',text:'private'},{type:'result',session_id:'cb-1',subtype:'success',result:prompt}]);
`;
function fixture(t) {
  const dir = mkdtempSync(join(tmpdir(),'cli 测试 '));
  t.after(() => rmSync(dir,{recursive:true,force:true,maxRetries:4}));
  mkdirSync(join(dir,'node_modules'));
  for (const name of ['agy','pi','codebuddy']) {
    if (win) writeFileSync(join(dir,name+'.cmd'),'"%dp0%\\node_modules\\'+name+'.cjs"');
    writeFileSync(win ? join(dir,'node_modules',name+'.cjs') : join(dir,name),fake,{mode:0o755});
  }
  const env = {...process.env,CLI_SUBAGENT_HOME:dir};
  const key = Object.keys(env).find(k => k.toLowerCase() === 'path');
  env[key] = dir+delimiter+env[key];
  return (args,expected=0,input='') => {
    const r = spawnSync(process.execPath,[script,...args],{env,cwd:dir,input,encoding:'utf8',timeout:10000});
    assert.equal(r.status,expected,String(r.error || r.stderr || r.stdout));
    return JSON.parse(r.stdout || r.stderr);
  };
}

test('defaults, partial changes and one-shot overrides',t => {
  const call = fixture(t);
  for (const cli of ['agy','pi','codebuddy']) {
    const args = call(['run',cli,'test','--dry-run']).args;
    assert.deepEqual(args,cli === 'pi'?['--mode','json','-p']:cli === 'agy'?['--output-format','json']:['--output-format','json','-p']);
  }
  call(['setup','pi','--model','a/b','--permission','readonly']);
  call(['setup','pi','--effort','high']);
  assert.deepEqual(call(['run','pi','test','--dry-run','--model','c','--permission','inherit']).args,
    ['--mode','json','-p','--model','c','--thinking','high']);
  assert.deepEqual(call(['setup','pi']),{model:'a/b',permission:'readonly',effort:'high'});
  call(['setup','pi','--permission','auto'],2);
  call(['setup','pi','--reset']);
  assert.deepEqual(call(['setup']),{});
  call(['run','codex','test'],2);
  call(['status','../config'],2);
});
test('stdin, Unicode, session and cwd for all three adapters',t => {
  const call = fixture(t);
  const input = '中文 & "quotes" %PATH%\n--something';
  for (const [cli,flag,session] of [['pi','--session','pi-1'],['agy','--conversation','agy-1'],['codebuddy','--resume','cb-1']]) {
    const job = call(['run',cli,'--file','-','--cwd','node_modules'],0,input);
    assert.equal(job.reply,input);
    const follow = call(['resume',job.id,'again']);
    assert.equal(follow.cwd,job.cwd);
    assert.deepEqual(follow.args.slice(-2),[flag,session]);
  }
  assert.equal(call(['list']).length,6);
});
test('background, bounded wait, cancellation and timeout',t => {
  const call = fixture(t);
  const {id} = call(['run','agy','slow','--bg']);
  assert.equal(call(['wait',id,'--timeout','0.1'],1).state,'running');
  assert.equal(call(['cancel',id],1).state,'cancelled');
  assert.equal(call(['run','pi','slow','--timeout','0.3'],1).state,'timeout');
});
test('protocol and process errors',t => {
  const call = fixture(t);
  const missing = call(['run','codebuddy','missing'],1);
  assert.equal(missing.state,'failed');
  assert.ok(!JSON.stringify(missing).includes('private'));
  assert.equal(call(['run','codebuddy','bad'],1).error,'denied');
  assert.equal(call(['run','pi','abort'],1).state,'failed');
  assert.equal(call(['run','agy','crash'],1).exitCode,7);
});

test('maps native flags without touching unrelated profiles',t => {
  const call = fixture(t);
  call(['setup','agy','--permission','sandbox','--effort','none']);
  call(['setup','codebuddy','--permission','acceptEdits','--model','demo']);
  const preview = (cli,...args) => call(['run',cli,'x','--dry-run',...args]).args;
  assert.deepEqual(preview('agy').slice(2),['--effort','none','--sandbox']);
  assert.deepEqual(preview('agy','--permission','plan').slice(-2),['--mode','plan']);
  assert.deepEqual(preview('codebuddy').slice(3),['--model','demo','--permission-mode','acceptEdits']);
  assert.deepEqual(preview('codebuddy','--permission','dangerously-skip-permissions').slice(3),['--model','demo','--dangerously-skip-permissions']);
  call(['setup','codebuddy','--permission','dangerously-skip-permissions']);
  assert.deepEqual(call(['setup','codebuddy']),{model:'demo',permission:'dangerously-skip-permissions'});
  assert.deepEqual(preview('pi','--permission','readonly').slice(3),['--tools','read,grep,find,ls','--no-mcp']);
  assert.deepEqual(preview('pi','--permission','no-tools').slice(3),['--no-tools','--no-mcp']);
  call(['setup','agy','--effort','inherit']);
  assert.deepEqual(call(['setup','agy']),{permission:'sandbox'});
});
test('custom Node, fixed arguments, env references and resume without PATH',t => {
  const dir = mkdtempSync(join(tmpdir(),'launch 测试 '));
  t.after(() => rmSync(dir,{recursive:true,force:true,maxRetries:4}));
  const wrapper = join(dir,'example cli.cjs');
  writeFileSync(wrapper,`
    const args = process.argv.slice(2);
    if (args[0] !== '--profile' || args[1] !== 'with space' ||
        process.env.VALUE !== 'a=b' || process.env.KEY !== 'unique-secret') process.exit(9);
    if (args.includes('--version')) console.log('1.2.3');
    else console.log(JSON.stringify({session_id:'abc',result:args.includes('--resume')?'second':'first'}));
  `);
  const env = {...process.env,CLI_SUBAGENT_HOME:dir,SOURCE:'unique-secret'};
  for (const k in env) if (k.toUpperCase() === 'PATH') delete env[k];
  env.PATH = '';
  function call(args,status=0) {
    const r = spawnSync(process.execPath,[script,...args],{env,encoding:'utf8',timeout:8000});
    assert.equal(r.status,status,r.stderr || r.stdout);
    assert.doesNotMatch(r.stdout,/unique-secret|a=b/);
    return JSON.parse(r.stdout || r.stderr);
  }
  const setup = ['setup','codebuddy'];
  call([...setup,'--command',process.execPath,'--arg',wrapper,'--arg=--profile','--arg','with space',
    '--env','VALUE=a=b','--env-from','KEY=SOURCE']);
  call([...setup,'--effort','high']);
  assert.equal(call(['doctor','codebuddy'])[0].version,'1.2.3');
  const job = call(['run','codebuddy','test']);
  assert.equal(job.reply,'first');
  assert.equal(call(['resume',job.id,'again']).reply,'second');
  assert.deepEqual(call(['setup','agy']),{});
  delete env.SOURCE;
  assert.match(call(['doctor','codebuddy'],1)[0].error,/SOURCE/);
  call([...setup,'--unset-env','KEY','--unset-env','VALUE','--command','inherit']);
  assert.deepEqual(call(setup),{effort:'high'});
  call([...setup,'--command','./local'],2);
  call([...setup,'--command','.\\local'],2);
  call([...setup,'--prepend-path',dir]);
  assert.deepEqual(call([...setup,'--clear-path']),{effort:'high'});
  call(['run','pi','test','--command','foo'],2);
});
