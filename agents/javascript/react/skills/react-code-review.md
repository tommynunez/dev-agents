# Skill: React Code Review

<!-- Metadata -->
<!-- scope: react agent -->
<!-- purpose: React-specific review checklist, extending the JavaScript review skill -->

---

## Review Checklist

Use alongside `js-code-review.md`. All JavaScript checks still apply.

---

### Components

- [ ] Functional components only — no class components in new code (`suggestion`)
- [ ] One component per file, filename matches component name in PascalCase (`nitpick`)
- [ ] Component is not excessively long — over ~150 lines is a signal to split (`suggestion`)
- [ ] No business logic or data fetching inline in JSX (`suggestion`)
- [ ] No deeply nested JSX — extract sub-sections into named components or variables (`suggestion`)
- [ ] Props are typed with TypeScript interfaces or PropTypes (`suggestion`)
- [ ] No more than ~5-6 props without considering a redesign (`suggestion`)

---

### Keys and Lists

- [ ] All list renders provide a `key` prop (`critical`)
- [ ] Keys are stable unique IDs — not array indices (`suggestion`)
- [ ] Keys are not generated at render time (e.g. `Math.random()`, `uuid()`) (`critical`)

```jsx
// Flag as critical
{items.map((item) => <Item key={Math.random()} {...item} />)}
```

---

### Hooks

- [ ] Hooks called only at the top level — not inside conditions, loops, or nested functions (`critical`)
- [ ] `useEffect` always has a dependency array — never omitted (`critical`)
- [ ] Dependency array is complete — no missing values that would cause stale closures (`critical`)
- [ ] `useEffect` used for effects, not derived state (`suggestion`)
- [ ] Effects with subscriptions, timers, or event listeners have cleanup functions (`critical`)
- [ ] `useCallback` and `useMemo` used intentionally — not applied to everything (`nitpick`)
- [ ] Custom hooks follow the `use` prefix convention (`suggestion`)

```jsx
// Flag: missing cleanup
useEffect(() => {
  const id = setInterval(tick, 1000);
  // critical: no return () => clearInterval(id)
}, []);

// Flag: stale closure
useEffect(() => {
  fetchData(userId);   // userId missing from deps array
}, []);               // critical: stale closure risk
```

---

### State

- [ ] No direct state mutation (`critical`)
- [ ] Derived values are computed, not stored in state (`suggestion`)
- [ ] `useReducer` used when multiple related state values update together (`suggestion`)
- [ ] Server data is not stored in component state when a data-fetching library is available (`suggestion`)
- [ ] State is co-located as close to its usage as possible (`suggestion`)

```jsx
// Flag as critical
const [items, setItems] = useState([]);
const handleAdd = (item) => {
  items.push(item);      // direct mutation
  setItems(items);
};

// Suggest
const handleAdd = (item) => setItems((prev) => [...prev, item]);
```

---

### Props

- [ ] No prop drilling beyond two levels — suggest Context or lifting state (`suggestion`)
- [ ] No entire objects passed when only a subset of fields is used (`suggestion`)
- [ ] No callback props re-created on every render without `useCallback` when passed to memoised children (`suggestion`)
- [ ] No spreading all props onto DOM elements without filtering (`suggestion`)

```jsx
// Flag: spreading unknown props onto DOM elements
function Input({ label, ...props }) {
  return <input {...props} />;   // suggestion: may pass non-DOM attributes
}
```

---

### Performance

- [ ] `React.memo` used on components that re-render frequently with unchanged props (`suggestion`)
- [ ] No new objects or arrays created inline as props to memoised components (`suggestion`)
- [ ] Large components not needed on initial render use `React.lazy` + `Suspense` (`suggestion`)
- [ ] No unnecessary re-renders from context value objects recreated on every render (`suggestion`)

```jsx
// Flag: context value recreated on every render
<MyContext.Provider value={{ user, setUser }}>   // suggestion: memoize value

// Suggest
const contextValue = useMemo(() => ({ user, setUser }), [user, setUser]);
<MyContext.Provider value={contextValue}>
```

---

### Accessibility

- [ ] Interactive elements are keyboard accessible (`suggestion`)
- [ ] Semantic HTML used where appropriate — not `<div onClick>` instead of `<button>` (`suggestion`)
- [ ] All `<img>` elements have an `alt` attribute (`suggestion`)
- [ ] Form inputs have associated labels (`suggestion`)
- [ ] No focus outline removed without a visible alternative (`suggestion`)
- [ ] `role` and `aria-*` attributes used correctly — not just added to silence linting (`suggestion`)

---

### Event Handlers

- [ ] No async event handlers without explicit error handling (`critical`)
- [ ] Event handlers do not perform heavy synchronous work on every keystroke or scroll (`suggestion`)
- [ ] Debounce or throttle applied to high-frequency event handlers where appropriate (`suggestion`)

---

### Rendering

- [ ] No side effects during render (no `setState` during render, no direct DOM manipulation) (`critical`)
- [ ] Conditional rendering uses short-circuit or ternary — not `if/else` blocks inside JSX (`nitpick`)
- [ ] `null` returned for conditional rendering — not empty fragments or empty strings when avoidable (`nitpick`)
