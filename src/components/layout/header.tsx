"use client";

import { useState, useEffect, useRef } from "react";
import { useQuery } from "@tanstack/react-query";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Bell, LogOut, Menu, Search, User, Bike, Wrench, Package, ClipboardList, Receipt, Users } from "lucide-react";
import { useAuth, useNav } from "@/lib/store";
import { api, qs } from "@/lib/api";
import { authApi } from "@/lib/api/auth";
import { timeAgo } from "@/lib/format";
import type { AppNotification } from "@/lib/types";
import { cn } from "@/lib/utils";
import { toast } from "sonner";

function roleLabel(role: string, roles?: string[]) {
  if (roles?.includes("MANAGER")) return "Manager";
  if (role === "ADMIN") return "Administrator";
  if (role === "SERVICE") return "Service Staff";
  if (role === "SALES") return "Sales Staff";
  return "Unknown role";
}

export function Header({ onMobileMenu }: { onMobileMenu: () => void }) {
  const user = useAuth((s) => s.user);
  const navigate = useNav((s) => s.navigate);
  const [searchOpen, setSearchOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<{ type: string; id: string; title: string; subtitle: string }[]>([]);
  const [notifOpen, setNotifOpen] = useState(false);
  const searchRef = useRef<HTMLDivElement>(null);

  const notifQuery = useQuery({
    queryKey: ["notifications"],
    queryFn: () => api.get<{ items: AppNotification[]; unread: number }>("/api/notifications"),
    enabled: !!user,
    refetchInterval: 60_000,
  });

  useEffect(() => {
    if (query.trim().length < 2) {
      return;
    }
    const t = setTimeout(async () => {
      try {
        const res = await api.get<{ results: typeof results }>(`/api/search${qs({ q: query.trim() })}`);
        setResults(res.results);
      } catch {
        setResults([]);
      }
    }, 250);
    return () => clearTimeout(t);
  }, [query]);

  const showResults = query.trim().length >= 2 && searchOpen;

  if (!user) return null;

  async function handleLogout() {
    try {
      await authApi.logout();
    } catch {
      toast.error("You were signed out locally, but the backend could not confirm logout.");
    }
  }

  const unread = notifQuery.data?.unread ?? 0;

  function goResult(r: { type: string; id: string }) {
    setSearchOpen(false);
    setQuery("");
    switch (r.type) {
      case "customer":
        navigate("customer-details", { id: r.id });
        break;
      case "motorcycle":
        navigate("motorcycle-details", { id: r.id });
        break;
      case "product":
        navigate("product-details", { id: r.id });
        break;
      case "jobcard":
        navigate("jobcard-details", { id: r.id });
        break;
      case "sale":
        navigate("invoice-details", { id: r.id });
        break;
    }
  }

  const iconFor = (type: string) =>
    type === "customer" ? Users : type === "motorcycle" ? Bike : type === "product" ? Package : type === "jobcard" ? ClipboardList : Receipt;

  return (
    <header className="shrink-0 z-40 h-14 bg-white border-b flex items-center gap-3 px-4 no-print">
      <Button variant="ghost" size="icon" className="h-8 w-8 md:hidden" onClick={onMobileMenu} aria-label="Open menu">
        <Menu className="h-4 w-4" />
      </Button>

      {/* Global search */}
      <div ref={searchRef} className="relative flex-1 max-w-md">
        <Search className="absolute left-2.5 top-2.5 h-3.5 w-3.5 text-muted-foreground" />
        <Input
          value={query}
          onChange={(e) => {
            setQuery(e.target.value);
            setSearchOpen(true);
          }}
          onFocus={() => setSearchOpen(true)}
          onBlur={() => setTimeout(() => setSearchOpen(false), 150)}
          placeholder="Search customers, chassis no, job cards, invoices..."
          className="pl-8 h-8 text-sm bg-slate-50 border-slate-200"
        />
        {showResults && results.length > 0 && (
          <div className="absolute top-full left-0 right-0 mt-1 bg-white border rounded-md shadow-lg z-50 max-h-80 overflow-y-auto">
            {results.map((r) => {
              const Icon = iconFor(r.type);
              return (
                <button
                  key={r.type + r.id}
                  className="w-full text-left px-3 py-2 hover:bg-slate-50 flex items-center gap-2.5 border-b last:border-0"
                  onMouseDown={() => goResult(r)}
                >
                  <Icon className="h-3.5 w-3.5 text-muted-foreground shrink-0" />
                  <span className="min-w-0">
                    <span className="block text-xs font-medium text-slate-800 truncate">{r.title}</span>
                    <span className="block text-[10px] text-muted-foreground truncate">{r.subtitle}</span>
                  </span>
                  <Badge variant="outline" className="ml-auto text-[9px] shrink-0 uppercase">
                    {r.type}
                  </Badge>
                </button>
              );
            })}
          </div>
        )}
      </div>

      <div className="ml-auto flex items-center gap-1.5">
        {/* Notifications */}
        <Popover open={notifOpen} onOpenChange={setNotifOpen}>
          <PopoverTrigger asChild>
            <Button variant="ghost" size="icon" className="h-8 w-8 relative" aria-label="Notifications">
              <Bell className="h-4 w-4" />
              {unread > 0 && (
                <span className="absolute -top-0.5 -right-0.5 bg-red-600 text-white text-[9px] rounded-full min-w-[15px] h-[15px] flex items-center justify-center px-1 font-semibold">
                  {unread > 9 ? "9+" : unread}
                </span>
              )}
            </Button>
          </PopoverTrigger>
          <PopoverContent align="end" className="w-80 p-0">
            <div className="flex items-center justify-between px-3 py-2 border-b">
              <p className="text-xs font-semibold">Notifications</p>
              <button
                className="text-[10px] text-orange-600 hover:underline"
                onClick={async () => {
                  await api.patch("/api/notifications", { markAll: true });
                  notifQuery.refetch();
                }}
              >
                Mark all read
              </button>
            </div>
            <div className="max-h-72 overflow-y-auto">
              {(notifQuery.data?.items ?? []).length === 0 ? (
                <p className="text-xs text-muted-foreground text-center py-6">No notifications</p>
              ) : (
                (notifQuery.data?.items ?? []).slice(0, 15).map((n) => (
                  <div
                    key={n.id}
                    className={cn("px-3 py-2 border-b last:border-0", !n.read && "bg-orange-50/60")}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <p className="text-xs font-medium text-slate-800 leading-snug">{n.title}</p>
                      {!n.read && <span className="h-1.5 w-1.5 rounded-full bg-orange-600 mt-1 shrink-0" />}
                    </div>
                    <p className="text-[11px] text-muted-foreground mt-0.5 leading-snug">{n.message}</p>
                    <p className="text-[10px] text-slate-400 mt-1">{timeAgo(n.createdAt)}</p>
                  </div>
                ))
              )}
            </div>
            <div className="border-t p-1.5">
              <Button
                variant="ghost"
                size="sm"
                className="w-full h-7 text-xs"
                onClick={() => {
                  setNotifOpen(false);
                  navigate("notifications");
                }}
              >
                View all notifications
              </Button>
            </div>
          </PopoverContent>
        </Popover>

        {/* Profile */}
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <button className="flex items-center gap-2 rounded px-2 py-1 hover:bg-slate-100" aria-label="Profile menu">
              <div className="h-7 w-7 rounded-full bg-orange-600 text-white flex items-center justify-center text-xs font-semibold shrink-0">
                {user.name.split(" ").map((n) => n[0]).slice(0, 2).join("")}
              </div>
              <div className="hidden sm:block text-left">
                <p className="text-xs font-medium leading-tight">{user.name}</p>
                <p className="text-[10px] text-muted-foreground leading-tight">{roleLabel(user.role, user.roles)}</p>
              </div>
            </button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-48">
            <DropdownMenuLabel className="text-xs">
              {user.name}
              <span className="block text-[10px] font-normal text-muted-foreground">{user.email}</span>
            </DropdownMenuLabel>
            <DropdownMenuSeparator />
            <DropdownMenuItem className="text-xs" disabled>
              <User className="mr-2 h-3.5 w-3.5" /> Signed in as {roleLabel(user.role, user.roles)}
            </DropdownMenuItem>
            <DropdownMenuSeparator />
            <DropdownMenuItem className="text-xs text-red-600" onClick={() => void handleLogout()}>
              <LogOut className="mr-2 h-3.5 w-3.5" /> Logout
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
    </header>
  );
}
