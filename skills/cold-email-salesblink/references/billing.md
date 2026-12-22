# Billing & Payment Methods

## Endpoints

| Endpoint | Method | Scope | Description |
|----------|--------|-------|-------------|
| `/billing/add-card-link` | GET | `login_link` | Get a magic login link to add a payment card |
| `/billing/remove-card-link` | GET | `login_link` | Get a magic login link to remove the saved payment card |

Cards are managed in the SalesBlink web UI only. Both endpoints return a link that signs the key's user in and opens the billing page (`/account/billing?tab=card`). The link works once and expires after 5 minutes. On a free or expired plan the routes return `403` with `Your plan has expired. Please upgrade to continue.` In that case send the person to `https://run.salesblink.io/account/billing`.

## Add Card Login Link

**GET** `/billing/add-card-link`

Headers:
- `Authorization`: `SALESBLINK_API_KEY`

Generates a time-limited magic login link that redirects the user to the billing page where they can add a payment card.

Response:
```json
{
  "success": true,
  "message": "Add card login link generated successfully",
  "data": {
    "login_link": "https://run.salesblink.io/magic?code=sc_...&redirect=%2Faccount%2Fbilling%3Ftab%3Dcard",
    "destination": "/account/billing?tab=card",
    "purpose": "add_card"
  }
}
```

## Remove Card Login Link

**GET** `/billing/remove-card-link`

Headers:
- `Authorization`: `SALESBLINK_API_KEY`

Generates a time-limited magic login link that redirects the user to the billing page where they can remove their saved payment card.

Response:
```json
{
  "success": true,
  "message": "Remove card login link generated successfully",
  "data": {
    "login_link": "https://run.salesblink.io/magic?code=sc_...&redirect=%2Faccount%2Fbilling%3Ftab%3Dcard",
    "destination": "/account/billing?tab=card",
    "purpose": "remove_card"
  }
}
```
