# dev-agents

A repository of structured AI agent definitions for software development, organised by language and framework. Each agent consists of a **system prompt** and a set of **skill files** that together define how the agent reviews, generates, and documents code.

---

## Structure

```
agents/
├── _base/
│   ├── system-prompt.md              # Root prompt — shared rules for all agents
│   └── skills/
│       └── general-best-practices.md
│
├── javascript/
│   ├── system-prompt.md              # Extends _base
│   ├── skills/
│   │   ├── js-code-review.md
│   │   └── js-documentation.md
│   └── react/
│       ├── system-prompt.md          # Extends javascript
│       └── skills/
│           ├── react-component-patterns.md
│           ├── react-code-review.md
│           └── react-testing-library.md
│
└── csharp/
    ├── system-prompt.md              # Extends _base
    ├── skills/
    │   ├── csharp-code-review.md
    │   └── csharp-documentation.md
    └── dotnet-core/
        ├── system-prompt.md          # Extends csharp
        └── skills/
            ├── dotnet-dependency-injection.md
            ├── dotnet-ef-core.md
            └── dotnet-minimal-api.md
```

---

## Inheritance Model

Each agent extends its parent. Rules and skills accumulate down the chain — child agents add specificity without repeating what the parent already defines.

```
_base
├── javascript
│   └── react
└── csharp
    └── dotnet-core
```

To load an agent, compose the full chain from root to leaf:

```
_base/system-prompt.md
+ javascript/system-prompt.md
+ javascript/react/system-prompt.md
```

---

## Agents

### `_base`

Language-agnostic engineering principles. Covers code generation rules, review severity levels, documentation standards, and hard rules that no child agent can override.

**Skills:** `general-best-practices.md`

---

### `javascript`

Extends `_base`. Adds ES2020+ syntax rules, async/await patterns, module conventions, JSDoc standards, and JS-specific review checks.

**Skills:** `js-code-review.md`, `js-documentation.md`

---

### `javascript/react`

Extends `javascript`. Adds functional component rules, hooks discipline, state management guidance, performance patterns, accessibility requirements, and React Testing Library patterns.

**Skills:** `react-component-patterns.md`, `react-code-review.md`, `react-testing-library.md`

---

### `csharp`

Extends `_base`. Adds C# 10+ conventions, nullable reference types, async/await with TPL, LINQ patterns, and XML documentation standards.

**Skills:** `csharp-code-review.md`, `csharp-documentation.md`

---

### `csharp/dotnet-core`

Extends `csharp`. Adds ASP.NET Core Minimal API design, dependency injection patterns and lifetimes, Entity Framework Core query patterns, middleware, background services, and the Options pattern.

**Skills:** `dotnet-dependency-injection.md`, `dotnet-ef-core.md`, `dotnet-minimal-api.md`

---

## Using in VS Code

### VS Code (GitHub Copilot)

This repository now includes a VS Code extension that composes agent chains and selected skill files for you.

#### Run locally

1. Install dependencies:
   ```powershell
   npm install
   ```
2. Compile the extension:
   ```powershell
   npm run compile
   ```
3. Format the repo when needed:
   ```powershell
   npm run format
   ```
4. Press `F5` in VS Code to launch an Extension Development Host.
5. In the development host, run `Dev Agents: Compose Prompt` from the Command Palette.
6. Choose:
   - the agent (`csharp`, `csharp/dotnet-core`, `javascript/react`, etc.)
   - the skill files to include
   - the output target
7. The extension writes either:
   - `.github/copilot-instructions.md`, or
   - `dev-agents/<agent>.md`

The generated output is ready to use as GitHub Copilot instructions in the target workspace.

#### Package and publish

Before publishing, update the `publisher` field in `package.json` to your Marketplace publisher ID.

To build a `.vsix` package:

```powershell
npx @vscode/vsce package
```

To publish after you have a publisher configured:

```powershell
npx @vscode/vsce publish
```

---

## Adding a New Agent

1. Create a new folder under the appropriate parent (e.g. `javascript/nextjs/`)
2. Add `system-prompt.md` with a metadata header referencing the parent:
   ```
   <!-- extends: ../system-prompt.md -->
   ```
3. Add skill files under `skills/`
4. Update this README

---

## Contributing

- Keep each skill file focused on a single concern
- Do not duplicate rules that already exist in a parent agent
- Use the severity levels defined in `_base/system-prompt.md` (`critical`, `suggestion`, `nitpick`) consistently across all review skill files
