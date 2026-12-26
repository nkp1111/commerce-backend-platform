import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  generateOrderNumber,
  sanitizeFilename,
  slugify,
  stableStringify,
} from "../../src/common/utils/strings.js";
import { buildPaginationMeta } from "../../src/common/utils/response.js";
import { createFileUploadSchema } from "../../src/modules/files/files.schema.js";

describe("string, pagination, and upload validation helpers", () => {
  it("slugifies strings cleanly", () => {
    assert.equal(slugify("Hello World! 2026"), "hello-world-2026");
    assert.equal(slugify("  USB-C 100W GaN  "), "usb-c-100w-gan");
  });

  it("produces canonical JSON regardless of key insertion order", () => {
    assert.equal(
      stableStringify({ b: 2, a: 1, nested: { z: true, y: null } }),
      stableStringify({ a: 1, nested: { y: null, z: true }, b: 2 }),
    );
  });

  it("sanitizes unsafe filenames for S3 keys", () => {
    const sanitized = sanitizeFilename("../../etc/passwd");
    assert.equal(sanitized.includes("/"), false);
    assert.equal(sanitized.includes("\\"), false);
    assert.equal(sanitized.startsWith("."), false);
    assert.equal(
      sanitizeFilename("my photo (final).png"),
      "my_photo_final_.png",
    );
  });

  it("generates formatted order numbers", () => {
    const num = generateOrderNumber();
    assert.match(num, /^ORD-[A-Z0-9]+-[A-Z0-9]+$/);
  });

  it("computes pagination metadata accurately", () => {
    const meta = buildPaginationMeta(2, 10, 25);
    assert.deepEqual(meta, {
      page: 2,
      limit: 10,
      total: 25,
      totalPages: 3,
      hasNextPage: true,
      hasPreviousPage: true,
    });
  });

  it("validates allowed file upload MIME types and size limits", () => {
    assert.equal(
      createFileUploadSchema.safeParse({
        originalName: "product.png",
        mimeType: "image/png",
        sizeBytes: 2048,
      }).success,
      true,
    );

    assert.equal(
      createFileUploadSchema.safeParse({
        originalName: "malware.exe",
        mimeType: "application/x-msdownload",
        sizeBytes: 1024,
      }).success,
      false,
    );

    assert.equal(
      createFileUploadSchema.safeParse({
        originalName: "huge.pdf",
        mimeType: "application/pdf",
        sizeBytes: 500 * 1024 * 1024,
      }).success,
      false,
    );
  });
});
