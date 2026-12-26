/**
 * Monetary arithmetic helper using integer minor units (cents via BigInt)
 * to completely avoid IEEE-754 floating-point precision bugs.
 */

const SCALE = 100n;

export type DecimalLike = string | number | { toString(): string };

export function toCents(value: DecimalLike): bigint {
  const raw =
    typeof value === "string" ? value.trim() : value.toString().trim();

  if (!/^-?\d+(\.\d{1,2})?$/.test(raw)) {
    throw new Error(`Invalid monetary value: "${raw}"`);
  }

  const negative = raw.startsWith("-");
  const unsigned = negative ? raw.slice(1) : raw;
  const [wholePart, fracPart = ""] = unsigned.split(".");
  const paddedFrac = fracPart.padEnd(2, "0");
  const cents = BigInt(wholePart) * SCALE + BigInt(paddedFrac);

  return negative ? -cents : cents;
}

export function fromCents(cents: bigint): string {
  const negative = cents < 0n;
  const abs = negative ? -cents : cents;
  const whole = abs / SCALE;
  const frac = (abs % SCALE).toString().padStart(2, "0");
  return `${negative ? "-" : ""}${whole.toString()}.${frac}`;
}

export function formatMoney(value: DecimalLike): string {
  return fromCents(toCents(value));
}

export function addMoney(a: DecimalLike, b: DecimalLike): string {
  return fromCents(toCents(a) + toCents(b));
}

export function multiplyMoney(
  unitPrice: DecimalLike,
  quantity: number,
): string {
  if (!Number.isInteger(quantity) || quantity < 0) {
    throw new Error(`Quantity must be a non-negative integer: ${quantity}`);
  }
  return fromCents(toCents(unitPrice) * BigInt(quantity));
}

export function sumCents(values: readonly bigint[]): bigint {
  let total = 0n;
  for (const v of values) {
    total += v;
  }
  return total;
}

export function calculateOrderTotals(
  items: ReadonlyArray<{ unitPrice: DecimalLike; quantity: number }>,
  taxRateBasisPoints = 0,
): {
  subtotalAmount: string;
  taxAmount: string;
  totalAmount: string;
  subtotalCents: bigint;
  taxCents: bigint;
  totalCents: bigint;
} {
  let subtotalCents = 0n;

  for (const item of items) {
    if (!Number.isInteger(item.quantity) || item.quantity <= 0) {
      throw new Error(
        `Item quantity must be a positive integer: ${item.quantity}`,
      );
    }
    subtotalCents += toCents(item.unitPrice) * BigInt(item.quantity);
  }

  // taxRateBasisPoints: e.g. 825 = 8.25% -> round half up
  const bps = BigInt(taxRateBasisPoints);
  const taxCents = (subtotalCents * bps + 5000n) / 10000n;
  const totalCents = subtotalCents + taxCents;

  return {
    subtotalAmount: fromCents(subtotalCents),
    taxAmount: fromCents(taxCents),
    totalAmount: fromCents(totalCents),
    subtotalCents,
    taxCents,
    totalCents,
  };
}
