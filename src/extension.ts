import * as path from 'path';
import { Dirent, promises as fs } from 'fs';
import * as vscode from 'vscode';

type AgentDefinition = {
  id: string;
  relativeDir: string;
  systemPromptPath: string;
};

type AgentPrompt = {
  agentId: string;
  filePath: string;
  relativePath: string;
  content: string;
};

type SkillDefinition = {
  id: string;
  label: string;
  filePath: string;
  relativePath: string;
  agentId: string;
  inherited: boolean;
  content: string;
};

type OutputTarget = {
  label: string;
  description: string;
  relativePath: string;
};

export function activate(context: vscode.ExtensionContext): void {
  const command = vscode.commands.registerCommand(
    'devAgents.composePrompt',
    async () => {
      await composePrompt(context);
    }
  );

  context.subscriptions.push(command);
}

export function deactivate(): void {}

async function composePrompt(context: vscode.ExtensionContext): Promise<void> {
  try {
    const workspaceFolder = await pickWorkspaceFolder();
    if (!workspaceFolder) {
      return;
    }

    const agentsRoot = path.join(context.extensionPath, 'agents');
    const agents = await findAgents(agentsRoot);
    if (agents.length === 0) {
      void vscode.window.showErrorMessage(
        'No agents were found in the extension package.'
      );
      return;
    }

    const selectedAgent = await pickAgent(agents);
    if (!selectedAgent) {
      return;
    }

    const promptChain = await resolvePromptChain(
      selectedAgent.systemPromptPath,
      agentsRoot
    );
    const availableSkills = await findSkills(
      promptChain,
      selectedAgent.id,
      agentsRoot
    );
    const selectedSkills = await pickSkills(availableSkills);
    if (!selectedSkills) {
      return;
    }

    const outputTarget = await pickOutputTarget(selectedAgent.id);
    if (!outputTarget) {
      return;
    }

    const composed = buildPromptDocument(
      selectedAgent.id,
      promptChain,
      selectedSkills
    );
    const targetUri = vscode.Uri.joinPath(
      workspaceFolder.uri,
      ...outputTarget.relativePath.split('/')
    );
    const targetDirectory = path.posix.dirname(outputTarget.relativePath);
    const directoryUri =
      targetDirectory === '.'
        ? workspaceFolder.uri
        : vscode.Uri.joinPath(
            workspaceFolder.uri,
            ...targetDirectory.split('/')
          );

    await vscode.workspace.fs.createDirectory(directoryUri);
    await vscode.workspace.fs.writeFile(
      targetUri,
      new TextEncoder().encode(composed)
    );

    const document = await vscode.workspace.openTextDocument(targetUri);
    await vscode.window.showTextDocument(document);

    void vscode.window.showInformationMessage(
      `Composed ${selectedAgent.id} into ${outputTarget.relativePath}.`
    );
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Unknown error';
    void vscode.window.showErrorMessage(
      `Dev Agents failed to compose the prompt: ${message}`
    );
  }
}

async function pickWorkspaceFolder(): Promise<
  vscode.WorkspaceFolder | undefined
> {
  const folders = vscode.workspace.workspaceFolders;
  if (!folders || folders.length === 0) {
    void vscode.window.showErrorMessage(
      'Open a workspace folder before composing a prompt.'
    );
    return undefined;
  }

  if (folders.length === 1) {
    return folders[0];
  }

  return vscode.window.showWorkspaceFolderPick({
    placeHolder:
      'Choose the workspace folder that should receive the generated prompt.',
  });
}

async function pickAgent(
  agents: AgentDefinition[]
): Promise<AgentDefinition | undefined> {
  const items = agents
    .slice()
    .sort((left, right) => left.id.localeCompare(right.id))
    .map((agent) => ({
      label: agent.id,
      description: agent.id === '_base' ? 'Root agent' : 'Agent prompt chain',
      agent,
    }));

  const selected = await vscode.window.showQuickPick(items, {
    placeHolder: 'Select the agent to compose.',
  });

  return selected?.agent;
}

async function pickSkills(
  skills: SkillDefinition[]
): Promise<SkillDefinition[] | undefined> {
  if (skills.length === 0) {
    return [];
  }

  const items: Array<vscode.QuickPickItem & { skill: SkillDefinition }> = skills
    .slice()
    .sort((left, right) => left.relativePath.localeCompare(right.relativePath))
    .map((skill) => ({
      label: skill.label,
      description: skill.inherited
        ? `Inherited from ${skill.agentId}`
        : `Defined in ${skill.agentId}`,
      detail: skill.relativePath,
      picked: true,
      skill,
    }));

  const selected = await vscode.window.showQuickPick(items, {
    canPickMany: true,
    placeHolder:
      'Select skill files to append. All are preselected; remove any you do not want.',
  });

  if (!selected) {
    return undefined;
  }

  return selected.map((item) => item.skill);
}

async function pickOutputTarget(
  agentId: string
): Promise<OutputTarget | undefined> {
  const safeAgentId = agentId.replace(/[^a-z0-9/\-_]+/gi, '-');
  const items: Array<vscode.QuickPickItem & { target: OutputTarget }> = [
    {
      label: '.github/copilot-instructions.md',
      description:
        'Overwrite or create GitHub Copilot instructions for this workspace.',
      target: {
        label: '.github/copilot-instructions.md',
        description: 'Workspace Copilot instructions',
        relativePath: '.github/copilot-instructions.md',
      },
    },
    {
      label: `dev-agents/${safeAgentId}.md`,
      description:
        'Write a generated Markdown file without touching Copilot instructions.',
      target: {
        label: `dev-agents/${safeAgentId}.md`,
        description: 'Generated Markdown export',
        relativePath: `dev-agents/${safeAgentId}.md`,
      },
    },
  ];

  const selected = await vscode.window.showQuickPick(items, {
    placeHolder: 'Choose where the composed prompt should be written.',
  });

  return selected?.target;
}

