# Task 6-a — Inventory Module — Work Record

**Agent:** 6-a (Inventory Module)
**Scope:** Inventory module APIs + views (Products, Motorcycles, Suppliers, Purchases, Movements)

## Files owned / created

### API routes (8 route files)
| File | Methods | Auth |
|---|---|---|
| `src/app/api/products/route.ts` | GET (search/category/brand/status/supplierId/lowStock/inStockOnly, incl. supplier, order name asc), POST (create; SKU unique → 400 "SKU already exists"; opening stock via recordMovement ADJUST_IN "OPENING") | GET: any; POST: ADMIN/SERVICE |
| `src/app/api/product-details/route.ts` | GET ?id (product + supplier + last 50 movements desc), PATCH (all fields incl. pricing/status; stock edits routed through movement ledger as ADJUST_IN/ADJUST_OUT "MANUAL"), DELETE (archive → status ARCHIVED) | GET: any; PATCH: ADMIN/SERVICE; DELETE: ADMIN |
| `src/app/api/motorcycles/route.ts` | GET (search brand/model/vin/engineNumber/regNumber, status, brand; incl. supplier; createdAt desc; **all roles** — cost NOT filtered, clients hide by role), POST (brand/model/year/color/vin/engineNumber required; unique → 400 "VIN or Engine number already exists") | GET: any; POST: ADMIN/SERVICE |
| `src/app/api/motorcycle-details/route.ts` | GET ?id (motorcycle + supplier + ownerships+customer + jobCards+customer/parts + saleItems+minimal sale), PATCH (status validated against the 7 allowed values; SALES may PATCH **status-only**; ADMIN/SERVICE all fields) | GET: any; PATCH: any role w/ rules (SALES status-only, else ADMIN/SERVICE) |
| `src/app/api/suppliers/route.ts` | GET (incl. `_count.purchases`), POST (name+phone required), PATCH ?id | ADMIN/SERVICE |
| `src/app/api/purchases/route.ts` | GET (search number/invoiceNumber, status; supplier + `_count.items`; date desc), POST (items resolve product/motorcycle snapshots; ARCHIVED product rejected; totals computed; `nextNumber("PUR")`; PENDING/UNPAID; userName/userId) | ADMIN/SERVICE |
| `src/app/api/purchase-details/route.ts` | GET ?id (purchase+supplier+items incl. product/motorcycle+payments), PATCH via `body.action`: `receive` (idempotent delta: `add = max(0, min(qty, quantity - receivedQty))`; product → recordMovement PURCHASE_IN ref=purchase number; motorcycle → status IN_STOCK + purchaseDate/supplierId filled if empty + optional price updates; item.receivedQty incremented; status recomputed PENDING/PARTIALLY_RECEIVED/RECEIVED, `complete:true` → COMPLETED; notify PURCHASE_RECEIVED to ADMIN+SERVICE), `cancel` (blocked if fully received; notify), `record-payment` (`nextNumber("PAY")`, paymentStatus PAID/PARTIALLY_PAID by cumulative paid vs total) | ADMIN/SERVICE |
| `src/app/api/movements/route.ts` | GET (search product name/sku/reference/reason, type, productId, limit default 200; incl. product id/name/sku/category; createdAt desc), POST manual adjustment (ADMIN/SERVICE or explicit `adjust_stock` permission; qty ≠ 0; negative-result stock → 400 "Adjustment would result in negative stock"; type ADJUST_IN/ADJUST_OUT; ref `nextNumber("ADJ")`) | GET: any; POST: ADMIN/SERVICE (+adjust_stock perm) |

### Views (src/components/inventory/)
- `index.tsx` — re-exports exact names: `InventoryView`, `ProductFormDialog`, `ProductDetailsView`, `MotorcyclesView`, `MotorcycleFormDialog`, `MotorcycleDetailsView`, `MovementsView`, `StockAdjustDialog`, `PurchasesView`, `PurchaseDetailsView`, `SuppliersView`, `SupplierFormDialog`
- `inventory-view.tsx` — tabs Spare Parts/Accessories; stats (total, stock value gated by canViewCost, low, out); DataTable w/ thumbnail (ImagePlaceholder part/accessory), name+subCategory, mono SKU, brand, stock qty+unit+stockStatus badge, final selling price w/ struck-through list price, cost & stock value columns only for canViewCost, status badge, View/Edit/Adjust actions; toolbar Add + brand/stock/supplier filters; row click → product-details
- `product-form.tsx` — ProductFormDialog `{open, onOpenChange, product?, defaultCategory?, onSaved?}`; Basic Info (name*, sku*, barcode, category, subCategory w/ 16 preset options, brand, unit, status, supplier, compatible-brands checkboxes CFMoto/KTM/Royal Enfield/Universal, description); Pricing (cost gated, selling*, discountType/value, minSellingPrice, live final price + profit/margin gated); Inventory (stock, minStock, location); inline errors + toasts; invalidates products/product/movements
- `product-details.tsx` — Overview (incl. compatible brands/models parsed from JSON), Pricing (role-gated), Stock card w/ Adjust Stock, Stock History movements table, Edit dialog, Archive (ADMIN + ConfirmDialog)
- `motorcycles-view.tsx` — stats total/in stock/reserved/sold+delivered; columns Model(brand model year + variant), Color, VIN mono, Engine, Reg, StatusBadge, final selling price (−discount) w/ struck-through, Cost gated, Location, View/Edit; brand + status filters; Add Motorcycle; row click → motorcycle-details
- `motorcycle-form.tsx` — MotorcycleFormDialog; brand select CFMoto/KTM/Royal Enfield/Other(+custom), model*, year*, cc, color*, variant, VIN* mono (uppercased), engine no* (uppercased), reg no, cost gated (hidden for SALES), selling*, discount, status, location, warranty, supplier, purchase date, description
- `motorcycle-details.tsx` — identity strip + status-change Select (PATCH), Specifications, Pricing (cost/expected profit/margin gated), Ownership History (current owner highlighted, click → customer-details), Service History (job cards → jobcard-details), vertical dot Timeline (added/purchase/sale/service/ownership events sorted asc)
- `movements-view.tsx` — ledger DataTable (Date, Product+sku, type badge, signed qty green/red, reference, user, reason), type filter, Stock Adjustment → `StockAdjustDialog` (ProductPicker fed by /api/products?search=, signed qty w/ live resulting-stock preview + negative guard, reason required)
- `purchases-view.tsx` — stats; DataTable Number mono/Supplier/Date/Invoice/Items count/Total/PaymentStatus+StatusBadge/View; Record Purchase → navigate("purchase-details", {id:"new"})
- `purchase-details.tsx` — `id==="new"`: full-page create form (supplier, date, invoice no, notes; product rows via ProductPicker (excl. ARCHIVED) OR motorcycle rows from /api/motorcycles?status=IN_TRANSIT; qty/cost/selling auto-filled from catalogue, editable; line + grand totals; Save → navigate to created id). Existing: header badges, supplier card, order summary (paid/due), payments list, items table (ordered/received/remaining, per-row Receive dialog defaulting to remaining + editable prices, Receive All, Mark Completed when RECEIVED), Record Payment dialog (amount/method CASH|BANK_TRANSFER|CARD|QR_WALLET/reference), Cancel w/ ConfirmDialog (only when not fully received)
- `suppliers-view.tsx` — SuppliersView + SupplierFormDialog (name*, phone*, company, contact, email, address, category, status, notes; `_count.purchases` shown)
- `product-picker.tsx` — debounced searchable product picker used by adjust + purchase forms

