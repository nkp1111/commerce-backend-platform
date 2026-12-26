import { AppError } from "../../common/errors/app-error.js";
import {
  calculateOrderTotals,
  formatMoney,
  multiplyMoney,
} from "../../common/utils/money.js";
import { prisma } from "../../database/prisma-client.js";
import { cartsRepository } from "./carts.repository.js";
import type { AddCartItemInput, UpdateCartItemInput } from "./carts.schema.js";

function serializeCart(
  cart: NonNullable<Awaited<ReturnType<typeof cartsRepository.findByUserId>>>,
) {
  const items = cart.items.map((item) => {
    const unitPrice = formatMoney(item.product.price);
    const lineTotal = multiplyMoney(unitPrice, item.quantity);
    return {
      id: item.id,
      productId: item.productId,
      quantity: item.quantity,
      product: {
        id: item.product.id,
        name: item.product.name,
        sku: item.product.sku,
        price: unitPrice,
        stock: item.product.stock,
        status: item.product.status,
        images: item.product.images,
      },
      lineTotal,
    };
  });

  const totals = calculateOrderTotals(
    items.map((item) => ({
      unitPrice: item.product.price,
      quantity: item.quantity,
    })),
  );

  return {
    id: cart.id,
    userId: cart.userId,
    items,
    itemCount: items.reduce((acc, i) => acc + i.quantity, 0),
    subtotalAmount: totals.subtotalAmount,
    updatedAt: cart.updatedAt,
  };
}

export const cartsService = {
  async getCart(userId: string) {
    const cart = await cartsRepository.getOrCreateCart(userId);
    return serializeCart(cart);
  },

  async addItem(userId: string, input: AddCartItemInput) {
    // Always fetch authoritative price and stock from PostgreSQL (never trust client)
    const product = await prisma.product.findFirst({
      where: {
        id: input.productId,
        deletedAt: null,
        status: "ACTIVE",
      },
    });

    if (!product) {
      throw new AppError("Product not found or unavailable", 404, "NOT_FOUND");
    }

    const cart = await cartsRepository.getOrCreateCart(userId);
    const existingItem = await cartsRepository.findCartItem(
      cart.id,
      input.productId,
    );
    const newQuantity = (existingItem?.quantity ?? 0) + input.quantity;

    if (newQuantity > product.stock) {
      throw new AppError(
        `Insufficient stock for ${product.name}. Available: ${product.stock}`,
        409,
        "INSUFFICIENT_STOCK",
        { productId: product.id, availableStock: product.stock },
      );
    }

    await cartsRepository.upsertItem(cart.id, input.productId, newQuantity);
    const updated = await cartsRepository.findByUserId(userId);
    return serializeCart(updated!);
  },

  async updateItem(
    userId: string,
    productId: string,
    input: UpdateCartItemInput,
  ) {
    const cart = await cartsRepository.getOrCreateCart(userId);
    const existingItem = await cartsRepository.findCartItem(cart.id, productId);
    if (!existingItem) {
      throw new AppError("Item not found in cart", 404, "NOT_FOUND");
    }

    const product = await prisma.product.findFirst({
      where: { id: productId, deletedAt: null, status: "ACTIVE" },
    });

    if (!product) {
      throw new AppError("Product is no longer available", 404, "NOT_FOUND");
    }

    if (input.quantity > product.stock) {
      throw new AppError(
        `Insufficient stock for ${product.name}. Available: ${product.stock}`,
        409,
        "INSUFFICIENT_STOCK",
        { productId: product.id, availableStock: product.stock },
      );
    }

    await cartsRepository.updateItemQuantity(
      cart.id,
      productId,
      input.quantity,
    );
    const updated = await cartsRepository.findByUserId(userId);
    return serializeCart(updated!);
  },

  async removeItem(userId: string, productId: string) {
    const cart = await cartsRepository.getOrCreateCart(userId);
    const existingItem = await cartsRepository.findCartItem(cart.id, productId);
    if (!existingItem) {
      throw new AppError("Item not found in cart", 404, "NOT_FOUND");
    }

    await cartsRepository.removeItem(cart.id, productId);
    const updated = await cartsRepository.findByUserId(userId);
    return serializeCart(updated!);
  },

  async clearCart(userId: string) {
    const cart = await cartsRepository.getOrCreateCart(userId);
    await cartsRepository.clearCart(cart.id);
    const updated = await cartsRepository.findByUserId(userId);
    return serializeCart(updated!);
  },
};
