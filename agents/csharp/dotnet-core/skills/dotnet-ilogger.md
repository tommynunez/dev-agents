# Skill: .NET Core ILogger

<!-- Metadata -->
<!-- scope: dotnet-core agent -->
<!-- purpose: Structured logging with ILogger, log levels, categories, scopes, and provider configuration -->
<!-- nuget: Microsoft.Extensions.Logging (included in ASP.NET Core — no extra package needed) -->

---

## Setup

`ILogger` is built into ASP.NET Core — no extra package is required. Providers (console, file, third-party) are configured in `Program.cs`:

```csharp
// Program.cs
builder.Logging
    .ClearProviders()                  // remove defaults if you want full control
    .AddConsole()                      // structured console output
    .AddDebug()                        // Visual Studio output window
    .SetMinimumLevel(LogLevel.Information);

// Per-category minimum levels
builder.Logging.AddFilter("Microsoft",              LogLevel.Warning);
builder.Logging.AddFilter("Microsoft.EntityFrameworkCore", LogLevel.Warning);
builder.Logging.AddFilter("System",                 LogLevel.Warning);
builder.Logging.AddFilter("MyApp",                  LogLevel.Debug);
```

For production, use a structured logging provider such as Serilog or NLog rather than the built-in console provider:

```bash
dotnet add package Serilog.AspNetCore
dotnet add package Serilog.Sinks.Console
dotnet add package Serilog.Sinks.Seq          # or your chosen sink
```

```csharp
// Program.cs — Serilog as the underlying provider
builder.Host.UseSerilog((ctx, config) =>
    config
        .ReadFrom.Configuration(ctx.Configuration)
        .Enrich.FromLogContext()
        .WriteTo.Console(new JsonFormatter())
        .WriteTo.Seq(ctx.Configuration["Seq:Url"]!));
```

---

## Injecting ILogger

Always inject `ILogger<T>` where `T` is the class that owns the logger. This sets the log category to the fully qualified class name, making it easy to filter logs by class.

```csharp
public class OrderService
{
    private readonly ILogger<OrderService> _logger;
    private readonly IOrderRepository _repository;

    public OrderService(ILogger<OrderService> logger, IOrderRepository repository)
    {
        _logger     = logger;
        _repository = repository;
    }
}
```

Never inject `ILoggerFactory` and call `CreateLogger` manually unless you are writing infrastructure code that creates loggers dynamically.

---

## Log Levels

Use the correct level for each message. Incorrect levels make filtering useless and flood production logs with noise.

| Level         | Method           | When to use                                                                                         |
| ------------- | ---------------- | --------------------------------------------------------------------------------------------------- |
| `Trace`       | `LogTrace`       | Highly detailed diagnostic data — disabled in production by default                                 |
| `Debug`       | `LogDebug`       | Development-time diagnostics, variable values, internal flow                                        |
| `Information` | `LogInformation` | Normal application events — request received, order created, user logged in                         |
| `Warning`     | `LogWarning`     | Unexpected but recoverable situations — retry attempt, fallback used, config missing with a default |
| `Error`       | `LogError`       | Failures that affect the current operation but not the whole application                            |
| `Critical`    | `LogCritical`    | Failures requiring immediate attention — data corruption, application unable to start               |

```csharp
_logger.LogTrace("Entering GetByIdAsync with id {OrderId}", orderId);
_logger.LogDebug("Cache miss for order {OrderId} — querying database", orderId);
_logger.LogInformation("Order {OrderId} created for customer {CustomerId}", order.Id, order.CustomerId);
_logger.LogWarning("Payment retry {Attempt} of {MaxAttempts} for order {OrderId}", attempt, max, orderId);
_logger.LogError(ex, "Failed to save order {OrderId}", orderId);
_logger.LogCritical(ex, "Database connection pool exhausted — application cannot process requests");
```

---

## Structured Logging — Message Templates

