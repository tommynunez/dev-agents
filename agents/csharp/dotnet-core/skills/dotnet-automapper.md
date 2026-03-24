# Skill: AutoMapper

<!-- Metadata -->
<!-- scope: dotnet-core agent -->
<!-- purpose: AutoMapper setup, profile configuration, mapping patterns, and when to use or avoid it -->
<!-- nuget: AutoMapper, AutoMapper.Extensions.Microsoft.DependencyInjection -->

---

## Setup

```bash
dotnet add package AutoMapper
dotnet add package AutoMapper.Extensions.Microsoft.DependencyInjection
```

```csharp
// Program.cs — scans the assembly for all Profile classes and registers them
builder.Services.AddAutoMapper(typeof(Program).Assembly);

// If profiles live in a separate assembly (e.g. Application layer)
builder.Services.AddAutoMapper(typeof(OrderProfile).Assembly);

// Multiple assemblies
builder.Services.AddAutoMapper(
    typeof(Program).Assembly,
    typeof(OrderProfile).Assembly);
```

AutoMapper is registered as a **Singleton** by default. All profiles and type maps are built once at startup.

---

## Profiles

Group related mappings in a `Profile` class. One profile per feature or domain area — not one giant profile for everything.

```csharp
public class OrderProfile : Profile
{
    public OrderProfile()
    {
        // Simple mapping — property names match, no configuration needed
        CreateMap<Order, OrderDto>();

        // Reverse map — enables mapping in both directions
        CreateMap<Order, OrderDto>().ReverseMap();

        // Explicit member mapping — source and destination names differ
        CreateMap<Order, OrderSummaryDto>()
            .ForMember(dest => dest.CustomerName,
                       opt  => opt.MapFrom(src => src.Customer.FullName))
            .ForMember(dest => dest.ItemCount,
                       opt  => opt.MapFrom(src => src.Items.Count))
            .ForMember(dest => dest.TotalAmount,
                       opt  => opt.MapFrom(src => src.Items.Sum(i => i.UnitPrice * i.Quantity)));

        // Ignore a destination property
        CreateMap<Order, OrderDto>()
            .ForMember(dest => dest.InternalNotes, opt => opt.Ignore());

        // Flatten a nested object — AutoMapper resolves dot-notation automatically
        // Order.Customer.Address.City → OrderDto.CustomerCity (no config needed)
        CreateMap<Order, OrderDto>();

        // Map from a constant value
        CreateMap<Order, OrderDto>()
            .ForMember(dest => dest.Source, opt => opt.MapFrom(_ => "web"));

        // Conditional mapping — only map if condition is true
        CreateMap<Order, OrderDto>()
            .ForMember(dest => dest.DiscountCode,
                       opt  => opt.MapFrom(src =>
                           src.HasDiscount ? src.DiscountCode : null));
    }
}
```

---

## Injecting and Using IMapper

```csharp
// Inject IMapper into services, handlers, or controllers
public class OrderService
{
    private readonly IOrderRepository _repository;
    private readonly IMapper _mapper;

    public OrderService(IOrderRepository repository, IMapper mapper)
    {
        _repository = repository;
        _mapper     = mapper;
    }

    public async Task<OrderDto> GetByIdAsync(Guid id, CancellationToken ct)
    {
        var order = await _repository.GetByIdAsync(id, ct);
        return _mapper.Map<OrderDto>(order);
    }

    public async Task<IReadOnlyList<OrderSummaryDto>> GetAllAsync(CancellationToken ct)
    {
        var orders = await _repository.GetAllAsync(ct);
        return _mapper.Map<IReadOnlyList<OrderSummaryDto>>(orders);
    }
}
```

---

## Mapping Collections

AutoMapper handles collection mapping automatically when a map exists for the element type:

```csharp
// List
var dtos = _mapper.Map<List<OrderDto>>(orders);

// IReadOnlyList
var dtos = _mapper.Map<IReadOnlyList<OrderDto>>(orders);

// Array
var dtos = _mapper.Map<OrderDto[]>(orders);
```

Do not map collections one element at a time in a loop — let AutoMapper handle it:

```csharp
// Bad
var dtos = orders.Select(o => _mapper.Map<OrderDto>(o)).ToList();

// Good
var dtos = _mapper.Map<List<OrderDto>>(orders);
```

---

## ProjectTo — Mapping at the Database Level

`ProjectTo<T>` translates the mapping into a SQL `SELECT` via EF Core, avoiding loading unnecessary columns. Use it for read queries where you only need a DTO.

```csharp
// Without ProjectTo — loads the full entity, then maps in memory
var orders = await _context.Orders.ToListAsync(ct);
var dtos   = _mapper.Map<List<OrderSummaryDto>>(orders);

// With ProjectTo — projects directly in the SQL query
var dtos = await _context.Orders
    .Where(o => o.CustomerId == customerId)
    .ProjectTo<OrderSummaryDto>(_mapper.ConfigurationProvider)
    .ToListAsync(ct);
```

`ProjectTo` cannot use custom resolvers or `AfterMap` — it must be expressible as a SQL expression. If your mapping is too complex for `ProjectTo`, fall back to mapping in memory.

---

## Custom Value Resolvers

Use a resolver when the mapping logic is too complex for a lambda:

