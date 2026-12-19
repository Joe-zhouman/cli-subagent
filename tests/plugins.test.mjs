import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));
const readJson = path => JSON.parse(readFileSync(join(root, path), 'utf8'));

test('plugin manifests share package name and version', () => {
  const pkg = readJson('package.json');
  for (const file of [
    'plugins/cli-subagent/plugin.json',
    'plugins/cli-subagent/.codex-plugin/plugin.json',
    'plugins/cli-subagent/.claude-plugin/plugin.json',
  ]) {
    const manifest = readJson(file);
    assert.equal(manifest.name, pkg.name, file);
    assert.equal(manifest.version, pkg.version, file);
  }
});

test('Claude Code marketplace exposes cli-subagent with its skills', () => {
  const marketplace = readJson('.claude-plugin/marketplace.json');
  const entry = marketplace.plugins.find(plugin => plugin.name === 'cli-subagent');
  assert.ok(entry);
  assert.equal(entry.source, './plugins/cli-subagent');
  assert.equal(entry.version, readJson('plugins/cli-subagent/.claude-plugin/plugin.json').version);
  for (const skill of ['delegate', 'setup']) {
    assert.ok(existsSync(join(root, 'plugins/cli-subagent/skills', skill, 'SKILL.md')));
  }
});
