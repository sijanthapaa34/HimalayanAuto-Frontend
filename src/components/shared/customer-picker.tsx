"use client";

import { useState } from "react";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { api } from "@/lib/api";
import type { Customer } from "@/lib/types";
import {
  Search,
  UserPlus,
  User,
  Check,
  Loader2,
} from "lucide-react";
import { toast } from "sonner";

/**
 * Shared searchable customer selector with quick-create.
 * Used by POS and Job Card forms.
 */
export function CustomerPicker({
  value,
  onChange,
  allowWalkIn = false,
  allowCreate = true,
}: {
  value: Customer | null;
  onChange: (c: Customer | null) => void;
  allowWalkIn?: boolean;
  allowCreate?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<Customer[]>([]);
  const [loading, setLoading] = useState(false);
  const [creating, setCreating] = useState(false);
  const [showCreate, setShowCreate] = useState(false);
  const [newName, setNewName] = useState("");
  const [newPhone, setNewPhone] = useState("");

  type CustomerSearchResponse = {
  content?: Customer[];
  items?: Customer[];
  data?: {
    content?: Customer[];
    items?: Customer[];
  };
};

async function search(q: string) {
  setQuery(q);
  setLoading(true);

  try {
    const res = await api.get<CustomerSearchResponse>(
      `/api/customers?search=${encodeURIComponent(q)}&size=8`
    );

    const customers =
      res.data?.content ??
      res.content ??
      res.data?.items ??
      res.items ??
      [];

    setResults(Array.isArray(customers) ? customers : []);
  } catch (error) {
    console.error("Customer search failed:", error);
    setResults([]);
  } finally {
    setLoading(false);
  }
}

  async function quickCreate() {
    if (!newName.trim() || !newPhone.trim()) {
      toast.error("Name and phone are required");
      return;
    }

    setCreating(true);

    try {
      const res = await api.post<{ customer: Customer }>(
        "/api/customers",
        {
          name: newName.trim(),
          phone: newPhone.trim(),
        }
      );

      onChange(res.customer);
      setOpen(false);
      setShowCreate(false);
      setNewName("");
      setNewPhone("");

      toast.success(`Customer "${res.customer.name}" created`);
    } catch (e) {
      toast.error(
        e instanceof Error
          ? e.message
          : "Failed to create customer"
      );
    } finally {
      setCreating(false);
    }
  }

  return (
    <Popover
      open={open}
      onOpenChange={(o) => {
        setOpen(o);

        if (o) {
          search("");
          setShowCreate(false);
        }
      }}
    >
      <PopoverTrigger asChild>
        <Button
          variant="outline"
          role="combobox"
          className="w-full justify-between h-9 font-normal"
        >
          {value ? (
            <span className="flex items-center gap-2 truncate">
              <User className="h-3.5 w-3.5 text-muted-foreground" />
              <span className="truncate">{value.name}</span>
              <span className="text-xs text-muted-foreground">
                {value.phone}
              </span>
            </span>
          ) : allowWalkIn ? (
            <span className="text-muted-foreground">
              Walk-in / select customer
            </span>
          ) : (
            <span className="text-muted-foreground">
              Select customer...
            </span>
          )}

          <Search className="ml-2 h-3.5 w-3.5 shrink-0 opacity-50" />
        </Button>
      </PopoverTrigger>

      <PopoverContent className="w-80 p-0" align="start">
        {showCreate ? (
          // CREATE CUSTOMER MODE
          <div className="p-3 space-y-2">
            <div className="space-y-1">
              <Label className="text-xs">Full name *</Label>
              <Input
                autoFocus
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                className="h-8 text-sm"
                placeholder="e.g. Rajesh Karki"
              />
            </div>

            <div className="space-y-1">
              <Label className="text-xs">Phone (+977) *</Label>
              <Input
                value={newPhone}
                onChange={(e) => setNewPhone(e.target.value)}
                className="h-8 text-sm"
                placeholder="98XXXXXXXX"
              />
            </div>

            <div className="flex gap-2 pt-1">
              <Button
                size="sm"
                className="h-7 text-xs flex-1"
                onClick={() => void quickCreate()}
                disabled={creating}
              >
                {creating && (
                  <Loader2 className="h-3 w-3 mr-1 animate-spin" />
                )}
                Create & Select
              </Button>

              <Button
                size="sm"
                variant="outline"
                className="h-7 text-xs"
                onClick={() => setShowCreate(false)}
                disabled={creating}
              >
                Back
              </Button>
            </div>
          </div>
        ) : (
          // CUSTOMER SEARCH MODE
          <>
            <div className="p-2 border-b">
              <Input
                autoFocus
                value={query}
                onChange={(e) => void search(e.target.value)}
                placeholder="Search name or phone..."
                className="h-8 text-sm"
              />
            </div>

            <div className="max-h-56 overflow-y-auto">
              {loading ? (
                <div className="flex items-center justify-center py-6 text-xs text-muted-foreground">
                  <Loader2 className="h-4 w-4 animate-spin mr-2" />
                  Searching...
                </div>
              ) : (
                <>
                  {allowWalkIn && (
                    <button
                      className="w-full text-left px-3 py-2 text-sm hover:bg-slate-50 border-b flex items-center justify-between"
                      onClick={() => {
                        onChange(null);
                        setOpen(false);
                      }}
                    >
                      <span>Walk-in customer (no record)</span>
                      {!value && (
                        <Check className="h-3.5 w-3.5" />
                      )}
                    </button>
                  )}

                  {results.length === 0 ? (
                    <p className="text-xs text-muted-foreground text-center py-4">
                      No customers found
                    </p>
                  ) : (
                    results.map((c) => (
                      <button
                        key={c.id}
                        className="w-full text-left px-3 py-2 text-sm hover:bg-slate-50 flex items-center justify-between"
                        onClick={() => {
                          onChange(c);
                          setOpen(false);
                        }}
                      >
                        <span className="truncate">
                          {c.name}{" "}
                          <span className="text-xs text-muted-foreground">
                            · {c.phone}
                          </span>
                        </span>

                        {value?.id === c.id && (
                          <Check className="h-3.5 w-3.5 shrink-0 text-emerald-600" />
                        )}
                      </button>
                    ))
                  )}

                  {allowCreate && (
                    <button
                      className="w-full text-left px-3 py-2 text-sm text-orange-600 hover:bg-orange-50 border-t flex items-center gap-2"
                      onClick={() => {
                        setNewName(
                          query && results.length === 0 ? query : ""
                        );
                        setNewPhone("");
                        setShowCreate(true);
                      }}
                    >
                      <UserPlus className="h-3.5 w-3.5" />
                      Create new customer
                    </button>
                  )}
                </>
              )}
            </div>
          </>
        )}
      </PopoverContent>
    </Popover>
  );
}
