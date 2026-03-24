# Skill: Clean Architecture

<!-- Metadata -->
<!-- scope: csharp agent and all child agents -->
<!-- purpose: Clean Architecture structure, layer responsibilities, dependency rules, and patterns -->
<!-- note: this is architectural guidance — it applies regardless of framework or library choices -->
<!-- see also: dotnet-dependency-injection.md, dotnet-ef-core.md -->

---

## Overview

Clean Architecture organises code into concentric layers where **dependencies only point inward**. The inner layers define the rules of the system; the outer layers handle infrastructure, UI, and delivery mechanisms. Inner layers have no knowledge of outer layers.

```
┌──────────────────────────────────────┐
│           Infrastructure             │  EF Core, HTTP clients, email, file system
│  ┌────────────────────────────────┐  │
│  │          Application           │  │  Use cases, commands, queries, DTOs
│  │  ┌──────────────────────────┐  │  │
│  │  │         Domain           │  │  │  Entities, value objects, domain events
│  │  │   (no dependencies)      │  │  │
│  │  └──────────────────────────┘  │  │
│  └────────────────────────────────┘  │
└──────────────────────────────────────┘
         ▲
    Presentation                           API controllers, Minimal API endpoints
```

The **dependency rule**: source code dependencies must point inward only. Nothing in the Domain knows about Application. Nothing in Application knows about Infrastructure. Nothing in any of these knows about Presentation.

---

## Project Structure

```
src/
├── Domain/
│   MyApp.Domain.csproj
│
├── Application/
│   MyApp.Application.csproj
│   (references Domain only)
│
├── Infrastructure/
│   MyApp.Infrastructure.csproj
│   (references Application and Domain)
│
├── Api/
│   MyApp.Api.csproj
│   (references Application and Infrastructure)
│
tests/
├── Domain.Tests/
├── Application.Tests/
└── Infrastructure.Tests/
```

Enforce the dependency rule via project references — Infrastructure cannot be referenced by Domain or Application. The compiler enforces what architecture diagrams can only suggest.

---

## Layer Responsibilities

### Domain

The core of the system. No framework dependencies, no NuGet packages beyond utilities like `FluentValidation` or `MediatR` contracts. Should compile and be testable with zero infrastructure.

**Contains:**

- Entities and aggregate roots
- Value objects
- Domain events
- Domain exceptions
- Repository interfaces (defined here, implemented in Infrastructure)
- Domain service interfaces for complex business rules

```csharp
// Entity with encapsulated behaviour
public class Order
{
    private readonly List<OrderItem> _items = [];

    public Guid Id { get; private set; }
    public Guid CustomerId { get; private set; }
    public OrderStatus Status { get; private set; }
    public IReadOnlyList<OrderItem> Items => _items.AsReadOnly();

    private Order() { }   // for EF Core

    public static Order Create(Guid customerId)
    {
        ArgumentNullException.ThrowIfNull(customerId);
        return new Order
        {
            Id         = Guid.NewGuid(),
            CustomerId = customerId,
            Status     = OrderStatus.Pending,
        };
    }

    public void AddItem(Guid productId, int quantity, decimal unitPrice)
    {
        if (Status != OrderStatus.Pending)
            throw new DomainException($"Cannot add items to an order with status {Status}.");

        if (quantity <= 0)
            throw new DomainException("Quantity must be greater than zero.");

        _items.Add(new OrderItem(productId, quantity, unitPrice));
    }

    public void Confirm()
    {
        if (Status != OrderStatus.Pending)
            throw new DomainException("Only pending orders can be confirmed.");

        if (_items.Count == 0)
            throw new DomainException("Cannot confirm an order with no items.");

        Status = OrderStatus.Confirmed;
        // Raise domain event if using event-driven patterns
    }
}
```

**Does NOT contain:**

- `DbContext` or any EF Core types
- `HttpClient` or any HTTP concerns
- `ILogger` (domain logic does not log)
- DTOs or view models
- ASP.NET Core attributes or middleware

### Application

Orchestrates use cases by coordinating Domain objects and calling interfaces defined in Domain. Knows about the Domain but not about Infrastructure.

**Contains:**

- Commands and queries (CQRS handlers via MediatR or plain classes)
- DTOs and response models
- Application service interfaces (e.g. `IEmailSender`, `ICurrentUserService`)
- Mapping logic or AutoMapper profiles
- Validation (FluentValidation validators for commands/queries)
- Pipeline behaviours (logging, validation, transaction handling)

```csharp
// Command
public record CreateOrderCommand(Guid CustomerId, List<OrderItemRequest> Items)
    : IRequest<Guid>;

// Handler
public class CreateOrderHandler : IRequestHandler<CreateOrderCommand, Guid>
{
    private readonly IOrderRepository _orders;
    private readonly IUnitOfWork      _unitOfWork;

    public CreateOrderHandler(IOrderRepository orders, IUnitOfWork unitOfWork)
    {
        _orders     = orders;
        _unitOfWork = unitOfWork;
    }

    public async Task<Guid> Handle(CreateOrderCommand command, CancellationToken ct)
    {
        var order = Order.Create(command.CustomerId);

        foreach (var item in command.Items)
            order.AddItem(item.ProductId, item.Quantity, item.UnitPrice);

        await _orders.AddAsync(order, ct);
        await _unitOfWork.SaveChangesAsync(ct);

        return order.Id;
    }
}
```

