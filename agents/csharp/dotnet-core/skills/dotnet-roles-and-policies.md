# Skill: .NET Core Roles and Policies

<!-- Metadata -->
<!-- scope: dotnet-core agent -->
<!-- purpose: Authentication, role-based and policy-based authorisation patterns in ASP.NET Core -->

---

## Overview

ASP.NET Core has two authorisation models that are often used together:

- **Role-based authorisation** — checks whether the authenticated user belongs to a named role (`Admin`, `Manager`, etc.)
- **Policy-based authorisation** — evaluates one or more requirements against the user's claims, roles, or any custom logic

Prefer policies over direct role checks in application code. Policies give you a named, testable unit of authorisation logic that is defined once and applied everywhere.

---

## Setup

```csharp
// Program.cs
builder.Services.AddAuthentication(JwtBearerDefaults.AuthenticationScheme)
    .AddJwtBearer(options =>
    {
        options.Authority = builder.Configuration["Auth:Authority"];
        options.Audience  = builder.Configuration["Auth:Audience"];
    });

builder.Services.AddAuthorization(options =>
{
    // Role-based policy
    options.AddPolicy("AdminOnly", policy =>
        policy.RequireRole("Admin"));

    // Multi-role policy — user must have at least one of these roles
    options.AddPolicy("CanManageOrders", policy =>
        policy.RequireRole("Admin", "OrderManager"));

    // Claim-based policy
    options.AddPolicy("VerifiedUser", policy =>
        policy.RequireClaim("email_verified", "true"));

    // Combined — role AND claim
    options.AddPolicy("SeniorAdmin", policy =>
    {
        policy.RequireRole("Admin");
        policy.RequireClaim("seniority", "senior");
    });

    // Custom requirement (see Custom Requirements section)
    options.AddPolicy("MinimumAge", policy =>
        policy.Requirements.Add(new MinimumAgeRequirement(18)));
});

// Register custom requirement handlers
builder.Services.AddScoped<IAuthorizationHandler, MinimumAgeHandler>();

app.UseAuthentication();
app.UseAuthorization();
```

---

## Applying Authorisation

### Minimal API

```csharp
// Require auth on all endpoints in a group
var api = app.MapGroup("/api/v1").RequireAuthorization();

// Require a named policy
api.MapDelete("/orders/{id:guid}", DeleteOrder)
   .RequireAuthorization("AdminOnly");

// Require a specific role inline
api.MapPost("/reports", GenerateReport)
   .RequireAuthorization(policy => policy.RequireRole("Admin", "Analyst"));

// Allow anonymous within an authenticated group
api.MapGet("/health", () => "OK").AllowAnonymous();
```

### Controller-based

```csharp
// Entire controller requires authentication
[Authorize]
public class OrdersController : ControllerBase { }

// Named policy on a controller
[Authorize(Policy = "CanManageOrders")]
public class OrdersController : ControllerBase { }

// Named policy on a single action
[Authorize(Policy = "AdminOnly")]
[HttpDelete("{id:guid}")]
public async Task<IActionResult> Delete(Guid id) { }

// Role directly on action
[Authorize(Roles = "Admin,OrderManager")]
[HttpPost]
public async Task<IActionResult> Create(CreateOrderRequest request) { }

// Override controller-level auth on a specific action
[AllowAnonymous]
[HttpGet("public-summary")]
public IActionResult PublicSummary() { }
```

---

## Custom Requirements

Use custom requirements when the authorisation logic cannot be expressed with roles or claims alone.

### Requirement

```csharp
// The requirement — holds the data needed to evaluate
public class MinimumAgeRequirement : IAuthorizationRequirement
{
    public int MinimumAge { get; }
    public MinimumAgeRequirement(int minimumAge) => MinimumAge = minimumAge;
}
```

### Handler

```csharp
// The handler — evaluates the requirement against the user
public class MinimumAgeHandler : AuthorizationHandler<MinimumAgeRequirement>
{
    protected override Task HandleRequirementAsync(
        AuthorizationHandlerContext context,
        MinimumAgeRequirement requirement)
    {
        var dateOfBirthClaim = context.User.FindFirst(c => c.Type == ClaimTypes.DateOfBirth);

        if (dateOfBirthClaim is null)
            return Task.CompletedTask;  // do not call Succeed — requirement not met

        if (!DateOnly.TryParse(dateOfBirthClaim.Value, out var dateOfBirth))
            return Task.CompletedTask;

        var age = DateOnly.FromDateTime(DateTime.Today).Year - dateOfBirth.Year;
        if (dateOfBirth > DateOnly.FromDateTime(DateTime.Today).AddYears(-age))
            age--;

        if (age >= requirement.MinimumAge)
            context.Succeed(requirement);

        return Task.CompletedTask;
    }
}
```

### Resource-Based Handler

Use when authorisation depends on the resource being accessed (e.g. the owner of a document):