## Cross-module contracts (verified live)
- `GET /api/products?category=PART&search=x&status=ACTIVE` → `{items: Product[]}` ✅ (tested: filters compose via AND)
- `GET /api/motorcycles?search=x&status=IN_STOCK|IN_TRANSIT` → `{items: Motorcycle[]}` ✅ (works for any role incl. SALES)
- Query keys used: `products`, `product`, `motorcycles`, `motorcycle`, `movements`, `purchases`, `purchase`, `suppliers` — POS/jobcards agents can rely on these invalidation prefixes.

## Role gating implemented
- SALES: no cost price / stock value / profit anywhere in UI (columns & fields omitted, "—" fallbacks); POST product/motorcycle → 403; purchases module → 403; stock adjustment → 403; motorcycle status-only PATCH allowed.
- SERVICE: sees cost; can adjust stock; purchases allowed. ADMIN: everything incl. archive.

## Curl test results (all passed)
1. Login admin/sales/service → ids obtained ✅
2. Products list (53 seeded), category+search+status contract ✅
3. Product create (stock 20 via ADJUST_IN OPENING movement) ✅
4. Duplicate SKU → 400 "SKU already exists" ✅
5. SALES POST /api/products → 403 ✅
6. Product PATCH price/discount ✅
7. Movements list w/ productId ✅
8. Motorcycles list as SALES ✅; ?status=IN_TRANSIT ✅
9. Motorcycle create IN_TRANSIT ✅; duplicate VIN → 400 ✅
10. Supplier create + `_count.purchases` ✅
11. Purchase create PUR-0007 (product x5 + bike x1, total computed) ✅
12. Receive 2 → PARTIALLY_RECEIVED, stock 20→22, one PURCHASE_IN(2, PUR-0007) ✅
13. **Idempotency**: receive 0 twice → stock unchanged ✅; receive 2 then 2 → clamped to ordered qty (never exceeds) ✅; over-receive 99 → clamped to remaining ✅
14. Receive bike → IN_STOCK, purchaseDate/supplier filled ✅; all received → RECEIVED; complete:true → COMPLETED ✅
15. Payments 100k → PARTIALLY_PAID; rest → PAID (PAY numbers) ✅
16. Cancel fully-received → 400 ✅
17. Adjustment qty 0 → 400; −9999 → 400 "Adjustment would result in negative stock"; SALES → 403; valid −3 → ADJUST_OUT w/ ADJ ref ✅
18. Product PATCH stock edit → routed through ledger (ADJUST_IN 8 MANUAL) ✅
19. SALES motorcycle status-only PATCH → 200; full PATCH → 403; invalid status → 400 ✅
20. DELETE product → ARCHIVED ✅; no-auth → 401 ✅
*(all test records cleaned up afterwards; DB left with seed data only)*

## Lint / TS status
- `bun run lint`: **0 errors/warnings in inventory module files**. Remaining project lint errors are in files owned by other agents (`src/components/customers/index.tsx`, `src/components/garage/job-sheet.tsx`, `src/components/garage/workshop.tsx`) and shared `src/components/layout/header.tsx` — not touched per instructions.
- `tsc --noEmit` scoped to my files: clean after fixing 2 issues in `purchase-details.tsx` (TS2430 interface-extends conflict → Omit-based types; TS1345 void truthiness → explicit onClick block).

## Shared-change requests
None required. Note for layout agent: all inventory views are reachable via existing nav keys; no shared file was modified.

## Notes for next agents
- Dev server: found stopped at session start; restarted with `bun run dev` (port 3000) and left running.
- Receiving motorcycles flips status IN_TRANSIT → IN_STOCK; POS should only sell bikes with status IN_STOCK/RESERVED.
- `recordMovement` is the single stock-write path (purchase receive, manual adjust, form stock edits, opening stock) — sale/service agents must use it too.
