# Task 6-d — Admin, Dashboards & Reports Module — Work Record

**Agent:** 6-d (Admin, Dashboards, Reports)
**Scope:** `/api/dashboard`, `/api/reports`, `/api/users` + Admin views (role dashboards, Reports, Notifications, Users, Settings)

## Files owned / delivered

### API routes
| File | Methods | Notes |
|---|---|---|
| `src/app/api/dashboard/route.ts` | GET | Role-aware single JSON payload. Kathmandu (UTC+5:45) day/month bucketing via plain offset math. **Common:** salesToday (COMPLETED, today), salesMonth, pendingPayments (Σ non-cancelled sales balance + job-card balance), customersTotal, customersNewMonth, suppliersActive, lowStockItems (8; SERVICE gets 50), **lowStockCount** (exact count for stat cards), outOfStockCount, recentSales (5), recentMovements (5; SERVICE gets 40 so the PURCHASE_IN filter stays meaningful), pendingApprovals {count,total}. **ADMIN:** motorcycles {inStock,reserved,sold,inTransit,total}, productsCount {parts,accessories}, jobCards {today,pending,completedToday,overdue,open,inProgress,waitingParts,ready}, salesByCategory30d, monthlySales (12 asc), serviceJobsMonthly (6 asc), inventoryDistribution (count+stockValue by PART/ACCESSORY), recentJobCards (5), topProducts (5 by qty, 30d). **SERVICE (no profit figures):** todayAppointments (number/timeSlot/customer/bikeReg/serviceType/status/jobCardId), jobCards block, recentPurchases (3), todayJobs, activeJobCards, full lowStockItems. **SALES (no cost/profit):** salesByCategory30d, recentTransactions (8), mySalesToday {count,total}, topSellingProducts (name+qty+revenue), motorcyclesAvailable, pendingPaymentsList (top 5 outstanding: id/number/customer/balance). |
| `src/app/api/reports/route.ts` | GET | `?type=sales\|inventory\|service\|customers&from&to` (YYYY-MM-DD, KTM calendar, `to` inclusive, swapped if reversed, default month-start→today). **sales:** summary {count,revenue,discounts,tax,outstanding}, byDay, byCategory, byEmployee, byPaymentMethod (Payments joined via sale), rows (200 cap, includes `balance`). **inventory:** valuation (ADMIN only, else null), rows (ACTIVE products w/ stockStatus; costPrice+stockValue omitted for SALES), lowStock, outOfStock, purchaseSummary (ADMIN/SERVICE only), movementsSummary (groupBy type). **service:** summary {totalJobs,completed,pending,revenue,laborRevenue}, byTechnician, byStatus, partsConsumed (JobCardPart aggregated by sku), rows. **customers:** summary {total,newInRange}, newByMonth (6), repeatCustomers (≥2 sales), topCustomers (10 by spend), serviceFrequency (≥2 job cards w/ lastVisit). Any role; 401 unauth; 400 invalid type/date. |
| `src/app/api/users/route.ts` | GET/POST/PATCH | ADMIN-only. GET list (no password hash). POST create (username/email unique → 400, role validated, password sha256, permissions JSON). PATCH `?id=` (name/role/phone/permissions/active/password). **Self-deactivation guard added:** PATCH `active:false` on own id → 400 "You cannot deactivate your own account". |
| `src/app/api/notifications/route.ts`, `src/app/api/settings/route.ts`, `src/app/api/jobs/generate/route.ts` | — | Already existed (notifications/settings pre-existing per instructions; jobs/generate owned by garage agent). Consumed, not modified. |

