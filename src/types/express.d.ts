import type { UserRoleType } from "../common/types/index.js";

declare global {
  namespace Express {
    interface User {
      id: string;
      role: UserRoleType;
    }

    interface Request {
      user?: User;
      requestId?: string;
      rawBody?: Buffer;
    }
  }
}

export {};
