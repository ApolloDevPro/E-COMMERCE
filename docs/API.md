# ShopKart API Reference (Release 1 & Release 2 Additions)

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

## Marketplace & Sellers (Release 2)

### Seller Portal (`/api/seller/*`)
All routes require a signed-in session; every query is scoped to the caller's own `Seller` record (ownership isolation, no staff permission required). Seeded seller: `seller@shopkart.ug`.

| Method | Path | Description |
| --- | --- | --- |
| GET | `/api/seller/agreement` | Current seller agreement (`version`, `title`, `updatedAt`, `summary`, `sections`) — public route, session optional |
| POST | `/api/seller/agreement` | Accept the current agreement (`{ version, accepted: true }`) |
| POST | `/api/seller/apply` | Submit or re-apply as a seller (`{ businessName, businessType?, description, businessPhone, businessEmail?, businessAddress, district, city, categoryFocus?, website?, taxId?, logoUrl?, documents?, agreementAccepted: true }`). Creates/updates a `PENDING` application |
| GET | `/api/seller/me` | Seller profile, status, agreement state, documents, payout account, dashboard-ready summary (404 if no application yet) |
| PATCH | `/api/seller/profile` | Update business profile (`businessName?`, `businessType?`, `description?`, `businessPhone?`, `businessEmail?`, `businessAddress?`, `district?`, `city?`, `categoryFocus?`, `website?`, `taxId?`, `logoUrl?`) |
| POST | `/api/seller/uploads` | Multipart image upload for seller/product media (`file`, `folder=products|sellers`) — JPEG/PNG/WebP/GIF up to 5 MB, malware-scanned; returns `{ url, filename, folder, size, type }` |
| GET | `/api/seller/dashboard` | Seller overview: status, KPIs, recent orders, low stock, finance summary |
| GET | `/api/seller/products?search=&status=&approvalStatus=&page=&pageSize=` | Seller's own products (draft/active/inactive/archived + approval status) |
| POST | `/api/seller/products` | Create product (`{ name, sku?, description, categoryId, brandId?, price, discountPrice?, weightGrams?, specifications?, images?, variants? }`). Starts `DRAFT` + `NOT_SUBMITTED` |
| GET | `/api/seller/products/[id]` | Owned product detail |
| PATCH | `/api/seller/products/[id]` | Update owned product (partial; images array replaces all; editing an approved product returns it to review where required) |
| DELETE | `/api/seller/products/[id]` | Delete draft/unsold product; archived instead when order references exist |
| POST | `/api/seller/products/[id]/submit` | Submit draft/rejected product for admin approval (`PENDING`) |
| PATCH | `/api/seller/products/[id]/variants/[variantId]` | Update variant stock (`{ stockQuantity, isActive?, lowStockThreshold? }`) |
| GET | `/api/seller/orders?status=&search=&page=&pageSize=` | Seller's sub-orders (`SellerOrder`) derived from multi-seller master orders |
| GET | `/api/seller/orders/[id]` | Owned sub-order detail with items, shipment/handover info and allowed actions |
| POST | `/api/seller/orders/[id]/status` | Advance sub-order (`{ status: "PROCESSING"|"PACKED"|"DELIVERED", note?, cashReceived? }`; `DELIVERED` allowed for seller-delivery flow) |
| POST | `/api/seller/orders/[id]/handover` | Record parcel handover (`{ method: "RIDER_COLLECTION"|"HUB_DROP_OFF"|"SELLER_DELIVERY", note?, proofUrl?, parcelCount? }`) |
| POST | `/api/seller/orders/[id]/cancel` | Cancel owned sub-order (`{ reason }`, min 4 chars) |
| GET | `/api/seller/finance` | Balance, pending clearance, lifetime net earned, sales, commission, net order value, order count, pending payouts, min payout, payout account, payouts, ledger |
| GET | `/api/seller/payouts` | Finance summary subset: balance, pending payouts, min payout, payout account, payouts |
| POST | `/api/seller/payouts` | Request payout (`{ amount, note? }`); min UGX 10,000, requires sufficient balance and verified payout account. Debits ledger immediately |
| GET | `/api/seller/payout-account` | Current payout account plus any pending change |
| PUT | `/api/seller/payout-account` | Request payout account change (`{ provider: "MTN_MOBILE_MONEY"|"AIRTEL_MONEY"|"BANK_TRANSFER", accountName, accountNumber, branchName? }`) — sends OTP for verification |
| POST | `/api/seller/payout-account/verify` | Verify payout account change (`{ code, token? }`) |
| GET | `/api/seller/reviews?page=&pageSize=` | Reviews for the seller's products with average/distribution stats |
| GET | `/api/seller/reports/sales?from=YYYY-MM-DD&to=YYYY-MM-DD&format=json|csv` | Seller sales report; `csv` downloads BOM-prefixed file with parcel code, order number, dates, statuses, payment, units, gross, discount, commission and net earnings |
| POST | `/api/seller/documents` | Add business document (`{ type: "BUSINESS_REGISTRATION"|"TAX_ID"|"NATIONAL_ID"|"TRADING_LICENSE"|"BANK_STATEMENT"|"OTHER", title, fileUrl }`) |
| DELETE | `/api/seller/documents/[id]` | Remove own document |

