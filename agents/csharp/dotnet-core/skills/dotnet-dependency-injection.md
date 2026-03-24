# Skill: .NET Core Dependency Injection

<!-- Metadata -->
<!-- scope: dotnet-core agent -->
<!-- purpose: DI patterns, service lifetimes, registration, and common pitfalls -->

---

## Service Lifetimes

| Lifetime    | Created                     | Disposed       | Use for                                                           |
| ----------- | --------------------------- | -------------- | ----------------------------------------------------------------- |
| `Singleton` | First request or startup    | App shutdown   | Stateless services, caches, config wrappers, HttpClient factories |
| `Scoped`    | Per HTTP request (or scope) | End of request | DbContext, unit of work, per-request state                        |
| `Transient` | Every resolution            | End of scope   | Lightweight, stateless, cheap to instantiate                      |

### Captive Dependency (Critical Anti-Pattern)

A captive dependency occurs when a longer-lived service holds a reference to a shorter-lived one. The most common mistake is injecting a `Scoped` service into a `Singleton`.

```csharp
// Bad — OrderService is Scoped, but EmailService is Singleton
// OrderService will never be disposed; DbContext leaks
public class EmailService   // Singleton
{
    private readonly IOrderService _orders;  // Scoped — captive dependency
    public EmailService(IOrderService orders) => _orders = orders;
}

// Good — resolve Scoped services inside a manually created scope
public class EmailService   // Singleton
{
    private readonly IServiceScopeFactory _scopeFactory;
    public EmailService(IServiceScopeFactory scopeFactory) => _scopeFactory = scopeFactory;

    public async Task SendOrderSummaryAsync(Guid orderId, CancellationToken ct)
    {
        using var scope = _scopeFactory.CreateScope();
        var orders = scope.ServiceProvider.GetRequiredService<IOrderService>();
        var order = await orders.GetByIdAsync(orderId, ct);
        // ...
    }
}
```

---

## Registration Patterns

### Basic Registration

```csharp
// Interface → implementation
services.AddScoped<IUserRepository, UserRepository>();
services.AddSingleton<ICacheService, RedisCacheService>();
services.AddTransient<IEmailValidator, EmailValidator>();

// Concrete type (no interface)
services.AddScoped<OrderProcessor>();

// Factory registration (when constructor injection is not sufficient)
services.AddScoped<IConnectionFactory>(sp =>
{
    var options = sp.GetRequiredService<IOptions<DatabaseOptions>>().Value;
    return new ConnectionFactory(options.ConnectionString);
});
```

### Grouped Registration via Extension Methods

Group related registrations into extension methods to keep `Program.cs` clean:

```csharp
// Services/ServiceCollectionExtensions.cs
public static class ServiceCollectionExtensions
{
    public static IServiceCollection AddOrderModule(this IServiceCollection services)
    {
        services.AddScoped<IOrderRepository, OrderRepository>();
        services.AddScoped<IOrderService, OrderService>();
        services.AddScoped<IOrderNotifier, EmailOrderNotifier>();
        return services;
    }

    public static IServiceCollection AddInfrastructure(
        this IServiceCollection services,
        IConfiguration configuration)
    {
        services.AddDbContext<AppDbContext>(options =>
            options.UseSqlServer(configuration.GetConnectionString("Default")));

        services.AddStackExchangeRedisCache(options =>
            options.Configuration = configuration.GetConnectionString("Redis"));

        return services;
    }
}

// Program.cs
builder.Services
    .AddOrderModule()
    .AddInfrastructure(builder.Configuration);
```

### Multiple Implementations

```csharp
// Register multiple implementations of the same interface
services.AddScoped<INotificationChannel, EmailNotificationChannel>();
services.AddScoped<INotificationChannel, SmsNotificationChannel>();
services.AddScoped<INotificationChannel, PushNotificationChannel>();

// Inject all implementations as IEnumerable<T>
public class NotificationDispatcher
{
    private readonly IEnumerable<INotificationChannel> _channels;
    public NotificationDispatcher(IEnumerable<INotificationChannel> channels)
        => _channels = channels;
}
```

### Keyed Services (NET 8+)