```csharp
public class FullNameResolver : IValueResolver<User, UserDto, string>
{
    public string Resolve(User source, UserDto destination, string destMember, ResolutionContext context)
        => $"{source.FirstName} {source.LastName}".Trim();
}

// Profile
CreateMap<User, UserDto>()
    .ForMember(dest => dest.FullName, opt => opt.MapFrom<FullNameResolver>());
```

Register resolvers in DI if they have dependencies:

```csharp
// AutoMapper resolves IValueResolver instances from the DI container automatically
// when they are registered — no extra configuration needed
services.AddScoped<FullNameResolver>();
```

---

## Custom Type Converters

Use a type converter when you need to control the entire mapping between two types:

```csharp
public class MoneyConverter : ITypeConverter<decimal, MoneyDto>
{
    public MoneyDto Convert(decimal source, MoneyDto destination, ResolutionContext context)
        => new MoneyDto(source, "GBP");
}

// Profile
CreateMap<decimal, MoneyDto>().ConvertUsing<MoneyConverter>();
```

---

## AfterMap — Post-Mapping Logic

Use `AfterMap` for logic that cannot be expressed in `ForMember` but is needed after the map completes:

```csharp
CreateMap<Order, OrderDto>()
    .AfterMap((src, dest) =>
    {
        dest.IsHighValue = dest.TotalAmount > 1000m;
    });
```

Use sparingly — if `AfterMap` is complex, consider mapping manually instead.

---

## Mapping to an Existing Object

Map onto an already-constructed destination instance rather than creating a new one:

```csharp
// Useful for PATCH-style updates
var existing = await _repository.GetByIdAsync(id, ct);
_mapper.Map(updateRequest, existing);   // merges request fields onto existing entity
await _repository.SaveAsync(ct);
```

---

## Validating Configuration at Startup

AutoMapper can assert that all destination properties are mapped — catches mistakes before runtime:

```csharp
// In development or test setup
var config = new MapperConfiguration(cfg =>
    cfg.AddProfile<OrderProfile>());

config.AssertConfigurationIsValid();   // throws if any destination member is unmapped
```

With `AddAutoMapper`, this runs at startup automatically in debug mode. To enforce it in all environments:

```csharp
var mapper = app.Services.GetRequiredService<IMapper>();
mapper.ConfigurationProvider.AssertConfigurationIsValid();
```

---

## When to Use AutoMapper

AutoMapper is a good fit when:

- You have many DTOs that closely mirror your domain or entity models
- You want to keep mapping logic in one place (profiles) rather than spread across services
- You are projecting EF Core queries to DTOs with `ProjectTo`
- Mappings are mostly straightforward property-to-property

Consider **not using AutoMapper** when:

- The mapping involves significant business logic — put that logic in a factory method or domain service instead
- You only have a handful of DTOs — manual mapping with a static `From` factory method is simpler and more explicit
- The mapping is highly dynamic or conditional — it becomes harder to reason about than explicit code
- Performance is critical and allocations matter — manual mapping has zero overhead

```csharp
// Alternative to AutoMapper for simple cases — a static factory method on the DTO
public record OrderDto(Guid Id, string Reference, decimal TotalAmount)
{
    public static OrderDto From(Order order)
        => new(order.Id, order.Reference, order.Items.Sum(i => i.UnitPrice * i.Quantity));
}
```

---

## Common Pitfalls

| Pitfall                                                                   | Severity   | Fix                                                                                    |
| ------------------------------------------------------------------------- | ---------- | -------------------------------------------------------------------------------------- |
| Mapping collections in a loop with `Map<T>` per element                   | Suggestion | Pass the whole collection to `Map<List<T>>`                                            |
| Using `ProjectTo` with custom resolvers or `AfterMap`                     | Critical   | `ProjectTo` cannot execute in-memory logic — use `Map` instead                         |
| One enormous profile for all mappings in the application                  | Suggestion | Split into one profile per feature or domain area                                      |
| Missing `Ignore()` on unmapped destination properties                     | Suggestion | AutoMapper will throw at startup — explicitly ignore or map every member               |
| Injecting `IMapper` into domain entities or value objects                 | Critical   | Mapping is an application concern — keep it in services and handlers                   |
| Using `Mapper.Map` (static API) instead of injected `IMapper`             | Critical   | Static API is removed in AutoMapper 13+ and breaks testability                         |
| `ReverseMap` used where the reverse mapping needs different configuration | Suggestion | Define both directions explicitly with `ForMember` rather than relying on `ReverseMap` |
| Calling `AssertConfigurationIsValid` only in tests and not at startup     | Suggestion | Enable startup validation to catch mapping errors in all environments                  |
| Complex business logic inside a profile                                   | Suggestion | Move logic to a domain service or factory; keep profiles declarative                   |

---

## Review Checklist

- [ ] Mappings organised into focused profiles — not one global profile (`suggestion`)
- [ ] `ProjectTo` used for EF Core read queries instead of mapping in memory (`suggestion`)
- [ ] No per-element `Map` calls inside a loop on a collection (`suggestion`)
- [ ] Custom resolvers with dependencies registered in DI (`critical`)
- [ ] `AssertConfigurationIsValid` enabled at startup or in the test suite (`suggestion`)
- [ ] No business logic inside profiles — only structural mapping (`suggestion`)
- [ ] Static `Mapper.Map` API not used — `IMapper` injected via constructor (`critical`)
- [ ] `ReverseMap` not used where the reverse direction needs custom configuration (`suggestion`)
- [ ] `ProjectTo` not used with custom resolvers or `AfterMap` (`critical`)
