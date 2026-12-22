import { describe, expect, it } from "vitest";
import {
  calculateWalletBalance,
  canCreateExpense,
  isValidDate,
  parseAmount,
  parseMonth,
  normalizeEmail,
  isValidPassword,
  calculateAvailableProfit,
} from "./finance-validation";

describe("finance validation", () => {
  it("accepts valid positive amounts with at most two decimals", () => {
    expect(parseAmount("100")).toBe(100);
    expect(parseAmount("100.50")).toBe(100.5);
  });

  it("rejects invalid, negative, zero and excessive-decimal amounts", () => {
    expect(parseAmount("")).toBeNull();
    expect(parseAmount("-100")).toBeNull();
    expect(parseAmount("0")).toBeNull();
    expect(parseAmount("100.555")).toBeNull();
  });

  it("validates real calendar dates", () => {
    expect(isValidDate("2026-02-28")).toBe(true);
    expect(isValidDate("2026-02-29")).toBe(false);
    expect(isValidDate("2026-13-01")).toBe(false);
  });

  it("builds complete month boundaries", () => {
    expect(parseMonth("2026-02")).toEqual({
      periodStart: "2026-02-01",
      periodEnd: "2026-02-28",
    });
  });

  it("calculates an available wallet balance", () => {
    expect(
      calculateWalletBalance("1000", [
        { direction: "income", amount: "500" },
        { direction: "expense", amount: "200" },
      ]),
    ).toBe(1300);
  });

  it("allows an expense only when the available balance is sufficient", () => {
    const transactions = [{ direction: "expense" as const, amount: "300" }];
    expect(canCreateExpense("1000", transactions, 250)).toBe(true);
    expect(canCreateExpense("1000", transactions, 701)).toBe(false);
    expect(canCreateExpense("100", [], 101)).toBe(false);
  });

  it("rejects duplicate membership keys", () => {
    const memberships = new Set<string>();
    const add = (workspaceId: string, userId: string) => {
      const key = `${workspaceId}:${userId}`;
      if (memberships.has(key)) return false;
      memberships.add(key);
      return true;
    };
    expect(add("workspace-a", "user-a")).toBe(true);
    expect(add("workspace-a", "user-a")).toBe(false);
    expect(add("workspace-a", "user-b")).toBe(true);
  });

  it("normalizes emails before uniqueness checks", () => {
    expect(normalizeEmail("  Persona@Example.COM ")).toBe("persona@example.com");
  });

  it("requires at least 12 characters for initial passwords", () => {
    expect(isValidPassword("corta")).toBe(false);
    expect(isValidPassword("contraseñaSegura")).toBe(true);
  });

  it("calculates profit excluding investments and previous withdrawals", () => {
    expect(calculateAvailableProfit(2000, 500, 300)).toBe(1200);
    expect(calculateAvailableProfit(500, 800, 0)).toBe(-300);
  });
});