```csharp
services.AddKeyedScoped<IStorageProvider, LocalStorageProvider>("local");
services.AddKeyedScoped<IStorageProvider, AzureBlobStorageProvider>("azure");

// Resolve by key
public class FileService([FromKeyedServices("azure")] IStorageProvider storage) { }
```

---

## HttpClient Registration

Never instantiate `HttpClient` directly — use `IHttpClientFactory` to avoid socket exhaustion.

```csharp
// Named client
services.AddHttpClient("payments", client =>
{
    client.BaseAddress = new Uri("https://api.payments.example.com/");
    client.DefaultRequestHeaders.Add("Accept", "application/json");
});

// Typed client (preferred for dedicated API clients)
services.AddHttpClient<IPaymentsApiClient, PaymentsApiClient>(client =>
{
    client.BaseAddress = new Uri("https://api.payments.example.com/");
});

public class PaymentsApiClient
{
    private readonly HttpClient _http;
    public PaymentsApiClient(HttpClient http) => _http = http;
}
```

---

## Validating Registrations at Startup

Catch missing registrations and captive dependencies at startup rather than at runtime:

```csharp
// Program.cs — development only
if (builder.Environment.IsDevelopment())
{
    builder.Host.UseDefaultServiceProvider(options =>
    {
        options.ValidateScopes = true;      // detects captive dependencies
        options.ValidateOnBuild = true;     // detects missing registrations
    });
}
```

---

## Common Pitfalls

| Pitfall                                                                 | Severity   | Fix                                          |
| ----------------------------------------------------------------------- | ---------- | -------------------------------------------- |
| Injecting `Scoped` into `Singleton`                                     | Critical   | Use `IServiceScopeFactory`                   |
| Using service locator (`sp.GetService`) in application code             | Suggestion | Inject via constructor                       |
| Registering `DbContext` as `Singleton`                                  | Critical   | Use default `Scoped` lifetime                |
| Not calling `ValidateScopes` in development                             | Suggestion | Enable in dev `UseDefaultServiceProvider`    |
| Registering the same service twice with different lifetimes             | Critical   | Audit registrations; later registration wins |
| Resolving services in `ConfigureServices` before the container is built | Critical   | Use factory delegates or `IStartupFilter`    |

# Skill: .NET Core Dependency Injection

<!-- Metadata -->
<!-- scope: dotnet-core agent -->
<!-- purpose: DI patterns, service lifetimes, registration, and common pitfalls -->

---

## Service Lifetimes

| Lifetime    | Created                     | Disposed       | Use for                                                           |
| ----------- | --------------------------- | -------------- | ----------------------------------------------------------------- |
| `Singleton` | First request or startup    | App shutdown   | Stateless services, caches, config wrappers, HttpClient factories |
| `Scoped`    | Per HTTP request (or scope) | End of request | DbContext, unit of work, per-request state                        |
| `Transient` | Every resolution            | End of scope   | Lightweight, stateless, cheap to instantiate                      |

### Captive Dependency (Critical Anti-Pattern)

A captive dependency occurs when a longer-lived service holds a reference to a shorter-lived one. The most common mistake is injecting a `Scoped` service into a `Singleton`.

```csharp
// Bad — OrderService is Scoped, but EmailService is Singleton
// OrderService will never be disposed; DbContext leaks
public class EmailService   // Singleton
{
    private readonly IOrderService _orders;  // Scoped — captive dependency
    public EmailService(IOrderService orders) => _orders = orders;
}

// Good — resolve Scoped services inside a manually created scope
public class EmailService   // Singleton
{
    private readonly IServiceScopeFactory _scopeFactory;
    public EmailService(IServiceScopeFactory scopeFactory) => _scopeFactory = scopeFactory;

    public async Task SendOrderSummaryAsync(Guid orderId, CancellationToken ct)
    {
        using var scope = _scopeFactory.CreateScope();
        var orders = scope.ServiceProvider.GetRequiredService<IOrderService>();
        var order = await orders.GetByIdAsync(orderId, ct);
        // ...
    }
}
```

---

## Registration Patterns

### Basic Registration

