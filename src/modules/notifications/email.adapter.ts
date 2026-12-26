import { logger } from "../../config/logger.js";
import { env } from "../../config/env.js";

export interface EmailMessage {
  to: string;
  subject: string;
  body: string;
  from?: string;
}

export interface EmailAdapter {
  readonly name: string;
  send(message: EmailMessage): Promise<{ messageId: string }>;
}

/**
 * Development email adapter that logs outbound emails structurally without
 * connecting to external SMTP/SES providers.
 */
export class ConsoleEmailAdapter implements EmailAdapter {
  public readonly name = "console";
  public readonly sentMessages: EmailMessage[] = [];

  async send(message: EmailMessage): Promise<{ messageId: string }> {
    this.sentMessages.push(message);
    logger.info(
      {
        adapter: this.name,
        to: message.to,
        from: message.from ?? env.EMAIL_FROM,
        subject: message.subject,
      },
      "Email notification dispatched (dev adapter)",
    );
    return { messageId: `dev-email-${Date.now()}` };
  }
}

export const defaultEmailAdapter: EmailAdapter = new ConsoleEmailAdapter();