Always use message templates with named placeholders, not string interpolation or concatenation. This is the most important rule for structured logging — it allows log sinks to index and query individual properties.

```csharp
// Bad — string interpolation destroys structure; properties cannot be queried
_logger.LogInformation($"Order {orderId} created for customer {customerId}");
_logger.LogInformation("Order " + orderId + " created");

// Good — named placeholders become queryable structured properties
_logger.LogInformation("Order {OrderId} created for customer {CustomerId}", orderId, customerId);
```

### Naming conventions for placeholders

- Use PascalCase for placeholder names: `{OrderId}`, `{CustomerId}`, `{ElapsedMs}`
- Use consistent names across the codebase — `{UserId}` everywhere, not `{UserId}` in one place and `{UserIdentifier}` in another
- Prefix with `@` to serialise an object as structured data rather than calling `.ToString()`:

```csharp
// Logs the full object as structured properties (Serilog destructuring)
_logger.LogInformation("Order created {@Order}", order);

// Logs only the string representation
_logger.LogInformation("Order created {Order}", order.ToString());
```

---

## Logging Exceptions

Always pass the exception as the **first argument** — not as part of the message template. Passing it as the first argument attaches it as structured exception data including the stack trace.

```csharp
// Bad — exception becomes a string in the message; stack trace is lost
_logger.LogError("Failed to process order {OrderId}: {Error}", orderId, ex.Message);

// Good — exception is attached as structured data
_logger.LogError(ex, "Failed to process order {OrderId}", orderId);
_logger.LogWarning(ex, "Transient error on attempt {Attempt} for order {OrderId}", attempt, orderId);
```

---

## Log Scopes

Use scopes to attach contextual properties to all log messages within a block — useful for request-level or operation-level context.

```csharp
using (_logger.BeginScope("Processing order {OrderId} for customer {CustomerId}", orderId, customerId))
{
    // All log messages within this block include OrderId and CustomerId automatically
    _logger.LogInformation("Validating order items");
    await ValidateItemsAsync(order, ct);

    _logger.LogInformation("Calculating shipping cost");
    await CalculateShippingAsync(order, ct);

    _logger.LogInformation("Order processing complete");
}
```

For web applications, middleware-level scopes (e.g. correlation ID, request ID) are typically added by the framework automatically or via Serilog enrichers.

---

## Performance — IsEnabled and LoggerMessage

### Check IsEnabled before expensive log preparation

```csharp
// Avoid building an expensive string or object when the log level is disabled
if (_logger.IsEnabled(LogLevel.Debug))
{
    var snapshot = BuildExpensiveDebugSnapshot(order);
    _logger.LogDebug("Order snapshot: {@Snapshot}", snapshot);
}
```

### LoggerMessage source generator (preferred for hot paths)

`LoggerMessage` attributes generate high-performance, allocation-free logging methods at compile time. Use them for log statements in hot code paths.

```csharp
public partial class OrderService
{
    [LoggerMessage(Level = LogLevel.Information, Message = "Order {OrderId} created for customer {CustomerId}")]
    private partial void LogOrderCreated(Guid orderId, Guid customerId);

    [LoggerMessage(Level = LogLevel.Error, Message = "Failed to save order {OrderId}")]
    private partial void LogOrderSaveFailed(Exception ex, Guid orderId);

    [LoggerMessage(Level = LogLevel.Warning, Message = "Payment retry {Attempt} of {MaxAttempts} for order {OrderId}")]
    private partial void LogPaymentRetry(int attempt, int maxAttempts, Guid orderId);
}

// Usage — identical to calling _logger.LogInformation(...)
LogOrderCreated(order.Id, order.CustomerId);
LogOrderSaveFailed(ex, order.Id);
```

The source generator checks placeholder names at compile time, eliminating a whole class of runtime bugs.

---

## What to Log

**Always log:**