```csharp
public class DocumentOwnerRequirement : IAuthorizationRequirement { }

public class DocumentOwnerHandler
    : AuthorizationHandler<DocumentOwnerRequirement, Document>
{
    protected override Task HandleRequirementAsync(
        AuthorizationHandlerContext context,
        DocumentOwnerRequirement requirement,
        Document resource)
    {
        var userId = context.User.FindFirstValue(ClaimTypes.NameIdentifier);

        if (resource.OwnerId.ToString() == userId)
            context.Succeed(requirement);

        return Task.CompletedTask;
    }
}

// Registration
builder.Services.AddScoped<IAuthorizationHandler, DocumentOwnerHandler>();
builder.Services.AddAuthorization(options =>
{
    options.AddPolicy("DocumentOwner", policy =>
        policy.Requirements.Add(new DocumentOwnerRequirement()));
});
```

### Invoking Resource-Based Authorisation

```csharp
static async Task<Results<Ok<DocumentDto>, ForbidHttpResult, NotFound>> GetDocument(
    Guid id,
    IDocumentService documentService,
    IAuthorizationService authorizationService,
    ClaimsPrincipal user,
    CancellationToken ct)
{
    var document = await documentService.GetByIdAsync(id, ct);
    if (document is null) return TypedResults.NotFound();

    var result = await authorizationService.AuthorizeAsync(user, document, "DocumentOwner");
    if (!result.Succeeded) return TypedResults.Forbid();

    return TypedResults.Ok(DocumentDto.From(document));
}
```

---

## Accessing the Current User

```csharp
// In a Minimal API handler — inject ClaimsPrincipal directly
static IResult GetProfile(ClaimsPrincipal user)
{
    var userId   = user.FindFirstValue(ClaimTypes.NameIdentifier);
    var email    = user.FindFirstValue(ClaimTypes.Email);
    var roles    = user.FindAll(ClaimTypes.Role).Select(c => c.Value);
    var isAdmin  = user.IsInRole("Admin");

    return TypedResults.Ok(new { userId, email, roles, isAdmin });
}

// In a service — inject IHttpContextAccessor (register as singleton)
public class CurrentUserService
{
    private readonly IHttpContextAccessor _httpContextAccessor;

    public CurrentUserService(IHttpContextAccessor httpContextAccessor)
        => _httpContextAccessor = httpContextAccessor;

    public Guid GetUserId()
    {
        var value = _httpContextAccessor.HttpContext?
            .User.FindFirstValue(ClaimTypes.NameIdentifier);

        return Guid.TryParse(value, out var id)
            ? id
            : throw new UnauthorizedAccessException("No authenticated user in context.");
    }
}

// Registration
builder.Services.AddHttpContextAccessor();
builder.Services.AddScoped<ICurrentUserService, CurrentUserService>();
```

---

## Roles vs Policies — When to Use Each

| Scenario                                        | Use                                       |
| ----------------------------------------------- | ----------------------------------------- |
| Simple "must be an Admin" check                 | Role (`RequireRole`)                      |
| Multiple roles with OR logic                    | Role (`RequireRole("Admin", "Manager")`)  |
| Claim-based check (e.g. `email_verified`)       | Policy with `RequireClaim`                |
| Business logic (e.g. user owns the resource)    | Custom requirement + handler              |
| Combined role + claim check                     | Policy combining both                     |
| Fine-grained permissions (e.g. `orders:delete`) | Policy with claim check or custom handler |
| Reused across many endpoints                    | Named policy defined at startup           |

---

## Common Pitfalls

| Pitfall                                                                           | Severity   | Fix                                                                                    |
| --------------------------------------------------------------------------------- | ---------- | -------------------------------------------------------------------------------------- |
| Hard-coding role strings in multiple places                                       | Suggestion | Define role names as constants in a static class                                       |
| Using `[Authorize(Roles = "...")]` everywhere instead of named policies           | Suggestion | Define policies at startup; apply by name                                              |
| Calling `context.Fail()` in a handler when requirement is not met                 | Suggestion | Only call `Succeed` or do nothing — `Fail` prevents other handlers from succeeding     |
| Missing `app.UseAuthentication()` before `app.UseAuthorization()`                 | Critical   | Middleware order is mandatory                                                          |
| Injecting `IHttpContextAccessor` into a Singleton with a Scoped `ClaimsPrincipal` | Critical   | Inject `IHttpContextAccessor` as Singleton and access `.HttpContext` at call time      |
| Not registering custom `IAuthorizationHandler` in DI                              | Critical   | Register all handlers with `AddScoped<IAuthorizationHandler, YourHandler>()`           |
| Forgetting `RequireAuthorization()` on a route group                              | Critical   | Apply at the group level in `Program.cs` as a default; use `AllowAnonymous` to opt out |

---

## Constants Pattern for Role Names

```csharp
// Avoid magic strings scattered across the codebase
public static class Roles
{
    public const string Admin        = "Admin";
    public const string OrderManager = "OrderManager";
    public const string Analyst      = "Analyst";
    public const string Member       = "Member";
}

public static class Policies
{
    public const string AdminOnly       = "AdminOnly";
    public const string CanManageOrders = "CanManageOrders";
    public const string DocumentOwner   = "DocumentOwner";
    public const string VerifiedUser    = "VerifiedUser";
}

// Usage
options.AddPolicy(Policies.AdminOnly, policy => policy.RequireRole(Roles.Admin));

api.MapDelete("/orders/{id:guid}", DeleteOrder)
   .RequireAuthorization(Policies.AdminOnly);
```
