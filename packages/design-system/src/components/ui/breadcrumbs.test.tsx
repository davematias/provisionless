import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, expect, it } from "vitest";

import {
  Breadcrumb,
  BreadcrumbItem,
  BreadcrumbLink,
  BreadcrumbList,
  BreadcrumbPage,
  BreadcrumbSeparator,
} from "./breadcrumbs.tsx";

afterEach(cleanup);

it("renders a labeled breadcrumb trail with links and the current page", () => {
  const { container } = render(
    <Breadcrumb>
      <BreadcrumbList>
        <BreadcrumbItem>
          <BreadcrumbLink href="/content">Content</BreadcrumbLink>
        </BreadcrumbItem>
        <BreadcrumbSeparator />
        <BreadcrumbItem>
          <BreadcrumbLink href="/content/post">Post</BreadcrumbLink>
        </BreadcrumbItem>
        <BreadcrumbSeparator />
        <BreadcrumbItem>
          <BreadcrumbPage>Entries</BreadcrumbPage>
        </BreadcrumbItem>
      </BreadcrumbList>
    </Breadcrumb>,
  );

  expect(screen.getByRole("navigation", { name: "breadcrumb" })).toBeDefined();
  expect(screen.getByRole("link", { name: "Content" }).getAttribute("href")).toBe("/content");
  const current = screen.getByText("Entries");
  expect(current.getAttribute("aria-current")).toBe("page");
  expect(container.querySelectorAll('[data-slot="breadcrumb-separator"]')).toHaveLength(2);
});
