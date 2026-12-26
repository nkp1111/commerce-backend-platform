export const openApiSpec = {
  openapi: "3.1.0",
  info: {
    title: "Commerce Backend Platform API",
    version: "1.0.0",
    description:
      "Production-minded REST API for e-commerce built with Node.js, TypeScript, Express 5, Prisma, PostgreSQL, Redis, S3, and SQS.",
  },
  servers: [
    {
      url: "/api/v1",
      description: "API v1 base path",
    },
  ],
  components: {
    securitySchemes: {
      bearerAuth: {
        type: "http",
        scheme: "bearer",
        bearerFormat: "JWT",
      },
    },
    schemas: {
      ErrorResponse: {
        type: "object",
        properties: {
          success: { type: "boolean", example: false },
          error: {
            type: "object",
            properties: {
              code: { type: "string", example: "VALIDATION_ERROR" },
              message: { type: "string", example: "Invalid request body" },
              details: { type: "array", items: { type: "object" } },
            },
          },
        },
      },
    },
  },
  paths: {
    "/auth/register": {
      post: {
        tags: ["Auth"],
        summary: "Register a new customer account",
        responses: {
          "201": { description: "User registered and tokens issued" },
          "409": { description: "Email already registered" },
        },
      },
    },
    "/auth/login": {
      post: {
        tags: ["Auth"],
        summary: "Authenticate with email and password",
        responses: {
          "200": { description: "Login successful" },
          "401": { description: "Invalid email or password" },
          "429": { description: "Too many login attempts" },
        },
      },
    },
    "/auth/refresh": {
      post: {
        tags: ["Auth"],
        summary: "Rotate refresh token and issue new access token",
        responses: {
          "200": { description: "Token rotated" },
          "401": { description: "Invalid, expired, or reused token" },
        },
      },
    },
    "/auth/logout": {
      post: {
        tags: ["Auth"],
        summary: "Revoke current session family",
        responses: { "200": { description: "Logged out" } },
      },
    },
    "/auth/logout-all": {
      post: {
        tags: ["Auth"],
        summary: "Revoke all sessions for authenticated user",
        security: [{ bearerAuth: [] }],
        responses: { "200": { description: "All sessions revoked" } },
      },
    },
    "/users/me": {
      get: {
        tags: ["Users"],
        summary: "Get current authenticated user profile",
        security: [{ bearerAuth: [] }],
        responses: { "200": { description: "Profile returned" } },
      },
      patch: {
        tags: ["Users"],
        summary: "Update current user profile",
        security: [{ bearerAuth: [] }],
        responses: { "200": { description: "Profile updated" } },
      },
    },
    "/users/me/change-password": {
      post: {
        tags: ["Users"],
        summary: "Change password and revoke active sessions",
        security: [{ bearerAuth: [] }],
        responses: { "200": { description: "Password changed" } },
      },
    },
    "/users": {
      get: {
        tags: ["Users"],
        summary: "Admin list users with filtering, sorting, and pagination",
        security: [{ bearerAuth: [] }],
        responses: { "200": { description: "Users page returned" } },
      },
    },
    "/categories": {
      get: { tags: ["Categories"], summary: "List categories" },
      post: {
        tags: ["Categories"],
        summary: "Create category (Admin)",
        security: [{ bearerAuth: [] }],
      },
    },
    "/categories/{id}": {
      get: { tags: ["Categories"], summary: "Get category by ID" },
      patch: {
        tags: ["Categories"],
        summary: "Update category (Admin)",
        security: [{ bearerAuth: [] }],
      },
      delete: {
        tags: ["Categories"],
        summary: "Delete category (Admin, supports reassignToCategoryId)",
        security: [{ bearerAuth: [] }],
      },
    },
    "/products": {
      get: {
        tags: ["Products"],
        summary:
          "List products with search, category/price filters, sort, pagination (cached)",
      },
      post: {
        tags: ["Products"],
        summary: "Create product (Admin)",
        security: [{ bearerAuth: [] }],
      },
    },
    "/products/{id}": {
      get: { tags: ["Products"], summary: "Get product by ID (cached)" },
      patch: {
        tags: ["Products"],
        summary: "Update product (Admin)",
        security: [{ bearerAuth: [] }],
      },
      delete: {
        tags: ["Products"],
        summary: "Soft-delete product (Admin)",
        security: [{ bearerAuth: [] }],
      },
    },
    "/cart": {
      get: {
        tags: ["Cart"],
        summary: "Get authenticated user's cart with server-computed subtotal",
        security: [{ bearerAuth: [] }],
      },
      delete: {
        tags: ["Cart"],
        summary: "Clear cart",
        security: [{ bearerAuth: [] }],
      },
    },
    "/cart/items": {
      post: {
        tags: ["Cart"],
        summary: "Add item to cart (validates stock)",
        security: [{ bearerAuth: [] }],
      },
    },
    "/cart/items/{productId}": {
      patch: {
        tags: ["Cart"],
        summary: "Update cart item quantity",
        security: [{ bearerAuth: [] }],
      },
      delete: {
        tags: ["Cart"],
        summary: "Remove item from cart",
        security: [{ bearerAuth: [] }],
      },
    },
    "/orders": {
      post: {
        tags: ["Orders"],
        summary: "Create order from cart (requires Idempotency-Key header)",
        security: [{ bearerAuth: [] }],
        parameters: [
          {
            name: "Idempotency-Key",
            in: "header",
            required: true,
            schema: { type: "string" },
          },
        ],
      },
      get: {
        tags: ["Orders"],
        summary: "List current user's orders",
        security: [{ bearerAuth: [] }],
      },
    },
    "/orders/admin": {
      get: {
        tags: ["Orders"],
        summary: "Admin list all orders",
        security: [{ bearerAuth: [] }],
      },
    },
    "/orders/{id}": {
      get: {
        tags: ["Orders"],
        summary: "Get order details (owner or Admin)",
        security: [{ bearerAuth: [] }],
      },
    },
    "/orders/{id}/cancel": {
      post: {
        tags: ["Orders"],
        summary: "Cancel eligible order and restore stock",
        security: [{ bearerAuth: [] }],
      },
    },
    "/orders/{id}/status": {
      patch: {
        tags: ["Orders"],
        summary: "Transition order status (Admin, validated state machine)",
        security: [{ bearerAuth: [] }],
      },
    },
    "/payments": {
      post: {
        tags: ["Payments"],
        summary: "Initiate payment for order (requires Idempotency-Key header)",
        security: [{ bearerAuth: [] }],
      },
    },
    "/payments/{id}": {
      get: {
        tags: ["Payments"],
        summary: "Get payment status (owner or Admin)",
        security: [{ bearerAuth: [] }],
      },
    },
    "/payments/webhook": {
      post: {
        tags: ["Payments"],
        summary: "Receive signed idempotent payment provider webhook",
      },
    },
    "/files": {
      post: {
        tags: ["Files"],
        summary: "Create file metadata record and presigned S3 upload URL",
        security: [{ bearerAuth: [] }],
      },
    },
    "/files/upload-url": {
      post: {
        tags: ["Files"],
        summary: "Generate presigned S3 upload URL",
        security: [{ bearerAuth: [] }],
      },
    },
    "/files/{id}": {
      get: {
        tags: ["Files"],
        summary: "Get file metadata (owner or Admin)",
        security: [{ bearerAuth: [] }],
      },
      delete: {
        tags: ["Files"],
        summary: "Delete file metadata and S3 object",
        security: [{ bearerAuth: [] }],
      },
    },
    "/files/{id}/download-url": {
      get: {
        tags: ["Files"],
        summary: "Generate presigned S3 download URL",
        security: [{ bearerAuth: [] }],
      },
    },
    "/notifications": {
      get: {
        tags: ["Notifications"],
        summary: "List authenticated user's notifications",
        security: [{ bearerAuth: [] }],
      },
    },
  },
};