```csharp
// Interface → implementation
services.AddScoped<IUserRepository, UserRepository>();
services.AddSingleton<ICacheService, RedisCacheService>();
services.AddTransient<IEmailValidator, EmailValidator>();

// Concrete type (no interface)
services.AddScoped<OrderProcessor>();

// Factory registration (when constructor injection is not sufficient)
services.AddScoped<IConnectionFactory>(sp =>
{
    var options = sp.GetRequiredService<IOptions<DatabaseOptions>>().Value;
    return new ConnectionFactory(options.ConnectionString);
});
```

### Grouped Registration via Extension Methods

Group related registrations into extension methods to keep `Program.cs` clean:

```csharp
// Services/ServiceCollectionExtensions.cs
public static class ServiceCollectionExtensions
{
    public static IServiceCollection AddOrderModule(this IServiceCollection services)
    {
        services.AddScoped<IOrderRepository, OrderRepository>();
        services.AddScoped<IOrderService, OrderService>();
        services.AddScoped<IOrderNotifier, EmailOrderNotifier>();
        return services;
    }

    public static IServiceCollection AddInfrastructure(
        this IServiceCollection services,
        IConfiguration configuration)
    {
        services.AddDbContext<AppDbContext>(options =>
            options.UseSqlServer(configuration.GetConnectionString("Default")));

        services.AddStackExchangeRedisCache(options =>
            options.Configuration = configuration.GetConnectionString("Redis"));

        return services;
    }
}

// Program.cs
builder.Services
    .AddOrderModule()
    .AddInfrastructure(builder.Configuration);
```

### Multiple Implementations

```csharp
// Register multiple implementations of the same interface
services.AddScoped<INotificationChannel, EmailNotificationChannel>();
services.AddScoped<INotificationChannel, SmsNotificationChannel>();
services.AddScoped<INotificationChannel, PushNotificationChannel>();

// Inject all implementations as IEnumerable<T>
public class NotificationDispatcher
{
    private readonly IEnumerable<INotificationChannel> _channels;
    public NotificationDispatcher(IEnumerable<INotificationChannel> channels)
        => _channels = channels;
}
```

### Keyed Services (NET 8+)

```csharp
services.AddKeyedScoped<IStorageProvider, LocalStorageProvider>("local");
services.AddKeyedScoped<IStorageProvider, AzureBlobStorageProvider>("azure");

// Resolve by key
public class FileService([FromKeyedServices("azure")] IStorageProvider storage) { }
```

---

## HttpClient Registration

Never instantiate `HttpClient` directly — use `IHttpClientFactory` to avoid socket exhaustion.

```csharp
// Named client
services.AddHttpClient("payments", client =>
{
    client.BaseAddress = new Uri("https://api.payments.example.com/");
    client.DefaultRequestHeaders.Add("Accept", "application/json");
});

// Typed client (preferred for dedicated API clients)
services.AddHttpClient<IPaymentsApiClient, PaymentsApiClient>(client =>
{
    client.BaseAddress = new Uri("https://api.payments.example.com/");
});

public class PaymentsApiClient
{
    private readonly HttpClient _http;
    public PaymentsApiClient(HttpClient http) => _http = http;
}
```

---

## Validating Registrations at Startup

Catch missing registrations and captive dependencies at startup rather than at runtime:

```csharp
// Program.cs — development only
if (builder.Environment.IsDevelopment())
{
    builder.Host.UseDefaultServiceProvider(options =>
    {
        options.ValidateScopes = true;      // detects captive dependencies
        options.ValidateOnBuild = true;     // detects missing registrations
    });
}
```

---

## Common Pitfalls

| Pitfall                                                                 | Severity   | Fix                                          |
| ----------------------------------------------------------------------- | ---------- | -------------------------------------------- |
| Injecting `Scoped` into `Singleton`                                     | Critical   | Use `IServiceScopeFactory`                   |
| Using service locator (`sp.GetService`) in application code             | Suggestion | Inject via constructor                       |
| Registering `DbContext` as `Singleton`                                  | Critical   | Use default `Scoped` lifetime                |
| Not calling `ValidateScopes` in development                             | Suggestion | Enable in dev `UseDefaultServiceProvider`    |
| Registering the same service twice with different lifetimes             | Critical   | Audit registrations; later registration wins |
| Resolving services in `ConfigureServices` before the container is built | Critical   | Use factory delegates or `IStartupFilter`    |
