# Skill: C# Code Review

<!-- Metadata -->
<!-- scope: csharp agent and all child agents -->
<!-- purpose: C#-specific review checklist, extending the base review rules -->

---

## Review Checklist

Use alongside the base agent review rules. All base checks still apply.

---

### Async and Threading

- [ ] No `.Result` or `.Wait()` on Tasks in non-console, non-test code (`critical` — deadlock risk)
- [ ] No `async void` methods outside event handlers (`critical`)
- [ ] All async public methods accept a `CancellationToken` parameter (`suggestion`)
- [ ] `CancellationToken` is passed through to all inner async calls (`suggestion`)
- [ ] `ConfigureAwait(false)` used consistently in library/infrastructure code (`suggestion`)
- [ ] No `Thread.Sleep` — use `await Task.Delay` in async contexts (`suggestion`)
- [ ] No `Task.Run` wrapping synchronous code to fake async (`suggestion`)

```csharp
// Flag as critical
var result = _service.GetDataAsync().Result;   // deadlock risk

// Flag as suggestion
public async Task DoWorkAsync()
{
    await Task.Run(() => SynchronousWork());   // fake async
}
```

---

### Null Safety

- [ ] Nullable reference types enabled at project level (`suggestion`)
- [ ] All parameters validated at public method boundaries (`suggestion`)
- [ ] `!` null-forgiving operator used without a justifying comment (`nitpick`)
- [ ] Null-conditional (`?.`) and null-coalescing (`??`) operators used for null-safe access (`suggestion`)
- [ ] `ArgumentNullException.ThrowIfNull` used for null guard clauses (C# 10+) (`suggestion`)

```csharp
// Flag: missing guard
public void Process(Order order)
{
    // no null check — suggestion to add ArgumentNullException.ThrowIfNull(order)
    _processor.Handle(order.Items);
}
```

---

### LINQ

- [ ] `First()` used where the element may not exist — suggest `FirstOrDefault()` with null check (`suggestion`)
- [ ] `IEnumerable<T>` iterated more than once without materialising — suggest `.ToList()` (`suggestion`)
- [ ] LINQ used for side effects (`suggestion` — use `foreach` instead)
- [ ] Long LINQ chains without intermediate variables that make intent hard to follow (`nitpick`)

```csharp
// Flag: multiple enumeration risk
IEnumerable<Order> orders = GetOrders();
var count = orders.Count();     // first enumeration
var first = orders.First();     // second enumeration — suggestion

// Flag: LINQ for side effects
users.ToList().ForEach(u => _repository.Save(u));   // suggestion: use foreach
```

---

### Exception Handling

- [ ] Catching `Exception` without re-throwing at a boundary (`suggestion`)
- [ ] Empty or swallowing `catch` blocks (`critical`)
- [ ] Exceptions used for control flow (`suggestion`)
- [ ] Custom exception types not used for domain errors callers need to distinguish (`suggestion`)
- [ ] Inner exception omitted when wrapping (`suggestion`)

```csharp
// Flag as critical
try { await _service.ProcessAsync(); }
catch (Exception) { }   // silent swallow

// Flag as suggestion
try { ... }
catch (Exception ex)
{
    throw new ServiceException("Processing failed");   // inner exception lost
}

// Suggest
throw new ServiceException("Processing failed", ex);
```

---

### Disposables and Resources

- [ ] `IDisposable` types not wrapped in `using` or `await using` (`critical`)
- [ ] `HttpClient` instantiated per-request instead of using `IHttpClientFactory` (`suggestion`)
- [ ] Database connections or contexts not disposed after use (`critical`)

```csharp
// Flag as critical
var connection = new SqlConnection(connStr);
connection.Open();
// ... no using or dispose
```

---

### Type Design

- [ ] Public mutable setters on domain objects without justification (`suggestion`)
- [ ] Classes not marked `sealed` when inheritance is not intended (`nitpick`)
- [ ] `abstract class` used when an `interface` would suffice (`suggestion`)
- [ ] Records not used for DTOs and value objects (`suggestion`)
- [ ] Magic strings used where an enum or constant would be clearer (`suggestion`)

---

### Performance

- [ ] `string` concatenation in a loop — suggest `StringBuilder` (`suggestion`)
- [ ] `ToList()` called unnecessarily on already-materialised collections (`nitpick`)
- [ ] Large struct passed by value in a hot path — suggest `in` parameter or convert to class (`suggestion`)
- [ ] Synchronous file or network I/O on a thread-pool thread (`critical`)
- [ ] LINQ `.Select().Where()` that could be a combined predicate (`nitpick`)

---

### Naming and Style

- [ ] Private fields not using `_camelCase` convention (`nitpick`)
- [ ] `var` used when the type is not obvious from the right-hand side (`nitpick`)
- [ ] Explicit type used when `var` would be clearer and type is evident (`nitpick`)
- [ ] Method name does not reflect async nature — missing `Async` suffix (`suggestion`)
- [ ] Boolean variable or property does not read as a predicate (`nitpick`)