**Does NOT contain:**

- EF Core queries or `DbContext`
- `HttpClient` calls
- Controller or endpoint logic
- Concrete infrastructure implementations

### Infrastructure

Implements the interfaces defined in Domain and Application. All I/O — database, email, file system, external HTTP APIs — lives here.

**Contains:**

- EF Core `DbContext` and entity configurations
- Repository implementations
- External API clients (`HttpClient` wrappers)
- Email, SMS, push notification senders
- File storage implementations
- `IServiceCollection` extension methods for registering infrastructure services

```csharp
// Repository implementation — Infrastructure knows about EF Core; Domain does not
public class OrderRepository : IOrderRepository
{
    private readonly AppDbContext _context;

    public OrderRepository(AppDbContext context) => _context = context;

    public async Task<Order?> GetByIdAsync(Guid id, CancellationToken ct)
        => await _context.Orders
            .Include(o => o.Items)
            .FirstOrDefaultAsync(o => o.Id == id, ct);

    public async Task AddAsync(Order order, CancellationToken ct)
        => await _context.Orders.AddAsync(order, ct);
}
```

**Does NOT contain:**

- Business rules or domain logic
- Use case orchestration
- Direct references to presentation concerns

### Presentation (Api)

The entry point. Translates HTTP requests into Application commands/queries and HTTP responses from the results. As thin as possible — no business logic.

**Contains:**

- Minimal API endpoint definitions or MVC controllers
- Request/response models specific to the HTTP contract
- Middleware and filters
- DI composition root (`Program.cs`)
- Authentication and authorisation configuration

```csharp
// Thin endpoint — translates HTTP to a command, returns a result
static async Task<Results<Created, ValidationProblem>> CreateOrder(
    CreateOrderRequest  request,
    ISender             sender,
    CancellationToken   ct)
{
    var command = new CreateOrderCommand(request.CustomerId, request.Items);
    var orderId = await sender.Send(command, ct);
    return TypedResults.Created($"/api/v1/orders/{orderId}");
}
```

---

## Repository and Unit of Work

Define interfaces in Domain, implement them in Infrastructure.

```csharp
// Domain/Interfaces/IOrderRepository.cs
public interface IOrderRepository
{
    Task<Order?> GetByIdAsync(Guid id, CancellationToken ct);
    Task<IReadOnlyList<Order>> GetByCustomerAsync(Guid customerId, CancellationToken ct);
    Task AddAsync(Order order, CancellationToken ct);
    void Remove(Order order);
}

// Domain/Interfaces/IUnitOfWork.cs
public interface IUnitOfWork
{
    Task<int> SaveChangesAsync(CancellationToken ct);
}

// Infrastructure/Persistence/AppDbContext.cs
// AppDbContext implements IUnitOfWork — SaveChangesAsync satisfies the interface
public class AppDbContext : DbContext, IUnitOfWork
{
    // ...
}
```

---

## CQRS with MediatR

Clean Architecture pairs naturally with CQRS. Commands mutate state; queries return data. Keep them separate.

```csharp
// Command — returns only what is needed to locate the created resource
public record CreateOrderCommand(Guid CustomerId, List<OrderItemRequest> Items)
    : IRequest<Guid>;

// Query — returns a DTO, no domain entity crosses the Application boundary
public record GetOrderByIdQuery(Guid OrderId)
    : IRequest<OrderDto?>;

public class GetOrderByIdHandler : IRequestHandler<GetOrderByIdQuery, OrderDto?>
{
    private readonly IOrderRepository _orders;
    private readonly IMapper _mapper;

    public GetOrderByIdHandler(IOrderRepository orders, IMapper mapper)
    {
        _orders = orders;
        _mapper = mapper;
    }

    public async Task<OrderDto?> Handle(GetOrderByIdQuery query, CancellationToken ct)
    {
        var order = await _orders.GetByIdAsync(query.OrderId, ct);
        return order is null ? null : _mapper.Map<OrderDto>(order);
    }
}
```

---

## Pipeline Behaviours

Use MediatR pipeline behaviours for cross-cutting concerns — validation, logging, transactions — rather than duplicating them in every handler.

