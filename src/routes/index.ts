import { Router } from "express";
import authRoutes from "../modules/auth/auth.routes.js";
import usersRoutes from "../modules/users/users.routes.js";
import categoriesRoutes from "../modules/categories/categories.routes.js";
import productsRoutes from "../modules/products/products.routes.js";
import cartsRoutes from "../modules/carts/carts.routes.js";
import ordersRoutes from "../modules/orders/orders.routes.js";
import paymentsRoutes from "../modules/payments/payments.routes.js";
import filesRoutes from "../modules/files/files.routes.js";
import notificationsRoutes from "../modules/notifications/notifications.routes.js";

const router = Router();

router.use("/auth", authRoutes);
router.use("/users", usersRoutes);
router.use("/categories", categoriesRoutes);
router.use("/products", productsRoutes);
router.use("/cart", cartsRoutes);
router.use("/orders", ordersRoutes);
router.use("/payments", paymentsRoutes);
router.use("/files", filesRoutes);
router.use("/notifications", notificationsRoutes);

export default router;
