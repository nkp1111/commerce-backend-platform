export type UserRoleType = "CUSTOMER" | "ADMIN";

export interface AuthenticatedUser {
  id: string;
  role: UserRoleType;
}

export interface RequestContext {
  requestId: string;
  user?: AuthenticatedUser;
}

export interface DomainEvent<TPayload = Record<string, unknown>> {
  id: string;
  type: string;
  aggregateType: string;
  aggregateId: string;
  occurredAt: string;
  payload: TPayload;
}
