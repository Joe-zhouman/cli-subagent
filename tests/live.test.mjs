import test from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const script = fileURLToPath(new URL('../plugins/cli-subagent/skills/delegate/scripts/cli.mjs',import.meta.url));
for (const cli of ['agy','pi','codebuddy']) {
  test(cli+' live run and resume', {skip:process.env.CLI_SUBAGENT_LIVE !== '1'}, t => {
    const cwd = mkdtempSync(join(tmpdir(),'cli-live-'));
    t.after(() => rmSync(cwd,{recursive:true,force:true,maxRetries:4}));
    function request(...args) {
      const r = spawnSync(process.execPath,[script,...args,'--timeout','120'],{
        cwd, env:{...process.env,CLI_SUBAGENT_HOME:join(cwd,'state')},encoding:'utf8',timeout:135000
      });
      const job = JSON.parse(r.stdout || r.stderr);
      assert.equal(job.state,'done',job.error);
      return job;
    }
    const word = randomUUID().slice(0,8);
    const first = request('run',cli,'No tools. For this conversation the test word is '+word+'. Reply only OK.');
    assert.equal(first.reply.trim(),'OK');
    assert.ok(first.session);
    const next = request('resume',first.id,'No tools. Reply only with the test word from my previous message.');
    assert.equal(next.reply.trim(),word);
  });
}
