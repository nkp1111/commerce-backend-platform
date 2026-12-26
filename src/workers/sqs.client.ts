import {
  SQSClient,
  SendMessageCommand,
  ReceiveMessageCommand,
  DeleteMessageCommand,
  type Message,
} from "@aws-sdk/client-sqs";
import { env } from "../config/env.js";

export const sqsClient = new SQSClient({
  region: env.AWS_REGION,
  ...(env.AWS_ENDPOINT_URL ? { endpoint: env.AWS_ENDPOINT_URL } : {}),
  ...(env.AWS_ACCESS_KEY_ID && env.AWS_SECRET_ACCESS_KEY
    ? {
        credentials: {
          accessKeyId: env.AWS_ACCESS_KEY_ID,
          secretAccessKey: env.AWS_SECRET_ACCESS_KEY,
        },
      }
    : {}),
});

export interface SqsEventMessage {
  eventId: string;
  aggregateType: string;
  aggregateId: string;
  eventType: string;
  payload: Record<string, unknown>;
  occurredAt: string;
}

export async function publishToOrderEventsQueue(
  message: SqsEventMessage,
): Promise<string | undefined> {
  if (!env.SQS_ORDER_EVENTS_QUEUE_URL) {
    throw new Error("SQS_ORDER_EVENTS_QUEUE_URL is not configured");
  }

  const command = new SendMessageCommand({
    QueueUrl: env.SQS_ORDER_EVENTS_QUEUE_URL,
    MessageBody: JSON.stringify(message),
    MessageAttributes: {
      eventType: {
        DataType: "String",
        StringValue: message.eventType,
      },
      eventId: {
        DataType: "String",
        StringValue: message.eventId,
      },
    },
  });

  const response = await sqsClient.send(command);
  return response.MessageId;
}

export async function receiveOrderEvents(): Promise<Message[]> {
  if (!env.SQS_ORDER_EVENTS_QUEUE_URL) {
    return [];
  }

  const command = new ReceiveMessageCommand({
    QueueUrl: env.SQS_ORDER_EVENTS_QUEUE_URL,
    MaxNumberOfMessages: env.SQS_MAX_MESSAGES,
    WaitTimeSeconds: env.SQS_POLL_WAIT_SECONDS,
    VisibilityTimeout: env.SQS_VISIBILITY_TIMEOUT_SECONDS,
    MessageAttributeNames: ["All"],
  });

  const response = await sqsClient.send(command);
  return response.Messages ?? [];
}

export async function deleteOrderEventMessage(
  receiptHandle: string,
): Promise<void> {
  if (!env.SQS_ORDER_EVENTS_QUEUE_URL) return;
  await sqsClient.send(
    new DeleteMessageCommand({
      QueueUrl: env.SQS_ORDER_EVENTS_QUEUE_URL,
      ReceiptHandle: receiptHandle,
    }),
  );
}
