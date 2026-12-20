import { useState } from "react";
import {
  flexRender,
  getCoreRowModel,
  getFilteredRowModel,
  getPaginationRowModel,
  getSortedRowModel,
  useReactTable,
  type ColumnDef,
  type SortingState,
} from "@tanstack/react-table";
import { ArrowDown, ArrowUp, ArrowUpDown, ChevronLeft, ChevronRight, Search } from "lucide-react";

type DataTableProps<TData> = {
  columns: ColumnDef<TData, unknown>[];
  data: TData[];
  emptyLabel?: string;
  searchPlaceholder?: string;
  pageSize?: number;
  getRowId?: (row: TData, index: number) => string;
};

export function DataTable<TData>({
  columns,
  data,
  emptyLabel = "موردی برای نمایش وجود ندارد.",
  searchPlaceholder = "جست‌وجو در جدول…",
  pageSize = 10,
  getRowId,
}: DataTableProps<TData>) {
  const [globalFilter, setGlobalFilter] = useState("");
  const [sorting, setSorting] = useState<SortingState>([]);
  const table = useReactTable({
    data,
    columns,
    state: { globalFilter, sorting },
    onGlobalFilterChange: setGlobalFilter,
    onSortingChange: setSorting,
    getRowId,
    globalFilterFn: "includesString",
    getCoreRowModel: getCoreRowModel(),
    getFilteredRowModel: getFilteredRowModel(),
    getSortedRowModel: getSortedRowModel(),
    getPaginationRowModel: getPaginationRowModel(),
    initialState: { pagination: { pageSize } },
  });

  const pageCount = table.getPageCount();
  const currentPage = table.getState().pagination.pageIndex + 1;
  const rowCount = table.getFilteredRowModel().rows.length;

  return (
    <div className="ui-data-table" dir="rtl">
      <label className="ui-data-table-search">
        <Search size={16} aria-hidden="true" />
        <input
          value={globalFilter}
          onChange={(event) => setGlobalFilter(event.target.value)}
          placeholder={searchPlaceholder}
          aria-label={searchPlaceholder}
        />
      </label>
      <div className="ui-data-table-scroll">
        <table>
          <thead>
            {table.getHeaderGroups().map((group) => (
              <tr key={group.id}>
                {group.headers.map((header) => (
                  <th key={header.id} scope="col">
                    {header.isPlaceholder ? null : (
                      <button
                        type="button"
                        className="ui-data-table-sort"
                        onClick={header.column.getCanSort() ? header.column.getToggleSortingHandler() : undefined}
                        disabled={!header.column.getCanSort()}
                      >
                        {flexRender(header.column.columnDef.header, header.getContext())}
                        {header.column.getIsSorted() === "asc" ? <ArrowUp size={13} /> :
                          header.column.getIsSorted() === "desc" ? <ArrowDown size={13} /> :
                            header.column.getCanSort() ? <ArrowUpDown size={13} /> : null}
                      </button>
                    )}
                  </th>
                ))}
              </tr>
            ))}
          </thead>
          <tbody>
            {table.getRowModel().rows.length === 0 ? (
              <tr><td colSpan={Math.max(columns.length, 1)} className="ui-data-table-empty">{emptyLabel}</td></tr>
            ) : table.getRowModel().rows.map((row) => (
              <tr key={row.id}>
                {row.getVisibleCells().map((cell) => (
                  <td key={cell.id}>{flexRender(cell.column.columnDef.cell, cell.getContext())}</td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="ui-data-table-footer">
        <span>{rowCount.toLocaleString("fa-IR")} مورد · صفحه {currentPage.toLocaleString("fa-IR")} از {Math.max(pageCount, 1).toLocaleString("fa-IR")}</span>
        <div>
          <button type="button" onClick={() => table.previousPage()} disabled={!table.getCanPreviousPage()} aria-label="صفحه قبل"><ChevronRight size={16} /></button>
          <button type="button" onClick={() => table.nextPage()} disabled={!table.getCanNextPage()} aria-label="صفحه بعد"><ChevronLeft size={16} /></button>
        </div>
      </div>
    </div>
  );
}
