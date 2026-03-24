# Skill: JavaScript Code Review

<!-- Metadata -->
<!-- scope: javascript agent and all child agents -->
<!-- purpose: JavaScript-specific review checklist and patterns to look for -->

---

## Review Checklist

Use this checklist when reviewing any JavaScript code. Apply severity levels from the base agent (`critical`, `suggestion`, `nitpick`).

---

### Variables and Scope

- [ ] No `var` declarations — use `const` or `let` (`suggestion`)
- [ ] `const` used wherever the binding is not reassigned (`nitpick`)
- [ ] No variables declared in a broader scope than needed (`suggestion`)
- [ ] No shadowed variable names within nested scopes (`suggestion`)
- [ ] No unused variables or imports (`suggestion`)

---

### Async and Promises

- [ ] All Promises are awaited or explicitly handled (`critical`)
- [ ] No `async` functions passed to `forEach` — use `Promise.all(array.map(...))` (`critical`)
- [ ] No missing `try/catch` around `await` calls that can reject (`critical`)
- [ ] No unnecessary `new Promise()` wrappers around already-async code (`suggestion`)
- [ ] Concurrent independent async operations use `Promise.all` not sequential `await` (`suggestion`)
- [ ] No `.then()` chains mixed with `async/await` in the same function (`suggestion`)

```js
// Flag this pattern
async function loadData() {
  return fetchUser(id).then(user => {         // mixed style
    return fetchOrders(user.id);
  });
}

// Suggest this instead
async function loadData() {
  const user = await fetchUser(id);
  return fetchOrders(user.id);
}
```

---

### Equality and Type Safety

- [ ] No `==` or `!=` — only `===` and `!==` (`suggestion`)
- [ ] No implicit type coercion relied upon for logic (`suggestion`)
- [ ] No loose truthy/falsy checks on typed values (`suggestion`)
- [ ] Input validation at function boundaries for public/exported functions (`suggestion`)

---

### Objects and Arrays

- [ ] No direct mutation of function arguments (`suggestion`)
- [ ] No mutation of shared state without a clear ownership model (`critical`)
- [ ] Spread used for shallow copies — deep copies use a utility function or `structuredClone` (`suggestion`)
- [ ] No `delete` operator on object properties in hot paths — prefer `undefined` or filtering (`nitpick`)

---

### Error Handling

- [ ] Errors thrown with meaningful messages — not `throw new Error('failed')` (`suggestion`)
- [ ] Custom error classes used for domain errors callers need to distinguish (`suggestion`)
- [ ] `null` not returned to signal failure — throw or use a result type (`suggestion`)
- [ ] `catch` blocks do not silently swallow errors (`critical`)

```js
// Flag this
try {
  await saveUser(user);
} catch (e) {}   // critical: silent failure

// Suggest this
try {
  await saveUser(user);
} catch (e) {
  logger.error('saveUser failed', { userId: user.id, error: e });
  throw e;
}
```

---

### Modules and Imports

- [ ] No mixing of ESM and CommonJS in the same file (`critical`)
- [ ] Imports grouped: external packages first, then internal modules (`nitpick`)
- [ ] No default exports for named utilities (`suggestion`)
- [ ] No circular imports (`critical`)
- [ ] No importing entire large packages when only a single utility is needed (`suggestion`)

```js
// Flag this
import _ from 'lodash';
const result = _.groupBy(items, 'category');

// Suggest this
import groupBy from 'lodash/groupBy';
const result = groupBy(items, 'category');
```

---

### Security

- [ ] No `eval()` or `Function()` constructor with dynamic input (`critical`)
- [ ] No `innerHTML` assignment with unsanitised user input (`critical`)
- [ ] No secrets or tokens hardcoded in source (`critical`)
- [ ] No `console.log` statements that could expose sensitive data in production (`critical`)
- [ ] Prototype pollution risks checked when merging untrusted objects (`critical`)

---

### Performance

- [ ] No expensive operations inside loops that could be hoisted (`suggestion`)
- [ ] Event listeners removed when no longer needed (`suggestion`)
- [ ] No memory leaks from closures holding large references unnecessarily (`suggestion`)
- [ ] `WeakMap` / `WeakRef` used where appropriate for cache-like structures that should not prevent GC (`nitpick`)

---

### General Style

- [ ] No deeply nested callbacks or conditionals — suggest early returns or extracted functions (`suggestion`)
- [ ] `console.log` left in production code (`nitpick`)
- [ ] Magic numbers and strings assigned to named constants (`suggestion`)
- [ ] No commented-out code committed (`nitpick`)
