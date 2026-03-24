# Skill: .NET Core Minimal API

<!-- Metadata -->
<!-- scope: dotnet-core agent -->
<!-- purpose: Minimal API design, validation, error handling, and OpenAPI -->

---

## Project Structure

Organise endpoints by feature rather than by HTTP verb:

```
src/Api/
├── Program.cs
├── Endpoints/
│   ├── Users/
│   │   ├── UserEndpoints.cs       # MapGroup extension method
│   │   ├── CreateUserRequest.cs
│   │   ├── UpdateUserRequest.cs
│   │   └── UserResponse.cs
│   ├── Orders/
│   │   ├── OrderEndpoints.cs
│   │   └── ...
└── Common/
    ├── Filters/
    │   └── ValidationFilter.cs
    └── Extensions/
        └── ResultExtensions.cs
```

---

## Endpoint Registration

Use extension methods on `RouteGroupBuilder` to keep `Program.cs` clean:

```csharp
// Program.cs
var api = app.MapGroup("/api/v1").RequireAuthorization();
api.MapUserEndpoints();
api.MapOrderEndpoints();

// Endpoints/Users/UserEndpoints.cs
public static class UserEndpoints
{
    public static RouteGroupBuilder MapUserEndpoints(this RouteGroupBuilder group)
    {
        var users = group.MapGroup("/users").WithTags("Users");

        users.MapGet("/",       GetAllUsers)  .WithName("GetUsers");
        users.MapGet("/{id:guid}", GetUserById).WithName("GetUser");
        users.MapPost("/",      CreateUser)   .WithName("CreateUser");
        users.MapPut("/{id:guid}",  UpdateUser)   .WithName("UpdateUser");
        users.MapDelete("/{id:guid}", DeleteUser).WithName("DeleteUser");

        return users;
    }
}
```

---

## Handler Methods

Use `TypedResults` (not `Results`) for accurate OpenAPI schema generation:

```csharp
static async Task<Results<Ok<UserResponse>, NotFound>> GetUserById(
    Guid id,
    IUserService userService,
    CancellationToken ct)
{
    var user = await userService.GetByIdAsync(id, ct);
    return user is null
        ? TypedResults.NotFound()
        : TypedResults.Ok(UserResponse.From(user));
}

static async Task<Results<Created<UserResponse>, ValidationProblem>> CreateUser(
    CreateUserRequest request,
    IUserService userService,
    CancellationToken ct)
{
    var result = await userService.CreateAsync(request, ct);

    return result.IsFailure
        ? TypedResults.ValidationProblem(result.Errors)
        : TypedResults.Created($"/api/v1/users/{result.Value.Id}", UserResponse.From(result.Value));
}
```

---

## Request Validation

Use an endpoint filter with FluentValidation or DataAnnotations:

```csharp
// Generic validation filter using FluentValidation
public class ValidationFilter<T> : IEndpointFilter
{
    private readonly IValidator<T> _validator;
    public ValidationFilter(IValidator<T> validator) => _validator = validator;

    public async ValueTask<object?> InvokeAsync(EndpointFilterInvocationContext ctx, EndpointFilterDelegate next)
    {
        var argument = ctx.Arguments.OfType<T>().FirstOrDefault();
        if (argument is null) return await next(ctx);

        var result = await _validator.ValidateAsync(argument);
        if (!result.IsValid)
        {
            var errors = result.Errors
                .GroupBy(e => e.PropertyName)
                .ToDictionary(
                    g => g.Key,
                    g => g.Select(e => e.ErrorMessage).ToArray());

            return TypedResults.ValidationProblem(errors);
        }

        return await next(ctx);
    }
}

// Registration helper
public static RouteHandlerBuilder WithValidation<T>(this RouteHandlerBuilder builder)
    => builder.AddEndpointFilter<ValidationFilter<T>>();

// Usage on endpoint
users.MapPost("/", CreateUser)
     .WithValidation<CreateUserRequest>();
```

---

## Error Handling

