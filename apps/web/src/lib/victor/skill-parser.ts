export interface ParsedSkillDefinition {
  name: string;
  version: string;
  description: string;
  triggers: string[];
  inputs: string[];
  tools: string[];
  permissions: string[];
  outputFormat: string;
  failureHandling: string;
  hasTestCases: boolean;
  instructions: string;
}

/**
 * Parses a SKILL.md document with optional YAML-like frontmatter into a structured,
 * versioned skill definition distinct from Knowledge RAG documents.
 */
export function parseSkillMarkdown(rawContent: string, fallbackTitle: string): ParsedSkillDefinition {
  const content = rawContent.trim();
  const fmMatch = content.match(/^---\s*\r?\n([\s\S]*?)\r?\n---\s*\r?\n?([\s\S]*)$/);

  let name = fallbackTitle;
  let version = '1.0.0';
  let description = '';
  const triggers: string[] = [];
  const inputs: string[] = [];
  const tools: string[] = [];
  const permissions: string[] = [];
  let outputFormat = 'text';
  let failureHandling = '';

  if (fmMatch) {
    const frontmatter = fmMatch[1];
    let currentListKey: string | null = null;
    for (const rawLine of frontmatter.split(/\r?\n/)) {
      const line = rawLine.trim();
      if (!line || line.startsWith('#')) continue;

      if (line.startsWith('- ')) {
        const val = line.slice(2).replace(/^name:\s*/i, '').trim();
        if (currentListKey === 'triggers') triggers.push(val);
        else if (currentListKey === 'inputs') inputs.push(val);
        else if (currentListKey === 'tools') tools.push(val);
        else if (currentListKey === 'permissions') permissions.push(val);
        continue;
      }

      const kv = line.match(/^([a-zA-Z0-9_]+):\s*(.*)$/);
      if (kv) {
        const key = kv[1].toLowerCase();
        const val = kv[2].trim();
        currentListKey = val ? null : key;
        if (key === 'name' && val) name = val;
        else if (key === 'version' && val) version = val;
        else if (key === 'description' && val) description = val;
        else if (key === 'output_format' && val) outputFormat = val;
        else if (key === 'failure_handling' && val) failureHandling = val;
      }
    }
  }

  if (!description) {
    const body = fmMatch ? fmMatch[2] : content;
    description =
      body
        .split(/\r?\n/)
        .find((l) => l.trim() && !l.startsWith('#'))
        ?.trim()
        .slice(0, 180) || 'Custom Victor skill';
  }

  return {
    name,
    version,
    description,
    triggers,
    inputs,
    tools,
    permissions,
    outputFormat,
    failureHandling,
    hasTestCases: /##\s*Test Cases/i.test(content),
    instructions: content,
  };
}
