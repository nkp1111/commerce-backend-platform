import { AppError } from "../../common/errors/app-error.js";
import { DEFAULT_TTL, REDIS_KEYS } from "../../common/constants/index.js";
import { buildPaginationMeta } from "../../common/utils/response.js";
import {
  sha256Hex,
  slugify,
  stableStringify,
} from "../../common/utils/strings.js";
import {
  bumpCacheVersion,
  cacheDel,
  cacheGetOrSet,
  getCacheVersion,
} from "../../redis/redis.js";
import { categoriesRepository } from "../categories/categories.repository.js";
import { formatMoney } from "../../common/utils/money.js";
import { productsRepository } from "./products.repository.js";
import type {
  CreateProductInput,
  ListProductsQuery,
  UpdateProductInput,
} from "./products.schema.js";

function productDetailKey(id: string) {
  return `${REDIS_KEYS.productDetailPrefix}${id}`;
}

async function productListKey(query: ListProductsQuery, isAdmin: boolean) {
  const version = await getCacheVersion(REDIS_KEYS.productVersionKey);
  const hash = sha256Hex(stableStringify({ ...query, isAdmin }));
  return `${REDIS_KEYS.productListPrefix}v${version}:${hash}`;
}

export async function invalidateProductCaches(productId?: string) {
  await bumpCacheVersion(REDIS_KEYS.productVersionKey);
  if (productId) {
    await cacheDel(productDetailKey(productId));
  }
}

export const productsService = {
  async list(query: ListProductsQuery, isAdmin = false) {
    const key = await productListKey(query, isAdmin);
    const cached = await cacheGetOrSet(
      key,
      DEFAULT_TTL.productListSeconds,
      async () => {
        const { items, total } = await productsRepository.list(query, isAdmin);
        return {
          items: items.map((p) => ({
            ...p,
            price: formatMoney(p.price),
          })),
          pagination: buildPaginationMeta(query.page, query.limit, total),
        };
      },
    );

    return cached!;
  },

  async getById(id: string, isAdmin = false) {
    const product = await cacheGetOrSet(
      productDetailKey(id),
      DEFAULT_TTL.productDetailSeconds,
      async () => {
        const row = await productsRepository.findById(id);
        if (!row) return null;
        return { ...row, price: formatMoney(row.price) };
      },
      { negativeTtlSeconds: DEFAULT_TTL.negativeCacheSeconds },
    );

    if (!product || (!isAdmin && product.status !== "ACTIVE")) {
      throw new AppError("Product not found", 404, "NOT_FOUND");
    }

    return product;
  },

  async create(input: CreateProductInput) {
    const category = await categoriesRepository.findById(input.categoryId);
    if (!category) {
      throw new AppError("Category not found", 404, "NOT_FOUND");
    }

    const existingSku = await productsRepository.findBySku(input.sku);
    if (existingSku) {
      throw new AppError("Product SKU already exists", 409, "CONFLICT");
    }

    let slug = input.slug ?? slugify(input.name);
    const existingSlug = await productsRepository.findBySlug(slug);
    if (existingSlug) {
      slug = `${slug}-${Date.now().toString(36)}`;
    }

    const created = await productsRepository.create({
      name: input.name,
      slug,
      description: input.description,
      sku: input.sku,
      price: input.price,
      stock: input.stock,
      images: input.images,
      status: input.status,
      categoryId: input.categoryId,
    });

    await invalidateProductCaches(created.id);
    return { ...created, price: formatMoney(created.price) };
  },

  async update(id: string, input: UpdateProductInput) {
    const existing = await productsRepository.findById(id);
    if (!existing) {
      throw new AppError("Product not found", 404, "NOT_FOUND");
    }

    if (input.categoryId) {
      const category = await categoriesRepository.findById(input.categoryId);
      if (!category) {
        throw new AppError("Category not found", 404, "NOT_FOUND");
      }
    }

    if (input.sku && input.sku !== existing.sku) {
      const skuOwner = await productsRepository.findBySku(input.sku);
      if (skuOwner) {
        throw new AppError("Product SKU already exists", 409, "CONFLICT");
      }
    }

    if (input.slug && input.slug !== existing.slug) {
      const slugOwner = await productsRepository.findBySlug(input.slug);
      if (slugOwner) {
        throw new AppError("Product slug already exists", 409, "CONFLICT");
      }
    }

    const updated = await productsRepository.update(id, input);
    await invalidateProductCaches(id);
    return { ...updated, price: formatMoney(updated.price) };
  },

  async remove(id: string) {
    const existing = await productsRepository.findById(id);
    if (!existing) {
      throw new AppError("Product not found", 404, "NOT_FOUND");
    }

    await productsRepository.softDelete(id);
    await invalidateProductCaches(id);
    return { message: "Product deleted successfully" };
  },
};