Use a global exception handler middleware and RFC 7807 Problem Details:

```csharp
// Program.cs
app.UseExceptionHandler();
app.UseStatusCodePages();

builder.Services.AddProblemDetails(options =>
{
    options.CustomizeProblemDetails = ctx =>
    {
        ctx.ProblemDetails.Extensions["traceId"] =
            Activity.Current?.Id ?? ctx.HttpContext.TraceIdentifier;
    };
});

// For domain exceptions, map to Problem Details via IExceptionHandler
public class DomainExceptionHandler : IExceptionHandler
{
    public async ValueTask<bool> TryHandleAsync(
        HttpContext ctx, Exception ex, CancellationToken ct)
    {
        if (ex is NotFoundException notFound)
        {
            ctx.Response.StatusCode = StatusCodes.Status404NotFound;
            await ctx.Response.WriteAsJsonAsync(new ProblemDetails
            {
                Status = 404,
                Title = "Not Found",
                Detail = notFound.Message,
            }, ct);
            return true;
        }
        return false;
    }
}

services.AddExceptionHandler<DomainExceptionHandler>();
```

---

## OpenAPI / Swagger

```csharp
// Program.cs
builder.Services.AddEndpointsApiExplorer();
builder.Services.AddSwaggerGen(options =>
{
    options.SwaggerDoc("v1", new OpenApiInfo { Title = "My API", Version = "v1" });

    // JWT auth in Swagger UI
    options.AddSecurityDefinition("Bearer", new OpenApiSecurityScheme
    {
        Type = SecuritySchemeType.Http,
        Scheme = "bearer",
        BearerFormat = "JWT",
    });
});

if (app.Environment.IsDevelopment())
{
    app.UseSwagger();
    app.UseSwaggerUI();
}

// On endpoints — add descriptions and response type metadata
users.MapGet("/{id:guid}", GetUserById)
    .WithName("GetUser")
    .WithSummary("Get a user by ID")
    .WithDescription("Returns the user with the specified ID, or 404 if not found.")
    .Produces<UserResponse>()
    .ProducesProblem(StatusCodes.Status404NotFound);
```

---

## Authentication and Authorisation

```csharp
// Require auth on a group
var protected = app.MapGroup("/api/v1").RequireAuthorization();

// Allow anonymous on a specific endpoint within a protected group
protected.MapGet("/health", () => "OK").AllowAnonymous();

// Require a specific policy
protected.MapDelete("/{id:guid}", DeleteUser)
    .RequireAuthorization("AdminOnly");

// Role-based
protected.MapPost("/", CreateUser)
    .RequireAuthorization(policy => policy.RequireRole("Admin", "Manager"));
```

---

## Route Constraints

```csharp
// Type constraints
app.MapGet("/users/{id:guid}", ...);
app.MapGet("/orders/{page:int:min(1)}", ...);
app.MapGet("/reports/{year:int:range(2000,2100)}", ...);
app.MapGet("/files/{filename:regex(^[\\w\\-]+\\.pdf$)}", ...);
```

---

## Common Pitfalls

| Pitfall                                                    | Severity   | Fix                                                               |
| ---------------------------------------------------------- | ---------- | ----------------------------------------------------------------- |
| Using `Results` instead of `TypedResults`                  | Suggestion | Use `TypedResults` for accurate OpenAPI inference                 |
| No validation on request bodies                            | Suggestion | Add validation filter or validate explicitly                      |
| Returning raw exceptions as responses                      | Critical   | Use global exception handler + ProblemDetails                     |
| All endpoints defined inline in `Program.cs`               | Suggestion | Group in extension methods by feature                             |
| Missing `WithName` on endpoints used with `CreatedAtRoute` | Suggestion | Always name endpoints you link to                                 |
| `CancellationToken` not declared in handler                | Suggestion | Declare as last parameter — ASP.NET Core injects it automatically |
| No `.WithTags()` on endpoint groups                        | Nitpick    | Add tags for organised OpenAPI docs                               |
