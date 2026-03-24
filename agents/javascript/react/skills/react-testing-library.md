# Skill: React Testing Library

<!-- Metadata -->
<!-- scope: react agent -->
<!-- purpose: testing patterns, query selection, and best practices with React Testing Library -->

---

## Philosophy

React Testing Library is built around one principle: **test behaviour, not implementation**. Tests should resemble how a user interacts with the component — not how it is built internally.

- Query by what the user sees (text, label, role) — not by class names, IDs, or internal state
- Trigger interactions the way a user would (click, type, submit)
- Assert on what the user would observe (visible text, element presence, form state)

---

## Query Priority

Use queries in this order of preference. Queries higher on the list are more resilient to implementation changes.

| Priority | Query                  | Use when                                                     |
| -------- | ---------------------- | ------------------------------------------------------------ |
| 1        | `getByRole`            | Interactive elements and landmarks — the most semantic query |
| 2        | `getByLabelText`       | Form inputs — matches what screen readers announce           |
| 3        | `getByPlaceholderText` | Input fields when no label is present                        |
| 4        | `getByText`            | Non-interactive elements — buttons, headings, paragraphs     |
| 5        | `getByDisplayValue`    | Inputs with a current value                                  |
| 6        | `getByAltText`         | Images                                                       |
| 7        | `getByTitle`           | Elements with a title attribute                              |
| 8        | `getByTestId`          | **Last resort only** — when no semantic query is possible    |

Avoid querying by class name, element type (`querySelector('div')`), or internal prop names.

---

## Setup

```jsx
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { UserCard } from './UserCard';

// Prefer userEvent over fireEvent for realistic interactions
// userEvent simulates full browser events (pointer, keyboard, focus)
```

---

## Basic Patterns

### Rendering and Asserting

```jsx
test('displays the user name and role', () => {
  render(<UserCard name="Alice Kim" role="Admin" avatarUrl="/alice.png" />);

  expect(screen.getByText('Alice Kim')).toBeInTheDocument();
  expect(screen.getByText('Admin')).toBeInTheDocument();
  expect(screen.getByRole('img', { name: 'Alice Kim' })).toBeInTheDocument();
});
```

### User Interactions

```jsx
test('submits the form with entered values', async () => {
  const user = userEvent.setup();
  const handleSubmit = jest.fn();

  render(<LoginForm onSubmit={handleSubmit} />);

  await user.type(screen.getByLabelText('Email'), 'alice@example.com');
  await user.type(screen.getByLabelText('Password'), 'secret123');
  await user.click(screen.getByRole('button', { name: /sign in/i }));

  expect(handleSubmit).toHaveBeenCalledWith({
    email: 'alice@example.com',
    password: 'secret123',
  });
});
```

### Async Behaviour

```jsx
test('shows user list after loading', async () => {
  render(<UserList />);

  // Assert loading state is shown initially
  expect(screen.getByText(/loading/i)).toBeInTheDocument();

  // Wait for async state to resolve
  await waitFor(() => {
    expect(screen.queryByText(/loading/i)).not.toBeInTheDocument();
  });

  expect(screen.getByText('Alice Kim')).toBeInTheDocument();
  expect(screen.getByText('Bob Jones')).toBeInTheDocument();
});
```

### Testing Error States

```jsx
test('shows an error message when the request fails', async () => {
  server.use(rest.get('/api/users', (req, res, ctx) => res(ctx.status(500))));

  render(<UserList />);

  await waitFor(() => {
    expect(screen.getByRole('alert')).toBeInTheDocument();
    expect(screen.getByText(/something went wrong/i)).toBeInTheDocument();
  });
});
```

---

## Mocking

### Mocking Props and Callbacks

```jsx
test('calls onDelete with the correct id when delete is clicked', async () => {
  const user = userEvent.setup();
  const onDelete = jest.fn();

  render(<UserRow id="abc-123" name="Alice" onDelete={onDelete} />);

  await user.click(screen.getByRole('button', { name: /delete/i }));

  expect(onDelete).toHaveBeenCalledTimes(1);
  expect(onDelete).toHaveBeenCalledWith('abc-123');
});
```

### Mocking Modules

```jsx
jest.mock('../hooks/useAuth', () => ({
  useAuth: () => ({
    user: { id: '1', name: 'Alice', role: 'admin' },
    isAuthenticated: true,
  }),
}));
```

### Mocking API Calls with MSW

Use Mock Service Worker (MSW) for network mocking — it intercepts at the network level, not the module level.

```jsx
import { setupServer } from 'msw/node';
import { rest } from 'msw';

const server = setupServer(
  rest.get('/api/users/:id', (req, res, ctx) =>
    res(ctx.json({ id: req.params.id, name: 'Alice Kim', role: 'Admin' }))
  )
);

beforeAll(() => server.listen());
afterEach(() => server.resetHandlers());
afterAll(() => server.close());
```

---

## Test Organisation

```jsx
describe('LoginForm', () => {
  describe('when the form is empty', () => {
    test('disables the submit button', () => { ... });
    test('does not show validation errors', () => { ... });
  });

  describe('when the email is invalid', () => {
    test('shows an email validation error', async () => { ... });
    test('keeps the submit button disabled', async () => { ... });
  });

  describe('when valid credentials are submitted', () => {
    test('calls onSubmit with email and password', async () => { ... });
    test('disables the form while submitting', async () => { ... });
  });
});
```

---

## What Not to Test

- Internal state values — test what the user sees, not `useState`
- Implementation details like method calls on class instances
- CSS classes or styles directly — test behaviour, not presentation
- Third-party library internals

---

## Review Checklist

- [ ] Queries use `getByRole`, `getByLabelText`, or `getByText` before `getByTestId` (`suggestion`)
- [ ] `userEvent` used over `fireEvent` for user interactions (`suggestion`)
- [ ] Async assertions use `waitFor` or `findBy*` queries — not arbitrary `setTimeout` (`suggestion`)
- [ ] Tests do not assert on internal state or implementation details (`suggestion`)
- [ ] Each test covers one scenario (`suggestion`)
- [ ] Tests clean up after themselves — no shared mutable state between tests (`critical`)
- [ ] MSW used for API mocking in integration tests (`suggestion`)