async function findAgents(agentsRoot: string): Promise<AgentDefinition[]> {
  const result: AgentDefinition[] = [];

  async function walk(currentDir: string): Promise<void> {
    const entries = await fs.readdir(currentDir, { withFileTypes: true });
    const hasSystemPrompt = entries.some(
      (entry) => entry.isFile() && entry.name === 'system-prompt.md'
    );

    if (hasSystemPrompt) {
      const relativeDir = path
        .relative(agentsRoot, currentDir)
        .split(path.sep)
        .join('/');
      result.push({
        id: relativeDir,
        relativeDir,
        systemPromptPath: path.join(currentDir, 'system-prompt.md'),
      });
    }

    for (const entry of entries) {
      if (entry.isDirectory()) {
        await walk(path.join(currentDir, entry.name));
      }
    }
  }

  await walk(agentsRoot);
  return result;
}

async function resolvePromptChain(
  systemPromptPath: string,
  agentsRoot: string
): Promise<AgentPrompt[]> {
  const orderedPaths: string[] = [];
  const visited = new Set<string>();

  async function visit(currentPath: string): Promise<void> {
    const normalizedPath = path.normalize(currentPath);
    if (visited.has(normalizedPath)) {
      throw new Error(
        `Circular extends reference detected at ${normalizedPath}.`
      );
    }

    visited.add(normalizedPath);
    const content = await fs.readFile(normalizedPath, 'utf8');
    const extendsValue = parseExtendsValue(content);

    if (extendsValue) {
      const parentPath = path.resolve(
        path.dirname(normalizedPath),
        extendsValue
      );
      await visit(parentPath);
    }

    orderedPaths.push(normalizedPath);
  }

  await visit(systemPromptPath);

  return Promise.all(
    orderedPaths.map(async (filePath) => {
      const content = await fs.readFile(filePath, 'utf8');
      const relativePath = toPosixRelative(path.dirname(agentsRoot), filePath);
      const agentId = path
        .relative(agentsRoot, path.dirname(filePath))
        .split(path.sep)
        .join('/');

      return {
        agentId,
        filePath,
        relativePath,
        content,
      };
    })
  );
}

function parseExtendsValue(content: string): string | undefined {
  const match = content.match(/<!--\s*extends:\s*(.*?)\s*-->/i);
  if (!match) {
    return undefined;
  }

  const rawValue = match[1].trim();
  if (rawValue.toLowerCase().startsWith('none')) {
    return undefined;
  }

  return rawValue.replace(/\s+\(.*\)$/, '').trim();
}

async function findSkills(
  promptChain: AgentPrompt[],
  selectedAgentId: string,
  agentsRoot: string
): Promise<SkillDefinition[]> {
  const skills: SkillDefinition[] = [];

  for (const prompt of promptChain) {
    const skillsDirectory = path.join(path.dirname(prompt.filePath), 'skills');
    let entries: Dirent[];

    try {
      entries = await fs.readdir(skillsDirectory, { withFileTypes: true });
    } catch {
      continue;
    }

    for (const entry of entries) {
      if (!entry.isFile() || !entry.name.endsWith('.md')) {
        continue;
      }

      const filePath = path.join(skillsDirectory, entry.name);
      const content = await fs.readFile(filePath, 'utf8');

      skills.push({
        id: `${prompt.agentId}:${entry.name}`,
        label: entry.name.replace(/\.md$/i, ''),
        filePath,
        relativePath: toPosixRelative(path.dirname(agentsRoot), filePath),
        agentId: prompt.agentId,
        inherited: prompt.agentId !== selectedAgentId,
        content,
      });
    }
  }

  return skills;
}

function buildPromptDocument(
  agentId: string,
  promptChain: AgentPrompt[],
  skills: SkillDefinition[]
): string {
  const sections: string[] = [];
  const skillList =
    skills.map((skill) => `- ${skill.relativePath}`).join('\n') || '- none';
  const promptList = promptChain
    .map((prompt) => `- ${prompt.relativePath}`)
    .join('\n');

  sections.push('<!-- Generated by Dev Agents. -->');
  sections.push(`<!-- Agent: ${agentId} -->`);
  sections.push('');
  sections.push('# Composed AI Instructions');
  sections.push('');
  sections.push('## Included System Prompts');
  sections.push(promptList);
  sections.push('');
  sections.push('## Included Skills');
  sections.push(skillList);

  for (const prompt of promptChain) {
    sections.push('');
    sections.push('---');
    sections.push('');
    sections.push(`## Source: ${prompt.relativePath}`);
    sections.push('');
    sections.push(prompt.content.trim());
  }

  for (const skill of skills) {
    sections.push('');
    sections.push('---');
    sections.push('');
    sections.push(`## Source: ${skill.relativePath}`);
    sections.push('');
    sections.push(skill.content.trim());
  }

  return `${sections.join('\n')}\n`;
}

function toPosixRelative(rootPath: string, filePath: string): string {
  return path.relative(rootPath, filePath).split(path.sep).join('/');
}
