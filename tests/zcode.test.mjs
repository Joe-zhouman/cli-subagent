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
    'plugins/cli-subagent/.zcode-plugin/plugin.json',
  ]) {
    const manifest = readJson(file);
    assert.equal(manifest.name, pkg.name, file);
    assert.equal(manifest.version, pkg.version, file);
  }
});

test('ZCode marketplace exposes cli-subagent with its skills', () => {
  const marketplace = readJson('marketplace.json');
  const entry = marketplace.plugins.find(plugin => plugin.name === 'cli-subagent');
  assert.ok(entry);
  assert.equal(entry.source, './plugins/cli-subagent');
  const manifest = readJson('plugins/cli-subagent/.zcode-plugin/plugin.json');
  assert.equal(entry.name, manifest.name);
  assert.equal(entry.version, manifest.version);
  assert.equal(manifest.skills, './skills');
  for (const skill of ['delegate', 'setup']) {
    assert.ok(existsSync(join(root, 'plugins/cli-subagent/skills', skill, 'SKILL.md')));
  }
});
