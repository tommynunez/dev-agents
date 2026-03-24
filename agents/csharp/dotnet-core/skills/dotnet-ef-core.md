# Skill: Entity Framework Core

<!-- Metadata -->
<!-- scope: dotnet-core agent -->
<!-- purpose: EF Core patterns, configuration, migrations, and query optimisation -->

---

## DbContext Setup

```csharp
// Register with Scoped lifetime (default — do not change)
services.AddDbContext<AppDbContext>(options =>
    options.UseSqlServer(
        configuration.GetConnectionString("Default"),
        sql => sql.EnableRetryOnFailure(maxRetryCount: 3)));

// DbContext class
public class AppDbContext : DbContext
{
    public AppDbContext(DbContextOptions<AppDbContext> options) : base(options) { }

    public DbSet<Order> Orders => Set<Order>();
    public DbSet<User> Users => Set<User>();

    protected override void OnModelCreating(ModelBuilder modelBuilder)
    {
        // Apply all IEntityTypeConfiguration<T> classes in this assembly
        modelBuilder.ApplyConfigurationsFromAssembly(typeof(AppDbContext).Assembly);
    }
}
```

---

## Entity Configuration

Define configuration in dedicated classes — not in `OnModelCreating` directly.

```csharp
public class OrderConfiguration : IEntityTypeConfiguration<Order>
{
    public void Configure(EntityTypeBuilder<Order> builder)
    {
        builder.ToTable("Orders");
        builder.HasKey(o => o.Id);

        builder.Property(o => o.Id)
            .ValueGeneratedNever();   // if using application-generated GUIDs

        builder.Property(o => o.Reference)
            .IsRequired()
            .HasMaxLength(50);

        builder.Property(o => o.TotalAmount)
            .HasPrecision(18, 2);

        builder.HasOne(o => o.Customer)
            .WithMany(c => c.Orders)
            .HasForeignKey(o => o.CustomerId)
            .OnDelete(DeleteBehavior.Restrict);

        // Owned entity (value object)
        builder.OwnsOne(o => o.ShippingAddress, address =>
        {
            address.Property(a => a.Line1).HasMaxLength(200).IsRequired();
            address.Property(a => a.City).HasMaxLength(100).IsRequired();
            address.Property(a => a.PostCode).HasMaxLength(20).IsRequired();
        });
    }
}
```

---

## Query Patterns

### Always use async methods

```csharp
// Bad
var orders = _context.Orders.ToList();

// Good
var orders = await _context.Orders.ToListAsync(cancellationToken);
```

### Use AsNoTracking for read-only queries

```csharp
// Reduces memory overhead — no change tracking for entities you won't update
var orders = await _context.Orders
    .AsNoTracking()
    .Where(o => o.CustomerId == customerId)
    .OrderByDescending(o => o.CreatedAt)
    .ToListAsync(cancellationToken);
```

### Do not expose IQueryable outside the data layer

```csharp
// Bad — caller can add arbitrary filters, change tracking is unclear
public IQueryable<Order> GetOrders() => _context.Orders;

// Good — materialise before returning
public async Task<IReadOnlyList<Order>> GetOrdersByCustomerAsync(
    Guid customerId, CancellationToken ct)
    => await _context.Orders
        .AsNoTracking()
        .Where(o => o.CustomerId == customerId)
        .ToListAsync(ct);
```

### Projection — select only what you need

```csharp
// Bad — loads entire entity when only a summary is needed
var orders = await _context.Orders.ToListAsync(ct);
var summaries = orders.Select(o => new OrderSummary(o.Id, o.Reference, o.TotalAmount));

// Good — project in the query
var summaries = await _context.Orders
    .AsNoTracking()
    .Select(o => new OrderSummary(o.Id, o.Reference, o.TotalAmount))
    .ToListAsync(ct);
```

### Pagination

```csharp
public async Task<PagedResult<OrderSummary>> GetOrdersPageAsync(
    int page, int pageSize, CancellationToken ct)
{
    var query = _context.Orders.AsNoTracking().OrderByDescending(o => o.CreatedAt);

    var total = await query.CountAsync(ct);
    var items = await query
        .Skip((page - 1) * pageSize)
        .Take(pageSize)
        .Select(o => new OrderSummary(o.Id, o.Reference, o.TotalAmount))
        .ToListAsync(ct);

    return new PagedResult<OrderSummary>(items, total, page, pageSize);
}
```

### Avoid N+1 Queries — use Include or Split Queries

```csharp
// Bad — N+1: one query per order to load items
var orders = await _context.Orders.ToListAsync(ct);
foreach (var order in orders)
{
    var items = await _context.OrderItems.Where(i => i.OrderId == order.Id).ToListAsync(ct);
}

// Good — eager load with Include
var orders = await _context.Orders
    .Include(o => o.Items)
    .AsNoTracking()
    .ToListAsync(ct);

// For large collections, use AsSplitQuery to avoid cartesian explosion
var orders = await _context.Orders
    .Include(o => o.Items)
    .Include(o => o.Notes)
    .AsSplitQuery()
    .AsNoTracking()
    .ToListAsync(ct);
```

---

## Saving Changes

```csharp
// Add new entity
_context.Orders.Add(order);
await _context.SaveChangesAsync(cancellationToken);

// Update tracked entity — just modify and save
var order = await _context.Orders.FindAsync(new object[] { id }, cancellationToken);
order.MarkShipped(trackingNumber);
await _context.SaveChangesAsync(cancellationToken);

// Update untracked entity — attach and mark modified
_context.Orders.Update(order);   // marks all properties as modified
await _context.SaveChangesAsync(cancellationToken);

// Soft delete pattern
order.Delete();   // sets IsDeleted = true, DeletedAt = now
await _context.SaveChangesAsync(cancellationToken);
```

---

## Migrations

```bash
# Add a migration
dotnet ef migrations add AddOrderStatusIndex --project src/Infrastructure --startup-project src/Api

# Apply migrations (development)
dotnet ef database update --project src/Infrastructure --startup-project src/Api

# Generate SQL script for production deployment
dotnet ef migrations script --idempotent --output migrations.sql
```

**Apply migrations in production via SQL script, not `Database.MigrateAsync()`** — running `MigrateAsync()` in production startup can cause issues with multiple instances starting simultaneously. Generate an idempotent SQL script and run it as part of your deployment pipeline.

---

## Common Pitfalls

| Pitfall                                                                 | Severity   | Fix                                                          |
| ----------------------------------------------------------------------- | ---------- | ------------------------------------------------------------ |
| Synchronous EF methods in async code                                    | Critical   | Use `ToListAsync`, `FirstOrDefaultAsync`, etc.               |
| Not passing `CancellationToken` to async EF methods                     | Suggestion | Add `ct` parameter and pass through                          |
| Missing `AsNoTracking` on read-only queries                             | Suggestion | Add `AsNoTracking()` to all read-only queries                |
| Returning `IQueryable<T>` from repositories                             | Suggestion | Materialise with `ToListAsync` before returning              |
| N+1 query patterns                                                      | Suggestion | Use `Include` or restructure to batch queries                |
| Using `Update()` on partially modified entities (marks all props dirty) | Suggestion | Use tracked entities; only modify what changed               |
| `SaveChangesAsync` called in a loop per entity                          | Suggestion | Batch changes and call once outside the loop                 |
| Running `MigrateAsync()` in production startup                          | Suggestion | Use idempotent SQL scripts in deployment pipeline            |
| Storing `DbContext` in a field on a Singleton                           | Critical   | Register as Scoped; use `IServiceScopeFactory` in Singletons |
