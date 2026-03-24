# Skill: C# Documentation

<!-- Metadata -->
<!-- scope: csharp agent and all child agents -->
<!-- purpose: XML doc comment patterns, standards, and when to document -->

---

## When to Write XML Docs

**Always document:**

- All `public` and `protected` members — methods, properties, classes, interfaces, enums, structs, records
- Parameters with non-obvious constraints (format, range, allowed values)
- Return values that are not obvious from the method name
- Exceptions that callers may need to handle
- Non-obvious side effects
- Generic type parameters

**Skip documentation for:**

- `private` implementation details obvious from the code
- Simple auto-properties on internal types
- Overrides where the base or interface already documents the contract (use `/// <inheritdoc />` instead)

---

## XML Doc Reference

### Method

```csharp
/// <summary>
/// Retrieves a paginated list of orders for the specified customer.
/// </summary>
/// <remarks>
/// Orders are returned in descending creation order. Cancelled orders are excluded
/// unless <paramref name="includeCancel led"/> is set to <see langword="true"/>.
/// </remarks>
/// <param name="customerId">The unique identifier of the customer.</param>
/// <param name="page">The 1-indexed page number. Must be greater than zero.</param>
/// <param name="pageSize">The number of results per page. Must be between 1 and 100.</param>
/// <param name="includeCancelled">When <see langword="true"/>, includes cancelled orders in results.</param>
/// <param name="cancellationToken">Token to cancel the asynchronous operation.</param>
/// <returns>
/// A <see cref="PagedResult{T}"/> containing the orders for the requested page.
/// </returns>
/// <exception cref="ArgumentOutOfRangeException">
/// Thrown if <paramref name="page"/> is less than 1, or <paramref name="pageSize"/>
/// is outside the range 1–100.
/// </exception>
/// <exception cref="NotFoundException">
/// Thrown if no customer exists with <paramref name="customerId"/>.
/// </exception>
public async Task<PagedResult<Order>> GetOrdersAsync(
    Guid customerId,
    int page,
    int pageSize,
    bool includeCancelled = false,
    CancellationToken cancellationToken = default)
```

### Class

```csharp
/// <summary>
/// Manages the lifecycle of user sessions, including creation, validation, and expiry.
/// </summary>
/// <remarks>
/// Sessions are stored in a distributed cache. The default expiry is 30 minutes of
/// inactivity, configurable via <see cref="SessionOptions"/>.
/// </remarks>
public class SessionManager
```

### Interface

```csharp
/// <summary>
/// Defines the contract for sending transactional email messages.
/// </summary>
public interface IEmailSender
{
    /// <summary>
    /// Sends a transactional email to the specified recipient.
    /// </summary>
    /// <param name="to">The recipient email address.</param>
    /// <param name="subject">The email subject line. Must not be empty.</param>
    /// <param name="htmlBody">The HTML content of the email body.</param>
    /// <param name="cancellationToken">Token to cancel the operation.</param>
    /// <returns>
    /// A <see cref="SendResult"/> indicating whether the message was accepted for delivery.
    /// </returns>
    Task<SendResult> SendAsync(
        string to,
        string subject,
        string htmlBody,
        CancellationToken cancellationToken = default);
}
```

### Record / DTO

```csharp
/// <summary>
/// Represents the data required to create a new user account.
/// </summary>
/// <param name="Email">The email address. Must be a valid email format.</param>
/// <param name="DisplayName">The public display name. Must be between 2 and 50 characters.</param>
/// <param name="Role">The initial role to assign. Defaults to <see cref="UserRole.Member"/>.</param>
public record CreateUserRequest(
    string Email,
    string DisplayName,
    UserRole Role = UserRole.Member);
```

### Enum

```csharp
/// <summary>
/// Represents the possible states of an order throughout its lifecycle.
/// </summary>
public enum OrderStatus
{
    /// <summary>Order has been received but not yet confirmed.</summary>
    Pending = 0,

    /// <summary>Order has been confirmed and is being prepared.</summary>
    Confirmed = 1,

    /// <summary>Order has been dispatched to the carrier.</summary>
    Shipped = 2,

    /// <summary>Order has been delivered to the recipient.</summary>
    Delivered = 3,

    /// <summary>Order was cancelled before shipment.</summary>
    Cancelled = 4,
}
```

### Generic Types

```csharp
/// <summary>
/// Represents a paginated result set.
/// </summary>
/// <typeparam name="T">The type of items in the result set.</typeparam>
public class PagedResult<T>
{
    /// <summary>Gets the items on the current page.</summary>
    public IReadOnlyList<T> Items { get; init; } = [];

    /// <summary>Gets the total number of matching records across all pages.</summary>
    public int Total { get; init; }

    /// <summary>Gets the current page number (1-indexed).</summary>
    public int Page { get; init; }

    /// <summary>Gets the number of items per page.</summary>
    public int PageSize { get; init; }
}
```

---

## Useful Tags Reference

| Tag                    | Purpose                                                                         |
| ---------------------- | ------------------------------------------------------------------------------- |
| `<summary>`            | One-line description — always required on public members                        |
| `<remarks>`            | Extended explanation, caveats, background context                               |
| `<param>`              | Parameter description — one per parameter                                       |
| `<typeparam>`          | Generic type parameter description                                              |
| `<returns>`            | Describes the return value and its meaning                                      |
| `<exception>`          | Documents a thrown exception and the condition that triggers it                 |
| `<example>`            | Usage example — wrap code in `<code>`                                           |
| `<see cref="...">`     | Cross-reference to another type or member                                       |
| `<seealso cref="...">` | Related type or member listed separately                                        |
| `<inheritdoc />`       | Inherit documentation from base class or interface                              |
| `<value>`              | Describes what a property represents (use instead of `<summary>` on properties) |

---

## Inline Comments

Same rule as the base agent — comment on _why_, not _what_.

```csharp
// Bad
i++; // increment i

// Good
// Skip the first element — it is the column header, not a data row
i++;
```

For non-obvious algorithms, add a block comment before the method explaining the approach:

```csharp
// Uses a sliding window to track the count of unique characters in the
// current substring. The window shrinks from the left when a duplicate
// is detected, ensuring O(n) time complexity.
public int LengthOfLongestSubstring(string s) { ... }
```

---

## Review Checklist

- [ ] All `public` and `protected` members have `<summary>` tags (`suggestion`)
- [ ] `<param>` present for every parameter with a non-obvious name or constraint (`suggestion`)
- [ ] `<exception>` present for every exception a caller may need to handle (`suggestion`)
- [ ] `<inheritdoc />` used on overrides instead of duplicating base documentation (`nitpick`)
- [ ] `<summary>` text does not restate the member name in plain English (`nitpick`)
- [ ] XML doc comments are up to date — outdated docs are worse than no docs (`critical`)
- [ ] `<remarks>` used for extended context instead of cramming everything into `<summary>` (`nitpick`)
