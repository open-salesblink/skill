# Done-For-You (DFY) — Domains & Mailboxes

Use these endpoints to search domains and view existing Done-For-You orders.

> **Important**: Placing new DFY orders, adding mailboxes to an existing order and canceling a mailbox must be done through the SalesBlink web UI. The API supports searching domains and listing orders. The order, add-mailbox and cancel endpoints only return a magic login link to the right page.

## Endpoints

| Endpoint                                    | Method | Scope | Description                                        |
| ------------------------------------------- | ------ | ----- | -------------------------------------------------- |
| `/domains/search`                           | GET    | `domains.read` | Search `.com` domains for DFY purchase     |
| `/dfy/orders`                               | GET    | `dfy.read` | List all DFY orders                            |
| `/dfy/order-link`                           | GET    | `login_link` | Get a magic login link to place a DFY order |
| `/dfy/orders/:orderId/mailbox-link`         | GET    | `login_link` | Get a magic login link to add mailboxes to an order |
| `/dfy/orders/:orderId/mailboxes/:mailboxId/cancel-link` | GET | `login_link` | Get a magic login link to cancel a mailbox (billing management) |

## Warmup on New DFY Mailboxes

A new DFY mailbox starts with warmup off. SalesBlink turns warmup on by itself 48 hours after the mailbox first connects. Sending `warmup_enabled: true` before then starts warmup now and cancels the automatic start; leaving warmup off does not cancel it. Expired or cancelled DFY mailboxes are never started.

## Placing Orders and Adding Mailboxes

`GET /dfy/order-link` and `GET /dfy/orders/:orderId/mailbox-link` return magic login links to the relevant page in the SalesBlink web UI. Each link works once and expires after 5 minutes.

**GET** `/dfy/order-link` response:

```json
{
  "success": true,
  "message": "Please place Done-For-You orders through the SalesBlink web UI.",
  "data": {
    "login_link": "https://run.salesblink.io/magic?code=sc_...&redirect=%2Foutreach%2Femail-senders%3Faddsenders%3Dtrue",
    "destination": "/outreach/email-senders?addsenders=true",
    "purpose": "place_dfy_order"
  }
}
```

The `destination` still uses the old `/outreach/email-senders` path. It redirects to the Mailboxes page (`/outreach/mailboxes`), and `addsenders=true` opens the add-mailbox wizard.

**GET** `/dfy/orders/:orderId/mailbox-link` response. The route does not check `:orderId`.

```json
{
  "success": true,
  "message": "Please manage mailbox subscriptions through the SalesBlink web UI.",
  "data": {
    "login_link": "https://run.salesblink.io/magic?code=sc_...&redirect=%2Faccount%2Fbilling%3Ftab%3Dsubscriptions",
    "destination": "/account/billing?tab=subscriptions",
    "purpose": "manage_subscriptions"
  }
}
```

## Search Domains

**GET** `/domains/search`

Headers:
- `Authorization`: `SALESBLINK_API_KEY`

Query params:
- `keyword` (required): domain name to search (e.g. `mybrand` or `mybrand.com`). Only `.com` domains are supported. A keyword without a dot gets `.com` added.

Returns up to 10 `.com` results with pricing and workspace availability. Each result has a `status` of `available` or `unavailable`. Banned and premium domains are left out. `price` falls back to `15` when the provider sends none.

Errors: `400` with `keyword is required`, or `400` with `Only .com domains are supported` when the keyword ends in another TLD.

Response:
```json
{
  "success": true,
  "message": "Domain search completed successfully",
  "data": [
    {
      "domain": "mybrand.com",
      "price": 15.00,
      "status": "available",
      "google_workspace_available": true,
      "ms365_workspace_available": true
    }
  ]
}
```

## List DFY Orders

**GET** `/dfy/orders`

Headers:

- `Authorization`: `SALESBLINK_API_KEY`

Returns every DFY order in the workspace, newest first. There is no pagination.

Response:

```json
{
  "success": true,
  "message": "DFY orders retrieved successfully",
  "data": [
    {
      "id": "6740f0c2a1b2c3d4e5f60718",
      "type": "google",
      "status": "paid",
      "payment_status": true,
      "amount": 23.00,
      "currency": "usd",
      "date_created": "2026-11-20T09:00:00.000Z",
      "last_updated": "2026-11-20T09:10:00.000Z",
      "fullfillment_status": false,
      "mailboxCountPerDomain": 2,
      "redirectionUrl": "https://mybrand.com",
      "masterInboxEmail": "hello@mybrand.com",
      "mailbox_subscription_expired": false,
      "domains": [
        {
          "domain": "mybrand.com",
          "domain_purchase_status": true,
          "dns_status": true,
          "redirect_status": true,
          "status": "active",
          "domain_id": "...",
          "isConnect": false,
          "mailboxes": [
            {
              "username": "sam",
              "firstName": "Sam",
              "lastName": "Lee",
              "mailbox_id": "...",
              "isAdmin": true,
              "status": "active"
            }
          ]
        }
      ],
      "nameservers": null
    }
  ]
}
```

- `id` is the `:orderId` for the other endpoints, and `mailbox_id` is the `:mailboxId`.
- `type` is `google`, `outlook` or `azure`. `status` is `pending`, `paid`, `completed` or `failed`.
- `payment_status` and `fullfillment_status` (spelled this way) are booleans.
- A domain `status` is `queued`, `pending_ns`, `active` or `failed`. `isConnect` is `true` for a domain you already own. Each domain also has `workspace_availability`, as the provider reported it.
- A mailbox `status` is `pending` until the mailbox is `active`. It can also hold a status copied from the provider.
- `nameservers` is always `null` in this list. The nameservers of a connected domain are shown only when the order is placed in the dashboard.

## Get Mailbox Cancel Link

**GET** `/dfy/orders/:orderId/mailboxes/:mailboxId/cancel-link`

Headers:

- `Authorization`: `SALESBLINK_API_KEY`

Returns a billing management login link because subscription changes must be managed from the web UI. The route first checks that the order is yours and the mailbox is still active.

Errors:

| Status | Message |
|--------|---------|
| 404 | `Order not found` |
| 400 | `This order does not support mailbox modifications.` |
| 404 | `Mailbox not found or already cancelled` |

An `orderId` that is not a valid order `id` returns `500`.

Response:

```json
{
  "success": true,
  "message": "Please manage your mailbox subscription from the billing page.",
  "data": {
    "login_link": "https://run.salesblink.io/magic?code=sc_...&redirect=%2Faccount%2Fbilling%3Ftab%3Dsubscriptions",
    "destination": "/account/billing?tab=subscriptions",
    "purpose": "manage_subscriptions"
  }
}
```

To place a new DFY order, open the SalesBlink app, go to Mailboxes (`/outreach/mailboxes`), choose Add mailbox, then Buy mailboxes (done for you). To add mailboxes to an order or cancel one, use the Subscriptions section of Billing (`/account/billing?tab=subscriptions`).
