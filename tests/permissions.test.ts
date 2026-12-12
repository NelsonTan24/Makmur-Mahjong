import { describe, expect, it } from "vitest";
import { can, getDefaultRoute } from "@/lib/auth/permissions";

describe("RBAC Permission Matrix", () => {
  it("grants OWNER full access including Buku Kas, Users, and Settings", () => {
    expect(can("OWNER", "cashbook:read")).toBe(true);
    expect(can("OWNER", "cashbook:write")).toBe(true);
    expect(can("OWNER", "user:manage")).toBe(true);
    expect(can("OWNER", "settings:manage")).toBe(true);
    expect(can("OWNER", "transaction:void")).toBe(true);
  });

  it("restricts CASHIER from Buku Kas, User Management, Settings, and Void/Discount", () => {
    expect(can("CASHIER", "dashboard:read")).toBe(true);
    expect(can("CASHIER", "reservation:write")).toBe(true);
    expect(can("CASHIER", "transaction:pay")).toBe(true);
    expect(can("CASHIER", "customer:write")).toBe(true);

    expect(can("CASHIER", "cashbook:read")).toBe(false);
    expect(can("CASHIER", "user:manage")).toBe(false);
    expect(can("CASHIER", "settings:manage")).toBe(false);
    expect(can("CASHIER", "transaction:discount")).toBe(false);
    expect(can("CASHIER", "transaction:void")).toBe(false);
    expect(can("CASHIER", "customer:delete")).toBe(false);
  });

  it("restricts GAME_MASTER to floor table visibility and maintenance toggle only", () => {
    expect(can("GAME_MASTER", "dashboard:read")).toBe(true);
    expect(can("GAME_MASTER", "table:status")).toBe(true);
    expect(can("GAME_MASTER", "transaction:read")).toBe(false);
    expect(can("GAME_MASTER", "cashbook:read")).toBe(false);
    expect(can("GAME_MASTER", "reservation:write")).toBe(false);
  });

  it("allows MANAGER reporting, discount, and void without user/settings access", () => {
    expect(can("MANAGER", "report:read")).toBe(true);
    expect(can("MANAGER", "transaction:discount")).toBe(true);
    expect(can("MANAGER", "transaction:void")).toBe(true);
    expect(can("MANAGER", "user:manage")).toBe(false);
    expect(can("MANAGER", "settings:manage")).toBe(false);
  });

  it("isolates CUSTOMER to customer_portal permissions only and routes to /booking", () => {
    expect(can("CUSTOMER", "customer_portal:read")).toBe(true);
    expect(can("CUSTOMER", "customer_portal:book")).toBe(true);
    expect(can("CUSTOMER", "dashboard:read")).toBe(false);
    expect(can("CUSTOMER", "reservation:read")).toBe(false);
    expect(can("CUSTOMER", "transaction:read")).toBe(false);
    expect(can("CUSTOMER", "cashbook:read")).toBe(false);
    expect(can("CUSTOMER", "customer:read")).toBe(false);
    expect(can("CUSTOMER", "user:manage")).toBe(false);
    expect(getDefaultRoute("CUSTOMER")).toBe("/booking");
    expect(getDefaultRoute("CASHIER")).toBe("/dashboard");
  });
});
