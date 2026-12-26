export interface RegisterInput {
  name: string;
  email: string;
  password: string;
  ipAddress?: string;
  userAgent?: string;
}

export interface LoginInput {
  email: string;
  password: string;
  ipAddress?: string;
  userAgent?: string;
}

export interface SessionMeta {
  ipAddress?: string;
  userAgent?: string;
}
