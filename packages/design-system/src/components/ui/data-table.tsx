"use client";

import {
  ArrowDownIcon,
  ArrowUpDownIcon,
  ArrowUpIcon,
  ChevronLeftIcon,
  ChevronRightIcon,
} from "lucide-react";
import { useMemo, useState, type ReactNode } from "react";

import { cn } from "../../lib/utils.ts";
import { Button } from "./button.tsx";
import { Input } from "./input.tsx";
import {
  Table,
  TableBody,
  TableCaption,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "./table.tsx";

/** Sort direction applied to a data table column. */
export type DataTableSortDirection = "asc" | "desc";

/** Current sort state of a data table. */
export interface DataTableSort {
  columnId: string;
  direction: DataTableSortDirection;
}

/** Column definition for `DataTable`. */
export interface DataTableColumn<T> {
  /** Stable column identifier. */
  id: string;
  /** Header text. */
  header: string;
  /** Renders the cell content for a row. */
  cell: (row: T) => ReactNode;
  /** Value used to sort the column; columns with a sort value are sortable. */
  sortValue?: (row: T) => string | number | boolean | null | undefined;
  /** Text used for filtering; defaults to the string form of `sortValue` when present. */
  filterValue?: (row: T) => string;
  /** Horizontal alignment for header and cells. */
  align?: "left" | "center" | "right";
  /** Extra classes applied to body cells. */
  className?: string;
}

/** Props for `DataTable`. */
export interface DataTableProps<T> {
  /** Column definitions in render order. */
  columns: ReadonlyArray<DataTableColumn<T>>;
  /** Rows to display. */
  data: ReadonlyArray<T>;
  /** Returns a stable key for each row. */
  getRowKey: (row: T, index: number) => string;
  /** Rows shown per page. Defaults to 10. */
  pageSize?: number;
  /** Initial sort configuration. */
  initialSort?: DataTableSort;
  /** Accessible label and placeholder for the filter input. Defaults to `Filter table`. */
  filterLabel?: string;
  /** Message shown when there are no rows to display. */
  emptyMessage?: string;
  /** Optional table caption. */
  caption?: string;
  /** Classes applied to the wrapper. */
  className?: string;
}

function compareValues(
  left: string | number | boolean | null | undefined,
  right: string | number | boolean | null | undefined,
): number {
  if (left === right) {
    return 0;
  }
  if (left === null || left === undefined) {
    return 1;
  }
  if (right === null || right === undefined) {
    return -1;
  }
  if (typeof left === "number" && typeof right === "number") {
    return left - right;
  }
  if (typeof left === "boolean" && typeof right === "boolean") {
    return Number(left) - Number(right);
  }
  return String(left).localeCompare(String(right), undefined, { numeric: true });
}

const alignmentClass: Record<NonNullable<DataTableColumn<unknown>["align"]>, string> = {
  left: "",
  center: "text-center",
  right: "text-right",
};

/**
 * Sortable, filterable, paginated data table built on the design system's `Table` primitives.
 * Filtering searches every column that defines `filterValue` or `sortValue`; sorting cycles
 * ascending and descending on columns that define `sortValue`.
 */
export function DataTable<T>({
  columns,
  data,
  getRowKey,
  pageSize = 10,
  initialSort,
  filterLabel = "Filter table",
  emptyMessage = "No results.",
  caption,
  className,
}: DataTableProps<T>) {
  const [filter, setFilter] = useState("");
  const [sort, setSort] = useState<DataTableSort | undefined>(initialSort);
  const [page, setPage] = useState(1);

  const filteredRows = useMemo(() => {
    const query = filter.trim().toLowerCase();
    if (query === "") {
      return [...data];
    }
    return data.filter((row) =>
      columns.some((column) => {
        const value =
          column.filterValue !== undefined
            ? column.filterValue(row)
            : column.sortValue !== undefined
              ? column.sortValue(row)
              : undefined;
        return value !== undefined && String(value).toLowerCase().includes(query);
      }),
    );
  }, [columns, data, filter]);

  const sortedRows = useMemo(() => {
    if (!sort) {
      return filteredRows;
    }
    const column = columns.find((candidate) => candidate.id === sort.columnId);
    const sortValue = column?.sortValue;
    if (!sortValue) {
      return filteredRows;
    }
    const direction = sort.direction === "asc" ? 1 : -1;
    return [...filteredRows].sort((left, right) => {
      const comparison = compareValues(sortValue(left), sortValue(right));
      if (comparison === 0) {
        return 0;
      }
      return direction * comparison;
    });
  }, [columns, filteredRows, sort]);

  const size = Math.max(1, pageSize);
  const pageCount = Math.max(1, Math.ceil(sortedRows.length / size));
  const currentPage = Math.min(page, pageCount);
  const startIndex = (currentPage - 1) * size;
  const pageRows = sortedRows.slice(startIndex, startIndex + size);

  function toggleSort(columnId: string) {
    setSort((current) => {
      if (current?.columnId === columnId) {
        return { columnId, direction: current.direction === "asc" ? "desc" : "asc" };
      }
      return { columnId, direction: "asc" };
    });
    setPage(1);
  }

  function updateFilter(next: string) {
    setFilter(next);
    setPage(1);
  }

  const rangeStart = sortedRows.length === 0 ? 0 : startIndex + 1;
  const rangeEnd = Math.min(startIndex + size, sortedRows.length);

  return (
    <div data-slot="data-table" className={cn("space-y-3", className)}>
      <div className="flex items-center justify-between gap-2">
        <Input
          type="search"
          aria-label={filterLabel}
          placeholder={filterLabel}
          value={filter}
          onChange={(event) => updateFilter(event.target.value)}
          className="max-w-xs"
        />
      </div>
      <Table>
        {caption ? <TableCaption>{caption}</TableCaption> : null}
        <TableHeader>
          <TableRow>
            {columns.map((column) => {
              const activeSort = sort?.columnId === column.id ? sort : undefined;
              const sortable = column.sortValue !== undefined;
              const alignment = alignmentClass[column.align ?? "left"];
              return (
                <TableHead
                  key={column.id}
                  aria-sort={
                    activeSort
                      ? activeSort.direction === "asc"
                        ? "ascending"
                        : "descending"
                      : sortable
                        ? "none"
                        : undefined
                  }
                  className={alignment}
                >
                  {sortable ? (
                    <button
                      type="button"
                      className={cn(
                        "inline-flex items-center gap-1 transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/50",
                        alignment === "text-right" && "w-full justify-end",
                        alignment === "text-center" && "w-full justify-center",
                      )}
                      onClick={() => toggleSort(column.id)}
                    >
                      {column.header}
                      {activeSort ? (
                        activeSort.direction === "asc" ? (
                          <ArrowUpIcon className="size-3.5" aria-hidden="true" />
                        ) : (
                          <ArrowDownIcon className="size-3.5" aria-hidden="true" />
                        )
                      ) : (
                        <ArrowUpDownIcon
                          className="size-3.5 text-muted-foreground"
                          aria-hidden="true"
                        />
                      )}
                    </button>
                  ) : (
                    column.header
                  )}
                </TableHead>
              );
            })}
          </TableRow>
        </TableHeader>
        <TableBody>
          {pageRows.length === 0 ? (
            <TableRow>
              <TableCell
                colSpan={columns.length}
                className="h-24 text-center text-muted-foreground"
              >
                {emptyMessage}
              </TableCell>
            </TableRow>
          ) : (
            pageRows.map((row, rowIndex) => (
              <TableRow key={getRowKey(row, startIndex + rowIndex)}>
                {columns.map((column) => (
                  <TableCell
                    key={column.id}
                    className={cn(alignmentClass[column.align ?? "left"], column.className)}
                  >
                    {column.cell(row)}
                  </TableCell>
                ))}
              </TableRow>
            ))
          )}
        </TableBody>
      </Table>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm text-muted-foreground">
          {sortedRows.length === 0
            ? "0 rows"
            : `${rangeStart}–${rangeEnd} of ${sortedRows.length} rows`}
        </p>
        <div className="flex items-center gap-2">
          <span className="text-sm text-muted-foreground">
            Page {currentPage} of {pageCount}
          </span>
          <Button
            type="button"
            variant="outline"
            size="sm"
            aria-label="Previous page"
            disabled={currentPage <= 1}
            onClick={() => setPage((current) => Math.max(1, current - 1))}
          >
            <ChevronLeftIcon aria-hidden="true" />
            Previous
          </Button>
          <Button
            type="button"
            variant="outline"
            size="sm"
            aria-label="Next page"
            disabled={currentPage >= pageCount}
            onClick={() => setPage((current) => Math.min(pageCount, current + 1))}
          >
            Next
            <ChevronRightIcon aria-hidden="true" />
          </Button>
        </div>
      </div>
    </div>
  );
}
