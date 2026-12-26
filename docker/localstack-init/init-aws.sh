#!/bin/sh
set -e

echo "Initializing LocalStack AWS resources..."

# Create private S3 bucket
awslocal s3 mb s3://commerce-uploads-dev || true
awslocal s3api put-public-access-block \
  --bucket commerce-uploads-dev \
  --public-access-block-configuration \
  BlockPublicAcls=true,IgnorePublicAcls=true,BlockPublicPolicy=true,RestrictPublicBuckets=true

# Create Dead-Letter Queue (DLQ)
awslocal sqs create-queue \
  --queue-name commerce-order-events-dlq \
  --attributes '{"MessageRetentionPeriod":"1209600"}'

DLQ_ARN=$(awslocal sqs get-queue-attributes \
  --queue-url http://localhost:4566/000000000000/commerce-order-events-dlq \
  --attribute-names QueueArn \
  --query 'Attributes.QueueArn' \
  --output text)

# Create main SQS queue with redrive policy to DLQ after 3 receives
awslocal sqs create-queue \
  --queue-name commerce-order-events \
  --attributes "{\"VisibilityTimeout\":\"30\",\"RedrivePolicy\":\"{\\\"deadLetterTargetArn\\\":\\\"${DLQ_ARN}\\\",\\\"maxReceiveCount\\\":\\\"3\\\"}\"}"

echo "LocalStack initialization complete."
