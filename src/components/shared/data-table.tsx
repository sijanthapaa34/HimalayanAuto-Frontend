"use client";

import { useState, useMemo } from "react";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { ChevronLeft, ChevronRight, Search } from "lucide-react";
import { cn } from "@/lib/utils";

export interface Column<T> {
  key: string;
  header: React.ReactNode;
  render?: (row: T) => React.ReactNode;
  className?: string;
  /** include in the client-side search */
  searchable?: boolean;
  sortable?: boolean;
}

interface ServerPagination {
  page: number;
  pageSize: number;
  totalItems: number;
  onPageChange: (page: number) => void;
}

export function DataTable<T extends { id?: string }>({
  columns,
  rows,
  loading,
  searchable = false,
  searchPlaceholder = "Search...",
  pageSize = 12,
  emptyMessage = "No records found",
  emptyAction,
  toolbar,
  onRowClick,
  rowClassName,
  serverPagination,
  searchValue,
  onSearchChange,
}: {
  columns: Column<T>[];
  rows: T[];
  loading?: boolean;
  searchable?: boolean;
  searchPlaceholder?: string;
  pageSize?: number;
  emptyMessage?: string;
  emptyAction?: React.ReactNode;
  toolbar?: React.ReactNode;
  onRowClick?: (row: T) => void;
  rowClassName?: (row: T) => string;
  serverPagination?: ServerPagination;
  searchValue?: string;
  onSearchChange?: (value: string) => void;
}) {
  const [query, setQuery] = useState("");
  const [page, setPage] = useState(0);
  const activeQuery = searchValue ?? query;

  const filtered = useMemo(() => {
    if (!searchable || serverPagination || !activeQuery.trim()) return rows;
    const q = activeQuery.toLowerCase();
    return rows.filter((row) => {
      for (const col of columns) {
        if (col.searchable === false) continue;
        const raw = col.render ? null : (row as Record<string, unknown>)[col.key];
        let text: string | null = null;
        if (raw !== null && raw !== undefined && typeof raw !== "object") text = String(raw);
        if (text && text.toLowerCase().includes(q)) return true;
        // also allow render-provided plain text via key
        const v = (row as Record<string, unknown>)[`${col.key}Text`];
        if (typeof v === "string" && v.toLowerCase().includes(q)) return true;
      }
      return false;
    });
  }, [rows, activeQuery, columns, searchable, serverPagination]);

  const activePageSize = serverPagination?.pageSize ?? pageSize;
  const totalItems = serverPagination?.totalItems ?? filtered.length;
  const pageCount = Math.max(1, Math.ceil(totalItems / activePageSize));
  const activePage = serverPagination?.page ?? page;
  const safePage = Math.min(activePage, pageCount - 1);
  const pageRows = serverPagination
    ? rows
    : filtered.slice(safePage * activePageSize, safePage * activePageSize + activePageSize);

  return (
    <div className="space-y-2">
      {(searchable || toolbar) && (
        <div className="flex items-center justify-between gap-2 flex-wrap">
          {searchable ? (
            <div className="relative w-full sm:w-64">
              <Search className="absolute left-2.5 top-2.5 h-3.5 w-3.5 text-muted-foreground" />
              <Input
                value={activeQuery}
                onChange={(e) => {
                  if (onSearchChange) {
                    onSearchChange(e.target.value);
                  } else {
                    setQuery(e.target.value);
                    setPage(0);
                  }
                }}
                placeholder={searchPlaceholder}
                className="pl-8 h-8 text-sm bg-white"
              />
            </div>
          ) : (
            <div />
          )}
          {toolbar && <div className="flex items-center gap-2 flex-wrap">{toolbar}</div>}
        </div>
      )}

      <div className="rounded-md border bg-white overflow-x-auto">
        <Table>
          <TableHeader>
            <TableRow className="bg-slate-50/80 hover:bg-slate-50">
              {columns.map((c) => (
                <TableHead key={c.key} className={cn("h-9 text-xs font-semibold text-slate-600 whitespace-nowrap", c.className)}>
                  {c.header}
                </TableHead>
              ))}
            </TableRow>
          </TableHeader>
          <TableBody>
            {loading ? (
              Array.from({ length: 5 }).map((_, i) => (
                <TableRow key={i}>
                  {columns.map((c) => (
                    <TableCell key={c.key}>
                      <Skeleton className="h-4 w-full max-w-[120px]" />
                    </TableCell>
                  ))}
                </TableRow>
              ))
            ) : pageRows.length === 0 ? (
              <TableRow>
                <TableCell colSpan={columns.length} className="h-32 text-center">
                  <p className="text-sm text-muted-foreground">{emptyMessage}</p>
                  {emptyAction && <div className="mt-2 flex justify-center">{emptyAction}</div>}
                </TableCell>
              </TableRow>
            ) : (
              pageRows.map((row, i) => (
                <TableRow
                  key={(row.id ?? String(i)) + "-" + i}
                  className={cn(onRowClick && "cursor-pointer", rowClassName?.(row))}
                  onClick={onRowClick ? () => onRowClick(row) : undefined}
                >
                  {columns.map((c) => (
                    <TableCell key={c.key} className={cn("py-2 text-sm", c.className)}>
                      {c.render ? c.render(row) : String(((row as Record<string, unknown>)[c.key] ?? "—") as string)}
                    </TableCell>
                  ))}
                </TableRow>
              ))
            )}
          </TableBody>
        </Table>
      </div>

      {pageCount > 1 && (
        <div className="flex items-center justify-between text-xs text-muted-foreground">
          <span>
            Showing {safePage * activePageSize + 1}–{Math.min((safePage + 1) * activePageSize, totalItems)} of {totalItems}
          </span>
          <div className="flex items-center gap-1">
            <Button
              variant="outline"
              size="icon"
              className="h-7 w-7"
              disabled={safePage === 0}
              onClick={() => serverPagination ? serverPagination.onPageChange(safePage - 1) : setPage(safePage - 1)}
            >
              <ChevronLeft className="h-3.5 w-3.5" />
            </Button>
            <span className="px-2">
              Page {safePage + 1} / {pageCount}
            </span>
            <Button
              variant="outline"
              size="icon"
              className="h-7 w-7"
              disabled={safePage >= pageCount - 1}
              onClick={() => serverPagination ? serverPagination.onPageChange(safePage + 1) : setPage(safePage + 1)}
            >
              <ChevronRight className="h-3.5 w-3.5" />
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}
