import { readFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

export const name = 'cli-subagent-skills';

const definitions = [
  ['delegate', 'cli-subagent-delegate', 'Delegate scoped tasks to local agy, Pi or CodeBuddy, or inspect and resume a delegated job.', true],
  ['setup', 'cli-subagent-setup', 'Inspect or change cli-subagent defaults at the user’s explicit request.', false],
];

export function apply(ctx) {
  ctx.inject(['skills'], registerSkills);
}

function registerSkills(ctx) {
  for (const [folder, name, description, modelInvocable] of definitions) {
    const path = fileURLToPath(new URL(`../plugins/cli-subagent/skills/${folder}/SKILL.md`, import.meta.url));
    const raw = readFileSync(path, 'utf8');
    const frontmatter = /^---\r?\n[\s\S]*?\r?\n---\r?\n/u.exec(raw);
    if (!frontmatter) throw new Error(`Missing skill frontmatter: ${path}`);
    ctx.skills.register({
      name,
      description,
      content: raw.slice(frontmatter[0].length).trim(),
      invocation: { modelInvocable, userInvocable: true },
      resourceBase: { kind: 'directory', path: dirname(path) },
      source: path,
    });
  }
}

export default { name, apply };
