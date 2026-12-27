import { AppError } from "../../common/errors/app-error.js";
import { REDIS_KEYS } from "../../common/constants/index.js";
import { slugify } from "../../common/utils/strings.js";
import { prisma } from "../../database/prisma-client.js";
import { bumpCacheVersion, cacheDel } from "../../redis/redis.js";
import { categoriesRepository } from "./categories.repository.js";
import type {
  CreateCategoryInput,
  UpdateCategoryInput,
} from "./categories.schema.js";

export const categoriesService = {
  async list() {
    return categoriesRepository.findAll();
  },

  async getById(id: string) {
    const category = await categoriesRepository.findById(id);
    if (!category) {
      throw new AppError("Category not found", 404, "NOT_FOUND");
    }
    return category;
  },

  async create(input: CreateCategoryInput) {
    const slug = input.slug ?? slugify(input.name);
    const existing = await categoriesRepository.findBySlug(slug);
    if (existing) {
      throw new AppError(
        "Category with this slug already exists",
        409,
        "CONFLICT",
      );
    }

    if (input.parentId) {
      const parent = await categoriesRepository.findById(input.parentId);
      if (!parent) {
        throw new AppError("Parent category not found", 404, "NOT_FOUND");
      }
    }

    return categoriesRepository.create({
      name: input.name,
      slug,
      description: input.description,
      parentId: input.parentId ?? null,
    });
  },

  async update(id: string, input: UpdateCategoryInput) {
    const existing = await categoriesRepository.findById(id);
    if (!existing) {
      throw new AppError("Category not found", 404, "NOT_FOUND");
    }

    if (input.parentId === id) {
      throw new AppError(
        "Category cannot be its own parent",
        400,
        "BAD_REQUEST",
      );
    }

    if (input.parentId) {
      const parent = await categoriesRepository.findById(input.parentId);
      if (!parent) {
        throw new AppError("Parent category not found", 404, "NOT_FOUND");
      }
    }

    if (input.slug && input.slug !== existing.slug) {
      const slugOwner = await categoriesRepository.findBySlug(input.slug);
      if (slugOwner) {
        throw new AppError(
          "Category with this slug already exists",
          409,
          "CONFLICT",
        );
      }
    }

    const updated = await categoriesRepository.update(id, input);
    const affectedProducts = await prisma.product.findMany({
      where: { categoryId: id, deletedAt: null },
      select: { id: true },
    });
    await Promise.all([
      bumpCacheVersion(REDIS_KEYS.productVersionKey),
      ...affectedProducts.map((p) =>
        cacheDel(`${REDIS_KEYS.productDetailPrefix}${p.id}`),
      ),
    ]);
    return updated;
  },

  async remove(id: string, reassignToCategoryId?: string) {
    const existing = await categoriesRepository.findById(id);
    if (!existing) {
      throw new AppError("Category not found", 404, "NOT_FOUND");
    }

    const childCount = await categoriesRepository.countChildren(id);
    if (childCount > 0) {
      throw new AppError(
        "Cannot delete category with child categories",
        409,
        "CONFLICT",
      );
    }

    const productCount = await categoriesRepository.countAllProducts(id);
    if (productCount > 0) {
      if (!reassignToCategoryId) {
        throw new AppError(
          "Category contains products. Provide reassignToCategoryId to move products before deleting.",
          409,
          "CONFLICT",
          { productCount },
        );
      }

      if (reassignToCategoryId === id) {
        throw new AppError(
          "Cannot reassign products to the category being deleted",
          400,
          "BAD_REQUEST",
        );
      }

      const target = await categoriesRepository.findById(reassignToCategoryId);
      if (!target) {
        throw new AppError(
          "Target reassignment category not found",
          404,
          "NOT_FOUND",
        );
      }

      const affectedProducts = await prisma.product.findMany({
        where: { categoryId: id, deletedAt: null },
        select: { id: true },
      });

      await prisma.$transaction(async (tx) => {
        await tx.product.updateMany({
          where: { categoryId: id },
          data: { categoryId: reassignToCategoryId },
        });
        await tx.category.delete({ where: { id } });
      });

      await Promise.all([
        bumpCacheVersion(REDIS_KEYS.productVersionKey),
        ...affectedProducts.map((p) =>
          cacheDel(`${REDIS_KEYS.productDetailPrefix}${p.id}`),
        ),
      ]);
      return {
        message: "Products reassigned and category deleted",
        reassignedProducts: productCount,
      };
    }

    await categoriesRepository.delete(id);
    return { message: "Category deleted successfully" };
  },
};