- Application startup and shutdown events
- Requests received and responses sent (at `Information` or via middleware)
- Significant state changes — order created, payment processed, user registered
- Failures and exceptions with context (`LogError` with exception + relevant IDs)
- Retries and fallbacks (`LogWarning`)
- External service calls and their outcomes (at `Debug` or `Information`)

**Never log:**

- Passwords, tokens, API keys, or any credentials
- Full credit card numbers, national ID numbers, or other PII without masking
- Request/response bodies that may contain sensitive data unless explicitly sanitised
- High-frequency events at `Information` — use `Debug` or `Trace` so they can be filtered out

```csharp
// Bad — logs sensitive data
_logger.LogInformation("User {Email} logged in with password {Password}", email, password);

// Good — log only what is needed to diagnose issues
_logger.LogInformation("User {UserId} authenticated successfully", userId);
```

---

## Configuration via appsettings.json

```json
{
  "Logging": {
    "LogLevel": {
      "Default": "Information",
      "Microsoft": "Warning",
      "Microsoft.EntityFrameworkCore.Database.Command": "Warning",
      "System": "Warning",
      "MyApp": "Debug"
    },
    "Console": {
      "FormatterName": "json"
    }
  }
}
```

Per-environment overrides in `appsettings.Development.json`:

```json
{
  "Logging": {
    "LogLevel": {
      "Default": "Debug",
      "Microsoft.EntityFrameworkCore.Database.Command": "Information"
    }
  }
}
```

---

## Common Pitfalls

| Pitfall                                                                | Severity   | Fix                                                                   |
| ---------------------------------------------------------------------- | ---------- | --------------------------------------------------------------------- |
| String interpolation in log messages (`$"..."`)                        | Critical   | Use message templates with named placeholders                         |
| Exception passed as a placeholder argument, not the first parameter    | Critical   | `LogError(ex, "message {Id}", id)` — exception is always first        |
| Logging sensitive data (passwords, tokens, PII)                        | Critical   | Mask or omit sensitive fields before logging                          |
| Using `LogInformation` for high-frequency events in hot paths          | Suggestion | Use `LogDebug` or `LogTrace` so they can be filtered                  |
| Injecting `ILoggerFactory` instead of `ILogger<T>` in application code | Suggestion | Inject `ILogger<T>` directly — category is set automatically          |
| Not checking `IsEnabled` before constructing expensive log payloads    | Suggestion | Guard with `IsEnabled(LogLevel.Debug)`                                |
| Concatenating strings instead of using placeholders                    | Critical   | Placeholders are required for structured logging to work              |
| Inconsistent placeholder names across the codebase                     | Suggestion | Define a shared naming convention — `{UserId}` not `{UserIdentifier}` |
| Not filtering `Microsoft.*` and `System.*` namespaces in production    | Suggestion | Set `Microsoft` and `System` to `Warning` in production config        |
| Using `Console.WriteLine` or `Debug.WriteLine` instead of `ILogger`    | Suggestion | Always use `ILogger` — console writes bypass the logging pipeline     |

---

## Review Checklist

- [ ] `ILogger<T>` injected — not `ILoggerFactory` or static logger (`suggestion`)
- [ ] Message templates used — no string interpolation or concatenation (`critical`)
- [ ] Exception passed as first argument to `LogError` / `LogWarning` — not in the message (`critical`)
- [ ] No sensitive data (passwords, tokens, PII) logged (`critical`)
- [ ] Log levels appropriate for each message — no `Information` in hot loops (`suggestion`)
- [ ] Placeholder names are PascalCase and consistent across the codebase (`suggestion`)
- [ ] `IsEnabled` check used before constructing expensive log payloads (`suggestion`)
- [ ] `LoggerMessage` source generator used for high-frequency log statements (`suggestion`)
- [ ] `Microsoft.*` and `System.*` filtered to `Warning` in production config (`suggestion`)
- [ ] Log scopes used to attach request or operation context where appropriate (`suggestion`)
