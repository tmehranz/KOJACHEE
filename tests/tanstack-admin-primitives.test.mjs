import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const pkg = JSON.parse(await readFile(new URL("../package.json", import.meta.url), "utf8"));
const main = await readFile(new URL("../src/main.tsx", import.meta.url), "utf8");
const queryClient = await readFile(new URL("../src/lib/query-client.ts", import.meta.url), "utf8");
const dataTable = await readFile(new URL("../src/components/ui/DataTable.tsx", import.meta.url), "utf8");
const marketplace = await readFile(new URL("../src/components/AdminMarketplace.tsx", import.meta.url), "utf8");
const dialog = await readFile(new URL("../src/components/ui/Dialog.tsx", import.meta.url), "utf8");
const styles = await readFile(new URL("../src/styles-ui-primitives.css", import.meta.url), "utf8");

test("TanStack Query and Table are explicit runtime dependencies", () => {
  assert.match(pkg.dependencies["@tanstack/react-query"], /^\^5\./);
  assert.match(pkg.dependencies["@tanstack/react-table"], /^\^8\./);
  assert.match(main, /QueryClientProvider/);
  assert.match(main, /queryClient/);
  assert.match(queryClient, /staleTime:\s*30_000/);
});

test("marketplace seller and product review grids use TanStack Query and Table", () => {
  assert.match(marketplace, /useQuery/);
  assert.match(marketplace, /adminQueryKeys\.marketplace\.sellers/);
  assert.match(marketplace, /<DataTable columns=\{sellerColumns\} data=\{sellers\}/);
  assert.match(marketplace, /<DataTable columns=\{productColumns\} data=\{pendingRows\}/);
  assert.match(dataTable, /useReactTable/);
  assert.match(dataTable, /getSortedRowModel/);
  assert.match(dataTable, /getFilteredRowModel/);
  assert.match(dataTable, /getPaginationRowModel/);
});

test("accessible dialog primitive uses Radix portal, overlay, content and close semantics", () => {
  assert.match(pkg.dependencies["@radix-ui/react-dialog"], /1\./);
  assert.match(dialog, /DialogPrimitive\.Portal/);
  assert.match(dialog, /DialogPrimitive\.Overlay/);
  assert.match(dialog, /DialogPrimitive\.Content/);
  assert.match(dialog, /DialogPrimitive\.Close/);
});

test("shadcn-compatible primitives retain KOJACHEE's CSS token system without Tailwind reset", () => {
  assert.match(pkg.dependencies["class-variance-authority"], /0\./);
  assert.match(pkg.dependencies["clsx"], /2\./);
  assert.match(pkg.dependencies["tailwind-merge"], /3\./);
  assert.match(styles, /--ui-surface:\s*#fffaf1/);
  assert.match(styles, /--ui-primary:\s*#285b43/);
  assert.doesNotMatch(styles, /@tailwind\s+base|@import\s+["']tailwindcss/);
});

test("marketplace destructive seller actions require an accessible confirmation dialog", () => {
  assert.match(marketplace, /<Dialog open=\{Boolean\(sellerAction\)\}/);
  assert.match(marketplace, /DialogTitle/);
  assert.match(marketplace, /DialogDescription/);
  assert.match(marketplace, /setSellerAction\(\{id:seller\.id,status:"rejected"/);
  assert.match(marketplace, /setSellerAction\(\{id:seller\.id,status:"suspended"/);
});
