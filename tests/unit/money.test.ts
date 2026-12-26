import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  addMoney,
  calculateOrderTotals,
  fromCents,
  multiplyMoney,
  toCents,
} from "../../src/common/utils/money.js";

describe("money utilities (integer minor units)", () => {
  it("converts decimal strings and numbers accurately to cents", () => {
    assert.equal(toCents("0"), 0n);
    assert.equal(toCents("19.99"), 1999n);
    assert.equal(toCents("100.5"), 10050n);
    assert.equal(toCents("123456.78"), 12345678n);
    assert.equal(toCents(-5.25), -525n);
  });

  it("rejects malformed or sub-cent monetary values", () => {
    assert.throws(() => toCents("10.999"));
    assert.throws(() => toCents("abc"));
    assert.throws(() => toCents(""));
  });

  it("avoids IEEE-754 floating-point drift (0.1 + 0.2 === 0.30)", () => {
    assert.equal(addMoney("0.1", "0.2"), "0.30");
    assert.equal(fromCents(toCents("0.1") + toCents("0.2")), "0.30");
  });

  it("multiplies unit price by integer quantity precisely", () => {
    assert.equal(multiplyMoney("19.99", 3), "59.97");
    assert.equal(multiplyMoney("0.33", 3), "0.99");
    assert.throws(() => multiplyMoney("10.00", 1.5));
    assert.throws(() => multiplyMoney("10.00", -1));
  });

  it("calculates order subtotal, tax (basis points), and total", () => {
    const totals = calculateOrderTotals(
      [
        { unitPrice: "19.99", quantity: 2 },
        { unitPrice: "5.50", quantity: 1 },
      ],
      825, // 8.25%
    );

    assert.equal(totals.subtotalAmount, "45.48");
    // 4548 * 825 / 10000 = 375.21 -> rounds to 375 cents ($3.75)
    assert.equal(totals.taxAmount, "3.75");
    assert.equal(totals.totalAmount, "49.23");
  });

  it("defaults tax to zero when omitted", () => {
    const totals = calculateOrderTotals([{ unitPrice: "100.00", quantity: 2 }]);
    assert.equal(totals.subtotalAmount, "200.00");
    assert.equal(totals.taxAmount, "0.00");
    assert.equal(totals.totalAmount, "200.00");
  });
});