```csharp
// Validation behaviour — runs FluentValidation before the handler
public class ValidationBehaviour<TRequest, TResponse>
    : IPipelineBehavior<TRequest, TResponse>
    where TRequest : IRequest<TResponse>
{
    private readonly IEnumerable<IValidator<TRequest>> _validators;

    public ValidationBehaviour(IEnumerable<IValidator<TRequest>> validators)
        => _validators = validators;

    public async Task<TResponse> Handle(
        TRequest request,
        RequestHandlerDelegate<TResponse> next,
        CancellationToken ct)
    {
        if (!_validators.Any()) return await next();

        var context = new ValidationContext<TRequest>(request);
        var failures = _validators
            .Select(v => v.Validate(context))
            .SelectMany(r => r.Errors)
            .Where(e => e is not null)
            .ToList();

        if (failures.Count > 0)
            throw new ValidationException(failures);

        return await next();
    }
}

// Registration
services.AddTransient(typeof(IPipelineBehavior<,>), typeof(ValidationBehaviour<,>));
```

---

## Domain Events

Raise domain events from aggregate roots to notify other parts of the system about state changes without creating direct dependencies.

```csharp
// Domain/Events/OrderConfirmedEvent.cs
public record OrderConfirmedEvent(Guid OrderId, Guid CustomerId) : INotification;

// Raise in the aggregate
public void Confirm()
{
    if (Status != OrderStatus.Pending)
        throw new DomainException("Only pending orders can be confirmed.");

    Status = OrderStatus.Confirmed;
    AddDomainEvent(new OrderConfirmedEvent(Id, CustomerId));
}

// Handle in Application
public class SendConfirmationEmailOnOrderConfirmed
    : INotificationHandler<OrderConfirmedEvent>
{
    private readonly IEmailSender _emailSender;

    public SendConfirmationEmailOnOrderConfirmed(IEmailSender emailSender)
        => _emailSender = emailSender;

    public async Task Handle(OrderConfirmedEvent notification, CancellationToken ct)
        => await _emailSender.SendOrderConfirmationAsync(notification.OrderId, ct);
}
```

---

## What Belongs Where — Quick Reference

| Thing                                          | Layer          |
| ---------------------------------------------- | -------------- |
| Entity, value object, aggregate root           | Domain         |
| Domain exception                               | Domain         |
| Repository interface                           | Domain         |
| Application service interface (`IEmailSender`) | Application    |
| Command / query / handler                      | Application    |
| DTO / response model                           | Application    |
| FluentValidation validator for a command       | Application    |
| AutoMapper profile                             | Application    |
| MediatR pipeline behaviour                     | Application    |
| `DbContext` and EF Core configuration          | Infrastructure |
| Repository implementation                      | Infrastructure |
| External HTTP API client                       | Infrastructure |
| Email / SMS sender implementation              | Infrastructure |
| Minimal API endpoint / controller              | Presentation   |
| Middleware, filters                            | Presentation   |
| `Program.cs` — DI composition root             | Presentation   |

---

## Common Pitfalls

| Pitfall                                                                          | Severity   | Fix                                                                     |
| -------------------------------------------------------------------------------- | ---------- | ----------------------------------------------------------------------- |
| Domain entities referencing EF Core types (`[Key]`, `DbSet`)                     | Critical   | Move all EF config to `IEntityTypeConfiguration<T>` in Infrastructure   |
| Application layer referencing `DbContext` directly                               | Critical   | Inject repository interfaces defined in Domain                          |
| Business logic in controllers or endpoint handlers                               | Critical   | Move to a command handler or domain method                              |
| Domain entities exposed directly in API responses                                | Suggestion | Map to DTOs in the Application layer before returning                   |
| Repository returning `IQueryable<T>`                                             | Suggestion | Materialise in the repository; do not leak EF concerns into Application |
| Anemic domain model — entities with only public getters/setters and no behaviour | Suggestion | Move business rules into entity methods; guard state transitions        |
| Putting everything in one project for simplicity                                 | Suggestion | Separate projects enforce the dependency rule at compile time           |
| Circular dependencies between layers                                             | Critical   | Re-examine which layer owns the interface vs the implementation         |
| Skipping the Application layer and calling repositories directly from endpoints  | Suggestion | Always go through a command or query handler — keeps endpoints thin     |

---

## Review Checklist

- [ ] Domain layer has no references to EF Core, ASP.NET Core, or any infrastructure package (`critical`)
- [ ] Application layer has no direct reference to `DbContext` or any Infrastructure type (`critical`)
- [ ] Repository interfaces defined in Domain — not in Application or Infrastructure (`suggestion`)
- [ ] Entities have behaviour — not just public properties with no methods (`suggestion`)
- [ ] Domain entities not returned directly from API endpoints — mapped to DTOs first (`suggestion`)
- [ ] Business logic not in controllers or endpoint handlers (`critical`)
- [ ] Commands mutate state; queries only read — not mixed in the same handler (`suggestion`)
- [ ] Cross-cutting concerns (validation, logging, transactions) in pipeline behaviours — not duplicated in handlers (`suggestion`)
- [ ] Domain events used to decouple side effects from aggregate behaviour (`suggestion`)
- [ ] Project references enforce the dependency rule — Application does not reference Infrastructure (`critical`)
