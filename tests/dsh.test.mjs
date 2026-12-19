import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import test from 'node:test';
import { apply } from '../dsh/index.mjs';

test('DSH registers shared skills with resolvable resources and manual-only setup', () => {
  const skills = [];
  apply({ inject(keys, mount) {
    assert.deepEqual(keys, ['skills']);
    mount({ skills: { register: skill => skills.push(skill) } });
  } });
  assert.deepEqual(skills.map(s => s.name), ['cli-subagent-delegate', 'cli-subagent-setup']);
  assert.deepEqual(skills.map(s => s.invocation), [
    { modelInvocable: true, userInvocable: true },
    { modelInvocable: false, userInvocable: true },
  ]);
  assert.ok(skills.every(s => !s.content.startsWith('---')));
  for (const [i, entry] of ['scripts/cli.mjs', '../delegate/scripts/cli.mjs'].entries()) {
    assert.ok(existsSync(join(skills[i].resourceBase.path, entry)));
  }
});
