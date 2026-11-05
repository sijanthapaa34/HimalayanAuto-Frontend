"use client";

/**
 * Central view registry for the SPA.
 * Maps ViewKey -> component. Detail views receive route params.
 */
import type { ViewKey } from "@/lib/types";
import { DashboardView, ReportsView, NotificationsView, UsersView, SettingsView } from "@/components/admin";
import { InventoryView, MotorcyclesView, ProductDetailsView, MotorcycleDetailsView, MovementsView, PurchasesView, PurchaseDetailsView, SuppliersView } from "@/components/inventory";
import { WorkshopView, JobCardsView, JobCardDetailsView, AppointmentsView } from "@/components/garage";
import { POSView, SalesHistoryView, InvoiceDetailsView, PaymentsView } from "@/components/sales";
import { CustomersView, CustomerDetailsView } from "@/components/customers";
import {
  WebsiteOverviewView,
  WebsiteMotorcyclesView,
  WebsiteProductsView,
  WebsiteHomepageView,
  WebsiteContentView,
  WebsiteInquiriesView,
  WebsitePreviewView,
} from "@/components/website";
import { useAuth, useNav } from "@/lib/store";

export function ViewRenderer() {
  const user = useAuth((s) => s.user);
  const { view, params } = useNav();

  if (!user) return null; // page.tsx renders the login screen when logged out

  switch (view as ViewKey) {
    case "dashboard":
      return <DashboardView />;
    // Inventory
    case "inventory":
      return <InventoryView />;
    case "motorcycles":
      return <MotorcyclesView />;
    case "product-details":
      return <ProductDetailsView params={params} />;
    case "motorcycle-details":
      return <MotorcycleDetailsView params={params} />;
    case "movements":
      return <MovementsView />;
    case "purchases":
      return <PurchasesView />;
    case "purchase-details":
      return <PurchaseDetailsView params={params} />;
    case "suppliers":
      return <SuppliersView />;
    // Garage
    case "workshop":
      return <WorkshopView />;
    case "jobcards":
      return <JobCardsView />;
    case "jobcard-details":
      return <JobCardDetailsView params={params} />;
    case "appointments":
      return <AppointmentsView />;
    // Sales
    case "pos":
      return <POSView />;
    case "sales":
      return <SalesHistoryView />;
    case "invoice-details":
      return <InvoiceDetailsView params={params} />;
    case "payments":
      return <PaymentsView />;
    // Business
    case "customers":
      return <CustomersView />;
    case "customer-details":
      return <CustomerDetailsView params={params} />;
    case "reports":
      return <ReportsView />;
    case "notifications":
      return <NotificationsView />;
    // Admin
    case "users":
      return <UsersView />;
    case "settings":
      return <SettingsView />;
    // Website Management
    case "website":
      return <WebsiteOverviewView />;
    case "website-motorcycles":
      return <WebsiteMotorcyclesView />;
    case "website-products":
      return <WebsiteProductsView />;
    case "website-homepage":
      return <WebsiteHomepageView />;
    case "website-content":
      return <WebsiteContentView />;
    case "website-inquiries":
      return <WebsiteInquiriesView />;
    case "website-preview":
      return <WebsitePreviewView params={params} />;
    default:
      return <DashboardView />;
  }
}
