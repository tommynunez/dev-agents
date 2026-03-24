# Skill: React Component Patterns

<!-- Metadata -->
<!-- scope: react agent -->
<!-- purpose: reference for composition patterns, component design, and when to use each -->

---

## Composition Over Inheritance

React favours composition — build complex UI by combining small, focused components rather than extending base classes.

Prefer:

- Passing components as props (`children`, named slots)
- Wrapping components to add behaviour (higher-order components, wrapper components)
- Sharing logic through custom hooks

Avoid:

- Deeply nested component hierarchies where each layer adds a thin abstraction
- Components that know too much about their children's internals

---

## Patterns

### Container / Presentational Split

Separate data concerns from rendering concerns.

```jsx
// Presentational — receives data via props, no data fetching
function UserCard({ name, avatarUrl, role }) {
  return (
    <div className="user-card">
      <img src={avatarUrl} alt={name} />
      <h3>{name}</h3>
      <span>{role}</span>
    </div>
  );
}

// Container — handles data fetching, passes result to presentational
function UserCardContainer({ userId }) {
  const { data: user, isLoading } = useUser(userId);
  if (isLoading) return <Skeleton />;
  return (
    <UserCard name={user.name} avatarUrl={user.avatarUrl} role={user.role} />
  );
}
```

**When to use:** When a component needs to be reusable across different data sources, or when you want to test the UI in isolation.

---

### Compound Components

A parent component manages shared state; child components are its named slots. Consumers compose the UI themselves.

```jsx
// Implementation
const TabContext = React.createContext(null);

function Tabs({ children, defaultTab }) {
  const [active, setActive] = useState(defaultTab);
  return (
    <TabContext.Provider value={{ active, setActive }}>
      <div className="tabs">{children}</div>
    </TabContext.Provider>
  );
}

function TabList({ children }) {
  return <div role="tablist">{children}</div>;
}

function Tab({ id, children }) {
  const { active, setActive } = useContext(TabContext);
  return (
    <button
      role="tab"
      aria-selected={active === id}
      onClick={() => setActive(id)}
    >
      {children}
    </button>
  );
}

function TabPanel({ id, children }) {
  const { active } = useContext(TabContext);
  if (active !== id) return null;
  return <div role="tabpanel">{children}</div>;
}

Tabs.List = TabList;
Tabs.Tab = Tab;
Tabs.Panel = TabPanel;

// Usage
<Tabs defaultTab="profile">
  <Tabs.List>
    <Tabs.Tab id="profile">Profile</Tabs.Tab>
    <Tabs.Tab id="settings">Settings</Tabs.Tab>
  </Tabs.List>
  <Tabs.Panel id="profile">
    <ProfileForm />
  </Tabs.Panel>
  <Tabs.Panel id="settings">
    <SettingsForm />
  </Tabs.Panel>
</Tabs>;
```

**When to use:** Complex components with multiple moving parts that consumers need to arrange flexibly (tabs, accordions, dropdowns, modals).

---

### Render Props

A component accepts a function as a prop and calls it to delegate rendering.

```jsx
function MouseTracker({ render }) {
  const [position, setPosition] = useState({ x: 0, y: 0 });
  const handleMouseMove = (e) => setPosition({ x: e.clientX, y: e.clientY });

  return <div onMouseMove={handleMouseMove}>{render(position)}</div>;
}

// Usage
<MouseTracker render={({ x, y }) => <Tooltip x={x} y={y} />} />;
```

**When to use:** When you need to share behaviour (not just state) between components and a custom hook is not sufficient because the shared code involves JSX. Note: custom hooks often replace this pattern in modern React.

---

### Higher-Order Components (HOC)

A function that takes a component and returns a new component with added behaviour.

```jsx
function withAuth(WrappedComponent) {
  return function AuthGuard(props) {
    const { isAuthenticated, isLoading } = useAuth();
    if (isLoading) return <LoadingSpinner />;
    if (!isAuthenticated) return <Redirect to="/login" />;
    return <WrappedComponent {...props} />;
  };
}

// Usage
const ProtectedDashboard = withAuth(Dashboard);
```

**When to use:** Cross-cutting concerns applied to multiple components (auth guards, analytics tracking, error boundaries). Prefer custom hooks where the added behaviour does not involve rendering.

**Avoid:** Stacking multiple HOCs — the props become hard to trace. Prefer composition or hooks.

---

### Custom Hooks for Logic Extraction

Extract stateful logic into a custom hook so it can be reused and tested independently.

```jsx
function useLocalStorage(key, initialValue) {
  const [value, setValue] = useState(() => {
    try {
      const stored = window.localStorage.getItem(key);
      return stored !== null ? JSON.parse(stored) : initialValue;
    } catch {
      return initialValue;
    }
  });

  const setStoredValue = useCallback(
    (newValue) => {
      try {
        setValue(newValue);
        window.localStorage.setItem(key, JSON.stringify(newValue));
      } catch (e) {
        console.error('useLocalStorage: write failed', e);
      }
    },
    [key]
  );

  return [value, setStoredValue];
}
```

**When to use:** Any time a component contains stateful logic that could be reused or that makes the component body hard to read.

---

### Controlled vs Uncontrolled Components

**Controlled** — React owns the value; parent passes value and onChange.

```jsx
function EmailInput({ value, onChange }) {
  return (
    <input
      type="email"
      value={value}
      onChange={(e) => onChange(e.target.value)}
    />
  );
}
```

**Uncontrolled** — the DOM owns the value; use `ref` to read it.

```jsx
function SearchForm({ onSubmit }) {
  const inputRef = useRef();
  const handleSubmit = () => onSubmit(inputRef.current.value);
  return (
    <>
      <input type="search" ref={inputRef} />
      <button onClick={handleSubmit}>Search</button>
    </>
  );
}
```

**Prefer controlled components** for form inputs that need validation, synchronisation with other state, or programmatic control. Use uncontrolled components for simple cases where you only need the value on submit.

---

### Component Slot Pattern (Named Children)

Provide named areas for consumers to inject content without prop drilling.

```jsx
function Card({ header, footer, children }) {
  return (
    <div className="card">
      {header && <div className="card-header">{header}</div>}
      <div className="card-body">{children}</div>
      {footer && <div className="card-footer">{footer}</div>}
    </div>
  );
}

// Usage
<Card header={<h2>Order Summary</h2>} footer={<Button>Checkout</Button>}>
  <OrderItemList items={items} />
</Card>;
```

**When to use:** Layout components that need flexible content areas without forcing consumers to use a specific data shape.

---

## When to Split a Component

Split a component when:

- It exceeds ~150 lines
- It renders visually distinct sections that could each change independently
- Part of it is reused elsewhere
- It handles both data fetching and rendering (split into container + presentational)
- A section of its JSX has its own local state

Do not split just to reduce line count — unnecessary splits increase indirection without benefit.