### Views (`src/components/admin/`, index.tsx re-exports exact names)
- `index.tsx` — exports **`DashboardView`, `ReportsView`, `NotificationsView`, `UsersView`, `SettingsView`** (verified wired in `src/components/views/index.tsx`).
- `dashboard.tsx` — role-switched dashboards sharing Greeting (KTM-hour greeting + date + role chip), QuickActions grid, StatCards, recharts charts, mini list cards. **ADMIN:** 6 quick actions (Add Motorcycle/Add Spare Part/Record Purchase/Create Job Card/New Sale/Add Customer), 8 stats (Motorcycles In Stock +total hint, Low Stock (exact `lowStockCount`, warning, →inventory), Today's Sales (brand), Monthly Sales, Pending Job Cards +overdue, Completed Services Today, Pending Payments (danger if >0), Total Customers +new this month); BarChart Monthly Sales 12mo (orange), PieChart Sales by Category (orange/slate/emerald/amber palette), LineChart Service Jobs 6mo (emerald), Top Products bars; lists: Recent Sales→invoice-details, Recent Job Cards→jobcard-details, Low Stock→product-details, Recent Movements (signed qty colored). **SERVICE:** quick actions incl. Appointments/Workshop; stats Today's Jobs/Waiting/In Progress/Completed Today/Low Stock/Vehicles Waiting; Today's Schedule (timeSlot chip, status badge, "Open JC" button when jobCardId); Active Job Cards; Low Stock; Recent Stock Receipts (recentMovements filtered PURCHASE_IN); Recent Purchases. **SALES:** quick actions (New Sale/Sell Motorcycle/Find Customer/Add Customer/Sales History/Payments); stats My Sales Today/Store Sales Today/Monthly Sales/Motorcycles Available/Pending Payments; Recent Transactions (8)→invoice-details; Top Selling Products; Outstanding Invoices with Record action→invoice-details. Error state + skeletons + defensive `?.` everywhere.
- `reports.tsx` — tabs Sales/Inventory/Service/Customers; from/to date inputs (default KTM month-start→today) in queryKey + **Reload button** (resets range + invalidates `["reports"]`); per-tab useQuery `["reports", type, from, to]`. Sales: 4 StatCards, By Category/Employee/Payment Method cards, Daily Revenue bar chart, Invoices DataTable→invoice-details. Inventory: valuation cards (render only when payload has it — ADMIN only), Products DataTable (Cost/Stock Value columns conditionally omitted for SALES), Low Stock/Out of Stock lists→product-details, movements summary chips + purchaseSummary badge. Service: 4 StatCards (incl. Parts Revenue = revenue−labor), By Technician, Parts Consumed, status chips, Job Cards DataTable→jobcard-details. Customers: 2 StatCards, New-by-Month bar chart, Service Frequency, Top/Repeat Customers DataTables.
- `notifications.tsx` — Mark All Read (disabled when unread=0), type Select (12 types), unread-only Switch, card list (type chip/icon, timeAgo, unread dot, click → mark read + navigate by refType). **Hardened:** refType matching is now case-insensitive (`JOBCARD` from garage agent, `purchase` from inventory agent both resolve), `purchase→purchase-details` added, and navigation only fires when `canAccessView(user, view)` passes (SALES clicking a purchase notification stays put instead of being bounced to dashboard).
- `users.tsx` — UsersView (ADMIN-only nav): DataTable (name+@username, role badge ADMIN slate-800/SERVICE sky/SALES amber, email, phone, permission chips via effectivePermissions, active dot, created, Edit/Deactivate/Reset), Add Staff toolbar, ConfirmDialog on toggle, self-deactivate button disabled. StaffFormDialog (add/edit): name*, username* (disabled on edit), email*, password (min 6, optional on edit), role select, phone, 6 extra-permission checkboxes (ADMIN auto-all + disabled checks). ResetPasswordDialog.
- `settings.tsx` — 4 cards with per-card Save (only sends changed keys via PATCH `/api/settings`): Business Info; Job Card Auto-Generation (Switch, time input, exact spec info text, Generate Now → POST `/api/jobs/generate {mode:"manual"}` handled defensively with created-count/error toasts, last-generated read-only); Sales Rules (max discount % with help text, default tax %); Invoice footer textarea.

## Changes made this session (audit fixes on top of existing implementation)
1. `dashboard/route.ts` — added `lowStockCount` (exact count vs the 8-item sample); recentMovements take 40 for SERVICE so "Recent Stock Receipts" filter has content.
2. `dashboard.tsx` — ADMIN Low Stock stat uses `lowStockCount` with fallback.
3. `reports/route.ts` — sales rows now include explicit `balance`.
4. `reports.tsx` — true Reload button (invalidate `["reports"]`); added `id?: string` to CustStat (fixed 2 TS2559 errors from `DataTable<T extends {id?}>` constraint).
5. `notifications.tsx` — case-insensitive refType map + purchase mapping + `canAccessView` gate before navigating.
6. `users/route.ts` — API-side self-deactivation guard.
7. `settings.tsx` — info text aligned to spec wording.

## Curl test results (all passed)
1. Login admin/service/sales → ids ✅
2. `/api/dashboard` ADMIN: 21 keys incl. monthlySales(12), serviceJobsMonthly(6), motorcycles{inStock 10, reserved 1, sold 3, inTransit 1}, jobCards, topProducts, inventoryDistribution, pendingApprovals ✅
3. `/api/dashboard` SERVICE: no admin-only keys leaked (monthlySales/motorcycles/topProducts/inventoryDistribution/salesByCategory30d/productsCount/recentJobCards all absent); has todayAppointments(4), jobCards, recentPurchases(3), todayJobs(6), activeJobCards(6), lowStockItems(8) ✅
4. `/api/dashboard` SALES: JSON contains **no** costPrice/stockValue/profit/margin tokens; has mySalesToday{5, Rs.649,920}, motorcyclesAvailable(10), recentTransactions(8), topSellingProducts, pendingPaymentsList, salesByCategory30d ✅
5. `/api/reports` ADMIN all 4 types: sales {revenue 662770, rows 11 w/ balance, byEmployee, byPaymentMethod}, inventory {valuation 619110/910460, rows 52, lowStock 8, outOfStock 4, purchaseSummary, movementsSummary}, service {8 jobs, byTechnician, partsConsumed}, customers {total 14, newByMonth 6, repeat/top/svcFreq} ✅
6. Role-gating: SALES inventory report → valuation null, purchaseSummary null, rows without costPrice/stockValue ✅; SERVICE → valuation null but purchaseSummary + costPrice present ✅; invalid type → 400; no auth → 401 ✅
7. Users: GET (ADMIN) 6 users; GET as SALES → 403; POST create → ok; PATCH permissions+phone verified; PATCH password reset + login with new pw ok; **self-deactivate → 400**; deactivate other → ok; deactivated user login rejected ✅ (test users tmpld/testagent6d deleted from DB afterwards)
8. Settings: GET shows seeded values; PATCH (ADMIN) persisted & verified; PATCH as SALES → 403 ✅ (seed values restored after test)
9. `POST /api/jobs/generate {mode:"manual"}` → `{"created":0,"jobCards":[]}` (garage endpoint works with Settings "Generate Now") ✅
10. Notifications GET (SERVICE) → 18 items/18 unread across 6 types; PATCH markAll → 0 unread ✅

## Browser smoke test (agent-browser)
- ADMIN: greeting "Good morning, Ram" + Administrator chip, 6 quick actions, 8 stat cards, both chart rows render (recharts SVG), all 4 list cards clickable → correct detail views; Reports all tabs render incl. valuation cards + Cost/Stock Value columns; Staff & Users table + Add Staff dialog (all fields + 6 permission checkboxes) render; Settings cards render with values; Notifications markAll (32→0, button disables) + click JC-0014 notification → navigated to Job Card JC-0014 ✅
- SERVICE: dashboard with Today's Schedule (Open JC buttons), Active Job Cards, Low Stock, Stock Receipts, Recent Purchases; sidebar has no Staff/Settings ✅
- SALES: dashboard with My Sales Today, Recent Transactions, Outstanding Invoices (Record); Reports Inventory tab shows columns `Product|Category|Brand|Stock|Min|Status|Price` — **no Cost/Stock Value columns, no valuation cards**; sidebar hides Movements/Purchases/Suppliers/Workshop/Appointments/Staff/Settings ✅

## Lint / TS status
- `bun run lint` (project-wide): **0 errors, 0 warnings**.
- `tsc --noEmit` scoped to my files: clean (fixed 2 CustStat TS2559 errors in reports.tsx).

## Shared-change requests (files I did NOT touch)
1. **`src/components/customers/index.tsx` (customers agent): `const navigate = useNav()` at lines 68 and 312 is a runtime bug** — `useNav()` without a selector returns the whole store object, so `navigate("customer-details", …)` throws "navigate is not a function" on row click / save. Should be `useNav((s) => s.navigate)` (as used everywhere else). My views never call into that file; flagging for the owning agent.
2. Notification producers use inconsistent refType casing (`JOBCARD` vs `purchase`) — handled defensively on my side; no change required, but normalizing to lowercase refTypes would be cleaner.
3. No changes needed in src/lib/*, shared components, layout, or views registry — all contracts matched.

## Notes for next agents
- Query keys published: `dashboard`, `reports` (+[type,from,to]), `users`, `notifications`, `settings`.
- Dashboard payload extra fields available for reuse: `lowStockCount`, SERVICE `activeJobCards`.
- `POST /api/users` returns `{user:{id,username}}`; PATCH now returns `{user:{id,active}}`.
- Settings PATCH is a plain key→string upsert; `jobcard_gen_last_date` is written by the garage generate endpoint (read-only in my UI).
