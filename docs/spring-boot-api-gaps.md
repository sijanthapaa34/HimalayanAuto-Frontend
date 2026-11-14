# Spring Boot API migration gaps

The frontend API client targets the Spring Boot origin directly. The backend source
inspected at `../HimalayanAuto` uses `ApiResponse<T>` (`success`, `data`, `error`) and
JWT bearer tokens. Auth and public inquiry calls were migrated to verified Spring
contracts. The remaining legacy UI calls still need the path/DTO work listed below;
removing Next.js routes does not provide missing Spring behavior.

| Legacy UI request | Spring Boot endpoint | Migration gap |
| --- | --- | --- |
| `/api/auth/login`, `/api/auth/refresh`, `/api/auth/logout`, `/api/auth/me` | Same paths | Auth response fields were verified from `AuthDtos`; `/me` is now used for session validation. |
| `/api/dashboard` | Same path | Spring returns summary aggregates and alerts, not the legacy recent-sales, recent-job-card, movement, and trend collections used by the dashboard UI. |
| `/api/notifications` | None found | Add notification list, unread count, mark-one-read, and mark-all-read endpoints. `/api/reports/daily-log` is an activity log, not notification CRUD. |
| `/api/search` | None found | Add searchable cross-domain endpoint with the result types used by the header. |
| `/api/settings` | `/api/admin/settings` | Spring currently returns hard-coded defaults and its update method is a TODO; persist settings and define the frontend-compatible contract. |
| `/api/users` | Same base path | Spring accepts `PUT /{id}` and returns different user/role DTOs; the UI expects partial PATCH updates, username/legacy role fields, per-user permissions, and password mutation. Spring's list DTO has no permission field. Align the form with the Spring contract. |
| `/api/customers`, `/api/customer-details` | `/api/customers` and `/api/customers/{id}` | CRUD exists, but the legacy detail view expects related motorcycle/sales/job-card data that the basic customer DTO does not include. |
| `/api/motorcycles`, `/api/motorcycle-details` | `/api/motorbikes` and `/api/motorbikes/{id}` | Spring requires variant IDs and uses chassis/engine/stock fields; the legacy UI uses brand/model/VIN fields and website listing fields. Map forms and DTOs before wiring. |
| `/api/products`, `/api/product-details` | `/api/inventory`, `/api/accessories`, `/api/spares` | Spring uses inventory item types/categories and `qtyOnHand`; legacy UI uses product categories and `stock`. Map forms and DTOs before wiring. |
| `/api/movements` | `/api/stock-movements` | Spring supports POST and history per item only; the UI's all-movements list is missing. |
| `/api/suppliers` | Same base path | Spring supports list/detail/create/PUT; the UI uses PATCH and expects legacy supplier fields. |
| `/api/purchases`, `/api/purchase-details` | `/api/purchase-orders` | Spring supports PO lifecycle, not the legacy purchase/payment contract; request and response DTOs need an agreed mapping. |
| `/api/sales`, `/api/sale-details` | `/api/sales` | Spring supports paging/detail/create/items/finalize/refund/cancel. The legacy pending-approval list and approve/reject operations are missing, and DTOs differ. |
| `/api/payments` | `/api/payments/sale/{saleId}` | Spring supports recording a sale payment and clearing/bouncing cheques; payment listing and purchase/job-card payment flows are missing. |
| `/api/appointments` | `/api/service-appointments` | Spring requires `start` and `end` for list requests and uses PUT for updates; the legacy path, date filter, and DTO differ. |
| `/api/technicians` | `/api/staff` and `/api/staff/on-duty` | There is no `/api/technicians` endpoint; confirm technician filtering and mutation requirements. |
| `/api/jobcards`, `/api/jobcard-details`, `/api/jobs/generate` | None active | `ServiceDtos` defines job-card DTOs, but the only `JobCardController` mappings in the source are commented out. Add the required endpoints. |
| `/api/uploads` | None found | Add multipart upload endpoint and define returned URL/validation behavior. |
| `/api/website/*` management routes | Public catalogue/inquiry routes exist under `/api/public` | No matching banner, section, website settings, motorcycle/product publishing, or inquiry-management CRUD endpoints were found. Add staff-facing CMS endpoints or remove those management flows from the product scope. |
| `/api/reports?type=...` | Subroutes under `/api/reports` | The legacy generic `type/from/to` request and dashboard/report payloads differ from Spring's subroute contracts. |

Do not treat matching path prefixes as proof of compatibility: the Spring API wraps
responses in `ApiResponse<T>`, and its list methods may return a `PagedResponse`
instead of the legacy `{ items: [...] }` shape.

Spring's `SecurityConfig` already allows `http://localhost:3000`, Authorization and
Content-Type headers, JSON methods, OPTIONS, and credentials by default. Change
`app.cors.allowed-origins` in the backend deployment config if the frontend is served
from a different origin.
