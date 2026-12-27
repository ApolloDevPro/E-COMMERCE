# ShopKart API Reference (Release 1 Additions)

Base URL: `http://localhost:4000`

All JSON responses use `{ "data": ... }` on success and `{ "error": { "message", "code", "details"? } }` on failure. Authentication uses the HTTP-only session cookie. Guest order access uses the signed `token` returned at checkout, either as `?token=...` or in the request body as `guestToken`/`token` depending on the endpoint.

## Storefront & Content
| Method | Path | Description |
| --- | --- | --- |
| GET | `/api/home` | Homepage shelves: featured, discounted, best sellers, new arrivals, popular, recommended, flashSale, testimonials, faqs, categories, brands |
| GET | `/api/settings/public` | Public store settings including `newsletterEnabled`, `availableDistricts`, `supportedLanguages`, `timezone`, socials |
| POST | `/api/newsletter` | Subscribe an email (`{ email, fullName? }`) |
| GET | `/api/products` | Catalog search with typo tolerance and related suggestions |
| GET | `/api/search/suggest?q=` | Search suggestions |
| GET | `/api/products/[slug]/reviews` | Approved reviews for a product |
| GET | `/api/products/[slug]/review-eligibility` | Signed-in: `{ eligible, purchased, alreadyReviewed }` |
| POST | `/api/products/[slug]/reviews` | Signed-in review submission (`{ rating, title?, body, images?, videos? }`) |
| GET | `/api/me/reviews` | Signed-in user's reviews |
| PATCH | `/api/reviews/[id]` | Edit own review (re-enters moderation) |
| POST | `/api/reviews/[id]/helpful` | Toggle helpful vote for a review |
| POST | `/api/reviews/[id]/report` | Report an abuse (`{ reason, details? }`) |
| POST | `/api/reviews/upload` | Signed-in multipart upload for review/return/rider evidence (`image/*` up to 5 MB or `video/mp4|webm` up to 20 MB) |
| GET | `/api/admin/review-reports?status=` | List review abuse reports |

## Orders, Receipts & Cancellation
| Method | Path | Description |
| --- | --- | --- |
| POST | `/api/orders` | Checkout (existing) |
| GET | `/api/orders/[idOrNumber]` | Order detail; now includes `canRequestCancellation`, `cancellation`, `taxInvoiceNumber`, enriched returns/refunds |
| GET | `/api/orders/[idOrNumber]/receipt` | Printable HTML receipt; session or `?token=`; assigns EFRIS-style `taxInvoiceNumber` when enabled |
| POST | `/api/orders/[idOrNumber]/reorder` | Adds available items from the order back to the cart; session or `?token=` |
| POST | `/api/orders/[idOrNumber]/cancel-request` | Request cancellation after confirmation (`{ reason, token? }`); allowed for `CONFIRMED`, `PROCESSING`, `PACKED` |
| PATCH | `/api/admin/orders/[idOrNumber]/cancel-request` | Approve/reject cancellation request (`{ action: "APPROVE" | "REJECT", note? }`), permission `orders:manage` |
| POST | `/api/orders/[id]/cancel` | Direct cancellation for cancellable early statuses (existing) |

Awaiting-payment orders older than `paymentTimeoutMinutes` are cancelled automatically by a background job in `server.ts`.

## Returns, Appeals & Refunds
| Method | Path | Description |
| --- | --- | --- |
| POST | `/api/returns` | Create return (`{ orderId, reason, description?, evidenceUrls?, preferredMethod?: "DROP_OFF"|"PICKUP", scheduledAt?, items, guestToken? }`) |
| POST | `/api/returns/[id]/appeal` | Customer appeal after failed inspection (`{ reason, token? }`) |
| PATCH | `/api/admin/returns/[id]/appeal` | Decide appeal (`{ action: "APPROVE"|"REJECT", note? }`), permissions `orders:manage`/`refunds:manage`/`support:manage` |
| POST | `/api/refunds/[id]/otp` | Send refund destination verification OTP; session or `?token=` |
| POST | `/api/refunds/[id]/otp/verify` | Verify OTP (`{ code, token? }`); sets `destinationVerifiedAt` |
| PATCH | `/api/admin/refunds/[id]` | Approve/reject/process refund. Processing a registered user's refund requires destination verification first (409 `REFUND_DESTINATION_UNVERIFIED`) |

Return shipping cost is deducted from the refunded item total unless `freeReturnShipping` is enabled.

## Rider Portal
| Method | Path | Description |
| --- | --- | --- |
| GET | `/api/rider/me` | Signed-in rider profile + daily summary |
| GET | `/api/rider/shipments?scope=active|completed|all&status=` | Rider's shipments |
| GET | `/api/rider/shipments/[id]` | Shipment detail |
| PATCH | `/api/rider/shipments/[id]` | Update status (`DISPATCHED`, `OUT_FOR_DELIVERY`, `DELIVERED`, `FAILED`) with `proofPhotoUrl`, `proofSignature`, `proofCode`, `cashReceived`, `note`, `location`. `DELIVERED` requires proof (photo, signature or valid 6-digit code). Reaching `maxDeliveryAttempts` failures auto-returns the shipment |

Admins can post COD handover via `POST /api/admin/shipments/[id]/cod-handover` (`{ amountHanded, note? }`; permission `deliveries:manage`).

## Inventory
| Method | Path | Description |
| --- | --- | --- |
| GET/POST | `/api/admin/inventory/batches` | List/create stock batches (`{ variantId, batchNumber, quantity, expiresAt?, supplier?, costPrice? }`) |
| PATCH/DELETE | `/api/admin/inventory/batches/[id]` | Update or remove a batch (reconciles stock) |
| GET/POST | `/api/admin/inventory/transfers` | List/create stock transfers (FIFO from source batches) |
| POST | `/api/admin/inventory/reconcile` | Reconcile variant stock against batch totals |

All inventory endpoints require `inventory:manage`.

## Administration
| Method | Path | Description |
| --- | --- | --- |
| PATCH | `/api/admin/users/[id]` | Update profile fields (`fullName`, `email`, `phone`); permission `users:manage` |
| DELETE | `/api/admin/users/[id]` | Anonymise/delete a user, revoke sessions, keep order records; cannot delete self |
| GET | `/api/admin/roles` | Roles with permissions, user counts, and `permissions` catalogue; permission `roles:manage` |
| PATCH | `/api/admin/roles/[code]` | Replace role permissions (`{ permissions: string[] }`); `SUPER_ADMIN` is locked |
| GET | `/api/admin/reports?from=&to=&period=daily|weekly|monthly|annual&format=json|csv|xls` | Sales/ops reports with grouped series; `xls` returns an Excel-compatible HTML workbook |

## Security & Rate Limits
- Security headers are added to all API responses (`X-Content-Type-Options`, `X-Frame-Options`, `Referrer-Policy`, `Permissions-Policy`, `Cache-Control: no-store`).
- `POST/PUT/PATCH/DELETE` requests with a mismatched `Origin` are rejected with `403 CSRF_ORIGIN_MISMATCH`.
- In-memory rate limits return `429 RATE_LIMITED` with `Retry-After`: auth (30 / 5 min), payments (60 / 5 min), uploads (30 / 5 min), catalog (600 / min), general (300 / min).
- Uploads with known malware signatures are rejected (`422 MALWARE_DETECTED`).

## Backups
- `cd backend && npm run db:backup` — writes `backups/shopkart-<timestamp>.sql` using local `pg_dump` or `docker exec shopkart-db`.
- `cd backend && npm run db:restore -- backups/shopkart-<timestamp>.sql` — restores a backup.
