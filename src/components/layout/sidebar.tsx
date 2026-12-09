"use client";

import {
  Bike,
  LayoutDashboard,
  Package,
  Wrench,
  ClipboardList,
  Users,
  ShoppingCart,
  Receipt,
  Truck,
  BarChart3,
  Bell,
  Settings as SettingsIcon,
  UserCog,
  Warehouse,
  Handshake,
  History,
  Globe,
  LayoutTemplate,
  FileText,
  MessageSquare,
  MonitorPlay,
  Library,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { useAuth, useNav } from "@/lib/store";
import type { ViewKey } from "@/lib/types";
import type { Role } from "@/lib/types";
import type { LucideIcon } from "lucide-react";
// Users icon is used for the Customers nav item via NAV_SECTIONS below

export interface NavItem {
  key: string;
  label: string;
  icon: LucideIcon;
  view: ViewKey;
  roles?: Role[];
}

const NAV_SECTIONS: { heading: string; items: NavItem[] }[] = [
  {
    heading: "Overview",
    items: [
      { key: "dashboard", label: "Dashboard", icon: LayoutDashboard, view: "dashboard" },
    ],
  },
  {
    heading: "Inventory",
    items: [
      { key: "motorcycles", label: "Motorcycles", icon: Bike, view: "motorcycles" },
      { key: "catalog", label: "Catalog", icon: Library, view: "catalog", roles: ["ADMIN"] },
      { key: "inventory", label: "Parts & Accessories", icon: Package, view: "inventory" },
      { key: "movements", label: "Stock Movements", icon: History, view: "movements" },
      { key: "purchases", label: "Purchases", icon: Truck, view: "purchases" },
      { key: "suppliers", label: "Suppliers", icon: Handshake, view: "suppliers" },
    ],
  },
  {
    heading: "Service",
    items: [
      { key: "jobcards", label: "Job Cards", icon: ClipboardList, view: "jobcards" },
    ],
  },
  {
    heading: "Sales",
    items: [
      { key: "pos", label: "New Sale (POS)", icon: ShoppingCart, view: "pos" },
      { key: "sales", label: "Sales History", icon: Receipt, view: "sales" },
      { key: "payments", label: "Payments", icon: Receipt, view: "payments" },
    ],
  },
  {
    heading: "Business",
    items: [
      { key: "customers", label: "Customers", icon: Users, view: "customers" },
      { key: "reports", label: "Reports", icon: BarChart3, view: "reports" },
      { key: "notifications", label: "Notifications", icon: Bell, view: "notifications" },
    ],
  },
  {
    heading: "Website Management",
    items: [
      { key: "website", label: "Website Overview", icon: Globe, view: "website" },
      { key: "website-motorcycles", label: "Motorcycle Listings", icon: Bike, view: "website-motorcycles" },
      { key: "website-products", label: "Parts on Website", icon: Package, view: "website-products" },
      { key: "website-inquiries", label: "Inquiries & Test Rides", icon: MessageSquare, view: "website-inquiries" },
      { key: "website-homepage", label: "Homepage & Banners", icon: LayoutTemplate, view: "website-homepage" },
      { key: "website-content", label: "Pages & Settings", icon: FileText, view: "website-content" },
      { key: "website-preview", label: "Preview Website", icon: MonitorPlay, view: "website-preview" },
    ],
  },
  {
    heading: "Administration",
    items: [
      { key: "users", label: "Staff & Users", icon: UserCog, view: "users" },
      { key: "settings", label: "Settings", icon: SettingsIcon, view: "settings" },
    ],
  },
];

export function Sidebar({
  collapsed,
  onToggle,
  mobileOpen,
  onMobileClose,
}: {
  collapsed: boolean;
  onToggle: () => void;
  mobileOpen: boolean;
  onMobileClose: () => void;
}) {
  const user = useAuth((s) => s.user);
  const { view, navigate } = useNav();
  if (!user) return null;

  const content = (
    <div className="flex flex-col h-full bg-[#171b22] text-slate-300">
      {/* Logo */}
      <div className="flex items-center gap-2.5 px-4 h-14 border-b border-slate-800 shrink-0">
        <div className="bg-orange-600 rounded p-1.5 shrink-0">
          <Bike className="h-4 w-4 text-white" />
        </div>
        {!collapsed && (
          <div className="min-w-0">
            <p className="text-sm font-bold text-white leading-tight truncate">Himalayan Auto Nexus</p>
            <p className="text-[10px] text-slate-500 truncate">Pokhara, Nepal</p>
          </div>
        )}
      </div>

      {/* Nav */}
      <nav className="flex-1 overflow-y-auto py-3 px-2 space-y-4" aria-label="Main navigation">
        {NAV_SECTIONS.map((section) => {
          const items = section.items.filter(
            (item) => !item.roles || item.roles.includes(user.role),
          );
          return (
            <div key={section.heading}>
              {!collapsed && (
                <p className="px-2 pb-1 text-[10px] font-semibold uppercase tracking-wider text-slate-600">
                  {section.heading}
                </p>
              )}
              <div className="space-y-0.5">
                {items.map((item) => {
                  const active = view === item.view || (view === "dashboard" && item.view === "dashboard");
                  const isDetail = ["product-details", "motorcycle-details", "customer-details", "jobcard-details", "purchase-details", "invoice-details"].includes(view);
                  const isActive = active || (isDetail && false);
                  return (
                    <button
                      key={item.key}
                      onClick={() => {
                        navigate(item.view);
                        onMobileClose();
                      }}
                      title={collapsed ? item.label : undefined}
                      className={cn(
                        "w-full flex items-center gap-2.5 rounded px-2 py-1.5 text-xs font-medium transition-colors",
                        isActive
                          ? "bg-orange-600 text-white"
                          : "text-slate-400 hover:bg-slate-800 hover:text-slate-200"
                      )}
                      aria-current={isActive ? "page" : undefined}
                    >
                      <item.icon className="h-4 w-4 shrink-0" />
                      {!collapsed && <span className="truncate">{item.label}</span>}
                    </button>
                  );
                })}
              </div>
            </div>
          );
        })}
      </nav>

      {/* Footer */}
      <div className="border-t border-slate-800 p-3 shrink-0">
        {!collapsed && (
          <div className="text-[10px] text-slate-600 leading-relaxed">
            <Warehouse className="h-3 w-3 inline mr-1" />
            Himalayan Auto Nexus Management v1.0
            <br />
            Internal use only
          </div>
        )}
        <button
          onClick={onToggle}
          className={cn("mt-2 w-full text-[10px] text-slate-600 hover:text-slate-400 text-left", collapsed && "text-center")}
        >
          {collapsed ? "»" : "« Collapse sidebar"}
        </button>
      </div>
    </div>
  );

  return (
    <>
      {/* Desktop */}
      <aside className={cn("hidden md:block shrink-0 transition-all duration-150", collapsed ? "w-14" : "w-52")}>
        <div className="h-full">{content}</div>
      </aside>
      {/* Mobile drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 md:hidden">
          <div className="absolute inset-0 bg-black/50" onClick={onMobileClose} />
          <div className="absolute left-0 top-0 h-full w-56 shadow-xl">{content}</div>
        </div>
      )}
    </>
  );
}
