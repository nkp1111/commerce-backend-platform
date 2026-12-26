import type { Request, Response } from "express";
import { extractIdempotencyKey } from "../../common/utils/idempotency.js";
import { sendSuccess } from "../../common/utils/response.js";
import { paymentsService } from "./payments.service.js";

export const paymentsController = {
  async initiate(req: Request, res: Response) {
    const idempotencyKey = extractIdempotencyKey(
      req.headers["idempotency-key"],
    );
    const result = await paymentsService.initiatePayment(
      req.user!.id,
      idempotencyKey,
      req.body,
    );

    if (result.replayed) {
      res.setHeader("Idempotency-Replayed", "true");
    }

    return sendSuccess(res, result.data, {
      statusCode: result.statusCode,
      message: result.replayed
        ? "Payment retrieved from idempotency record"
        : "Payment initiated",
    });
  },

  async getById(req: Request, res: Response) {
    const payment = await paymentsService.getPaymentById(
      req.params.id as string,
      req.user!,
    );
    return sendSuccess(res, payment, { message: "Payment retrieved" });
  },

  async webhook(req: Request, res: Response) {
    const signature = String(req.headers["x-webhook-signature"] ?? "");
    const rawBody = req.rawBody ?? Buffer.from(JSON.stringify(req.body));
    const result = await paymentsService.handleWebhook(
      rawBody,
      signature,
      req.body,
    );
    return sendSuccess(res, result, {
      message: result.duplicate
        ? "Webhook already processed"
        : "Webhook processed",
    });
  },
};
