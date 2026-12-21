import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, expect, it } from "vitest";

import { DataTable, type DataTableColumn } from "./data-table.tsx";

afterEach(cleanup);

interface Person {
  id: string;
  name: string;
  role: string;
  age: number;
}

const columns: DataTableColumn<Person>[] = [
  { id: "name", header: "Name", cell: (person) => person.name, sortValue: (person) => person.name },
  {
    id: "role",
    header: "Role",
    cell: (person) => person.role,
    filterValue: (person) => person.role,
  },
  { id: "age", header: "Age", cell: (person) => person.age, sortValue: (person) => person.age },
];

const people: Person[] = [
  { id: "1", name: "Ada", role: "Admin", age: 36 },
  { id: "2", name: "Grace", role: "Member", age: 45 },
  { id: "3", name: "Linus", role: "Member", age: 30 },
  { id: "4", name: "Ken", role: "Admin", age: 50 },
  { id: "5", name: "Margaret", role: "Member", age: 40 },
];

function rowValues(): string[][] {
  return screen
    .getAllByRole("row")
    .slice(1)
    .map((row) =>
      within(row)
        .getAllByRole("cell")
        .map((cell) => cell.textContent ?? ""),
    );
}

function renderTable(pageSize = 10) {
  return render(
    <DataTable
      columns={columns}
      data={people}
      getRowKey={(person) => person.id}
      pageSize={pageSize}
      caption="Team members"
    />,
  );
}

it("sorts rows ascending and descending from sortable headers", () => {
  renderTable();

  const nameHeader = screen.getByRole("columnheader", { name: "Name" });
  expect(nameHeader.getAttribute("aria-sort")).toBe("none");
  expect(rowValues().map(([name]) => name)).toEqual(["Ada", "Grace", "Linus", "Ken", "Margaret"]);

  fireEvent.click(screen.getByRole("button", { name: "Name" }));
  expect(nameHeader.getAttribute("aria-sort")).toBe("ascending");
  expect(rowValues().map(([name]) => name)).toEqual(["Ada", "Grace", "Ken", "Linus", "Margaret"]);

  fireEvent.click(screen.getByRole("button", { name: "Name" }));
  expect(nameHeader.getAttribute("aria-sort")).toBe("descending");
  expect(rowValues().map(([name]) => name)).toEqual(["Margaret", "Linus", "Ken", "Grace", "Ada"]);
});

it("paginates rows and resets to the first page when filtering", () => {
  renderTable(2);

  expect(rowValues().map(([name]) => name)).toEqual(["Ada", "Grace"]);
  expect(screen.getByText("Page 1 of 3")).toBeDefined();
  expect(screen.getByText("1–2 of 5 rows")).toBeDefined();
  expect(
    (screen.getByRole("button", { name: "Previous page" }) as HTMLButtonElement).disabled,
  ).toBe(true);

  fireEvent.click(screen.getByRole("button", { name: "Next page" }));
  expect(rowValues().map(([name]) => name)).toEqual(["Linus", "Ken"]);
  expect(screen.getByText("Page 2 of 3")).toBeDefined();

  fireEvent.click(screen.getByRole("button", { name: "Next page" }));
  expect(rowValues().map(([name]) => name)).toEqual(["Margaret"]);
  expect(screen.getByText("Page 3 of 3")).toBeDefined();
  expect((screen.getByRole("button", { name: "Next page" }) as HTMLButtonElement).disabled).toBe(
    true,
  );

  fireEvent.change(screen.getByRole("searchbox", { name: "Filter table" }), {
    target: { value: "member" },
  });
  expect(rowValues().map(([name]) => name)).toEqual(["Grace", "Linus"]);
  expect(screen.getByText("Page 1 of 2")).toBeDefined();
  expect(screen.getByText("1–2 of 3 rows")).toBeDefined();

  fireEvent.click(screen.getByRole("button", { name: "Next page" }));
  expect(rowValues().map(([name]) => name)).toEqual(["Margaret"]);
  expect(screen.getByText("3–3 of 3 rows")).toBeDefined();
});

it("shows an empty state when no rows match", () => {
  renderTable();

  fireEvent.change(screen.getByRole("searchbox", { name: "Filter table" }), {
    target: { value: "nobody" },
  });

  expect(screen.getByText("No results.")).toBeDefined();
  expect(screen.getByText("0 rows")).toBeDefined();
  expect(screen.getByText("Page 1 of 1")).toBeDefined();
});