Seller statuses: `PENDING`, `APPROVED`, `REJECTED`, `SUSPENDED`, `CLOSED`. Seller products start `approvalStatus` = `NOT_SUBMITTED` and must be approved by an admin before they become `ACTIVE` and publicly visible. Public catalog visibility requires `approvalStatus = APPROVED` and seller `status = APPROVED`.

### Admin Marketplace (`/api/admin/*`)
Staff permissions: `sellers:manage` (seller applications, profiles, decisions and commission rules), `catalogue:manage` (seller product approval queue and decisions), `payouts:manage` (seller payout listing and decisions).

| Method | Path | Description |
| --- | --- | --- |
| GET | `/api/admin/sellers?search=&status=&page=&pageSize=` | Seller directory/applications (`status`: `PENDING|APPROVED|REJECTED|SUSPENDED|CLOSED`). Permission `sellers:manage` |
| GET | `/api/admin/sellers/[id]` | Seller detail: profile, documents, payout account, products, orders, ledger, payouts, commission rules. Permission `sellers:manage` |
| POST | `/api/admin/sellers/[id]/decision` | Decide seller (`{ action: "APPROVE"|"REJECT"|"SUSPEND"|"REINSTATE"|"CLOSE", reason? }`). `REJECT` requires reason; `CLOSE` is permanent. Permission `sellers:manage` |
| GET | `/api/admin/seller-products?search=&approvalStatus=&page=&pageSize=` | Seller product approval queue (`approvalStatus` default `PENDING`; accepts `ALL`). Permission `catalogue:manage` |
| POST | `/api/admin/seller-products/[id]/decision` | Approve/reject seller product (`{ action: "APPROVE"|"REJECT", reason? }`; `REJECT` requires reason). Permission `catalogue:manage` |
| GET | `/api/admin/seller-commissions` | List commission rules (platform/category/seller-scoped, active flag, effective dates, rate %) |
| POST | `/api/admin/seller-commissions` | Create rule (`{ sellerId?, categoryId?, rate, isActive?, effectiveFrom?, effectiveTo?, note? }`). Permission `sellers:manage` |
| PATCH | `/api/admin/seller-commissions/[id]` | Update rule (partial of create payload). Permission `sellers:manage` |
| DELETE | `/api/admin/seller-commissions/[id]` | Delete rule. Permission `sellers:manage` |
| GET | `/api/admin/seller-payouts?status=&page=&pageSize=` | Payout requests (`status`: `REQUESTED|APPROVED|REJECTED|PROCESSING|PAID|FAILED`) with seller and account snapshot. Permission `payouts:manage` |
| POST | `/api/admin/seller-payouts/[id]/decision` | Decide payout (`{ action: "APPROVE"|"REJECT"|"PROCESS"|"MARK_PAID"|"MARK_FAILED", note? }`). Transitions: `APPROVE` REQUESTED→APPROVED; `REJECT` REQUESTED|APPROVED→REJECTED (reason required, ledger reversal); `PROCESS` APPROVED→PROCESSING; `MARK_PAID` APPROVED|PROCESSING→PAID; `MARK_FAILED` APPROVED|PROCESSING→FAILED (reason required, ledger reversal). Permission `payouts:manage` |

### Multi-seller orders & shipments
- Checkout splits a master order into one `SellerOrder` per seller, with code `/parcel code` `${orderNumber}-S{n}` and tracking `${trackingNumber}-S{n}`. Item discounts and shipping are allocated pro-rata (`allocateByWeight`), and each order item snapshots its commission rate.
- `GET /api/orders/[idOrNumber]` and admin order detail responses now include `subOrders` (one per seller, with grand total, commission, net, handover fields) and `shipments` (multiple `ShipmentSummary` entries with `sellerOrderId`); `shipment` remains as the first shipment for backward compatibility.
- Seller earnings are credited to the seller ledger when a sub-order is delivered/completed; refunds/cancellations reverse the corresponding entries. Payout requests debit the ledger (`PAYOUT:<reference>`) and rejected/failed payouts credit a `PAYOUT_REVERSAL` entry.
- Seller-facing product review and public catalog responses are unchanged in shape except `seller` metadata on product detail/cards, and public brand/category product counts only include publicly visible products (`sellerId IS NULL` or approved seller + approved product).

## Security & Rate Limits
- Security headers are added to all API responses (`X-Content-Type-Options`, `X-Frame-Options`, `Referrer-Policy`, `Permissions-Policy`, `Cache-Control: no-store`).
- `POST/PUT/PATCH/DELETE` requests with a mismatched `Origin` are rejected with `403 CSRF_ORIGIN_MISMATCH`.
- In-memory rate limits return `429 RATE_LIMITED` with `Retry-After`: auth (30 / 5 min), payments (60 / 5 min), uploads (30 / 5 min), catalog (600 / min), general (300 / min).
- Uploads with known malware signatures are rejected (`422 MALWARE_DETECTED`).

## Backups
- `cd backend && npm run db:backup` — writes `backups/shopkart-<timestamp>.sql` using local `pg_dump` or `docker exec shopkart-db`.
- `cd backend && npm run db:restore -- backups/shopkart-<timestamp>.sql` — restores a backup.
