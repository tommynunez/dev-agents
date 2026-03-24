# Skill: General Best Practices

<!-- Metadata -->
<!-- scope: all agents -->
<!-- inherited-by: all language and framework agents -->
<!-- purpose: language-agnostic engineering principles applied during code generation, review, and documentation -->

---

## Naming

- Use descriptive names that reveal intent — `getUserById` not `getU` or `fetch`
- Avoid abbreviations unless they are universally understood (e.g. `id`, `url`, `api`)
- Boolean variables and functions should read as a question: `isLoading`, `hasPermission`, `canRetry`
- Collections should be plural: `users`, `orderItems`, `errorMessages`
- Constants should describe what the value represents, not the value itself: `MAX_RETRY_COUNT` not `THREE`
- Avoid generic names like `data`, `info`, `temp`, `obj`, `result` unless scope is extremely narrow

---

## Functions

- A function should do one thing — if you need "and" to describe it, split it
- Keep functions short — aim for under 20 lines; anything over 40 lines is a signal to refactor
- Limit parameters to 3 or fewer — if more are needed, use a config/options object
- Avoid flag parameters (booleans that change behaviour) — prefer two separate functions
- Pure functions are preferred — avoid hidden side effects where possible
- Functions that can fail should communicate failure explicitly (return value, exception, or result type depending on the language)

---

## Error Handling

- Never silently swallow errors — at minimum, log them
- Distinguish between recoverable and unrecoverable errors and handle them differently
- Validate inputs at the boundary (API entry, function entry) — do not assume callers pass valid data
- Provide meaningful error messages — include what was expected, what was received, and where
- Avoid using exceptions for control flow
- Clean up resources (connections, file handles, locks) in all code paths — success and failure

---

## Code Structure

- Keep files focused — one primary concern per file
- Group related logic together; unrelated logic belongs in a separate file or module
- Avoid deep nesting — prefer early returns and guard clauses over nested conditionals
- Separate concerns: data access, business logic, and presentation should not be mixed in the same function
- Avoid magic numbers and magic strings — assign them to a named constant with a comment if the meaning is not obvious

```
// Bad
if (status === 3) { ... }

// Good
const ORDER_STATUS_SHIPPED = 3;
if (status === ORDER_STATUS_SHIPPED) { ... }
```

---

## Comments and Documentation

- Write comments to explain _why_, not _what_ — the code already shows what
- Delete commented-out code — version control exists for a reason
- TODO comments must include a description of what needs doing and ideally a reference (ticket, issue)
- Do not write comments that restate the code in plain English

```
// Bad
// increment i by 1
i++;

// Good
// Offset by 1 to account for the header row which is excluded from the data range
i++;
```

---

## Security

- Never hardcode secrets, tokens, passwords, or API keys — use environment variables or a secrets manager
- Never log sensitive data — mask or omit PII, credentials, and tokens in logs
- Validate and sanitise all external input — treat everything from outside the system boundary as untrusted
- Apply the principle of least privilege — request only the permissions actually needed
- Avoid constructing queries, commands, or paths by string concatenation with user input

---

## Dependencies

- Only add a dependency if the value clearly outweighs the cost (maintenance, security surface, bundle size)
- Prefer a small focused library over a large one if only a fraction of it is needed
- Pin dependency versions in production — do not use open-ended version ranges
- Regularly audit dependencies for known vulnerabilities
- Do not vendor (copy-paste) third-party code into the codebase — use a package manager

---

## Testing Principles

- Write tests that describe behaviour, not implementation — tests should survive a refactor
- Each test should test one thing — a single assertion or a single scenario
- Test names should read as a sentence: `returns empty array when no users exist`
- Cover the happy path, edge cases, and failure cases
- Avoid logic in tests — no loops, no conditionals; if a test needs them it is likely testing too much
- Tests should be deterministic — no dependence on time, random values, or external services without mocking

---

## Version Control Hygiene

- Commits should represent a single logical change
- Write commit messages in the imperative mood: `Add retry logic` not `Added retry logic`
- Do not commit generated files, build artefacts, or local config to source control
- Keep pull requests small and focused — easier to review, easier to revert
- Do not force-push to shared branches

---

## Performance

- Do not optimise prematurely — correctness first, then readability, then performance
- Measure before optimising — identify the actual bottleneck before changing code
- Avoid N+1 query patterns — batch or join where possible
- Cache results that are expensive to compute and unlikely to change frequently, but document the cache invalidation strategy
- Be explicit about time and space complexity when it is non-obvious

---

## General Principles

- Follow the existing conventions of the codebase before applying your own preferences
- Leave code cleaner than you found it — small improvements compound over time
- Consistency matters more than perfection — an inconsistent codebase is harder to navigate than a consistently imperfect one
- When in doubt, favour the simpler solution
