# Skill: JavaScript Documentation

<!-- Metadata -->
<!-- scope: javascript agent and all child agents -->
<!-- purpose: JSDoc patterns, documentation standards, and when to document -->

---

## When to Write JSDoc

**Always document:**

- All exported functions, classes, and types
- Parameters with non-obvious constraints (format, range, allowed values)
- Return values that are not obvious from the function name
- Thrown errors that callers may need to handle
- Non-obvious side effects
- Complex logic that cannot be made self-explanatory by renaming

**Skip documentation for:**

- Private implementation details obvious from the code
- Simple getters and setters
- Wrappers that just delegate to a well-named function
- Trivial one-liners where a comment would restate the code

---

## JSDoc Reference

### Function

```js
/**
 * Brief one-line description of what the function does.
 *
 * Longer description if needed — include context, constraints, or
 * behaviour that is not obvious from the signature.
 *
 * @param {string} userId - The UUID of the user. Must be non-empty.
 * @param {Object} [options] - Optional configuration.
 * @param {boolean} [options.includeDeleted=false] - Include soft-deleted users.
 * @returns {Promise<User>} The resolved user object.
 * @throws {NotFoundError} If no user exists with the given ID.
 * @throws {ValidationError} If userId is not a valid UUID format.
 *
 * @example
 * const user = await getUserById('abc-123');
 * const user = await getUserById('abc-123', { includeDeleted: true });
 */
async function getUserById(userId, options = {}) { ... }
```

### Class

```js
/**
 * Manages a pool of database connections with automatic retry.
 *
 * @class
 * @example
 * const pool = new ConnectionPool({ maxSize: 10, retries: 3 });
 * await pool.connect();
 */
class ConnectionPool {
  /**
   * Creates a new ConnectionPool instance.
   *
   * @param {Object} config
   * @param {number} config.maxSize - Maximum number of concurrent connections.
   * @param {number} [config.retries=1] - Number of retry attempts on failure.
   * @param {number} [config.timeoutMs=5000] - Connection timeout in milliseconds.
   */
  constructor(config) { ... }
}
```

### Type Definitions

```js
/**
 * @typedef {Object} User
 * @property {string} id - UUID.
 * @property {string} email - Validated email address.
 * @property {string} displayName - Public display name.
 * @property {Date} createdAt - Account creation timestamp.
 * @property {boolean} isActive - False if the account has been deactivated.
 */

/**
 * @typedef {Object} PaginatedResult
 * @template T
 * @property {T[]} items - The page of results.
 * @property {number} total - Total number of matching records.
 * @property {number} page - Current page number (1-indexed).
 * @property {number} pageSize - Number of items per page.
 */
```

### Callbacks and Function Types

```js
/**
 * @callback TransformFn
 * @param {unknown} value - The input value.
 * @returns {unknown} The transformed value.
 */

/**
 * Applies a transform function to each item in the collection.
 *
 * @param {unknown[]} items
 * @param {TransformFn} transform
 * @returns {unknown[]}
 */
function mapItems(items, transform) { ... }
```

### Constants and Enums

```js
/**
 * Order status codes returned by the orders API.
 *
 * @readonly
 * @enum {number}
 */
const ORDER_STATUS = {
  /** Order has been placed but not yet confirmed. */
  PENDING: 0,
  /** Order has been confirmed and is being processed. */
  CONFIRMED: 1,
  /** Order has been dispatched. */
  SHIPPED: 2,
  /** Order has been delivered to the recipient. */
  DELIVERED: 3,
  /** Order was cancelled before shipment. */
  CANCELLED: 4,
};
```

---

## Inline Comments

Use inline comments sparingly — only for *why*, never for *what*.

```js
// Bad — restates the code
const total = items.length * price; // multiply items by price

// Good — explains non-obvious reasoning
// Multiply by 100 and floor before dividing to avoid floating point errors
const totalCents = Math.floor(items.length * priceInCents);
const total = totalCents / 100;
```

---

## TODO Comments

Always include a description and a reference:

```js
// TODO(#234): Replace with a proper retry library once the infra ticket is resolved
// TODO: Validate email format before saving — currently only checked on the frontend
```

Bare `// TODO` with no context is not useful and should be flagged in review.

---

## Module-Level Documentation

Add a module-level comment at the top of files that are not self-explanatory from their name:

```js
/**
 * Utilities for parsing and validating ISO 8601 date strings.
 *
 * This module does not use the native Date constructor to avoid timezone
 * inconsistencies across environments. All parsing is done manually.
 *
 * @module dateUtils
 */
```

---

## README Snippets

When generating documentation for a utility module or library, include a minimal README snippet showing:

1. What it does in one sentence
2. Installation or import
3. A working usage example
4. A list of exported functions/classes with one-line descriptions

---

## Anti-Patterns to Flag in Review

- JSDoc that simply repeats the function name in different words (`nitpick`)
- Missing `@throws` on functions that can throw (`suggestion`)
- `@param` entries with no description — type alone is not sufficient (`suggestion`)
- Outdated comments that no longer match the implementation (`critical`)
- Commented-out code left in the file (`nitpick`)
