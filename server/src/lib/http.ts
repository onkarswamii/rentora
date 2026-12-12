import type { Request } from 'express';
import { z, ZodError, type ZodTypeAny } from 'zod';

export class ApiError extends Error {
  constructor(
    public status: number,
    message: string,
    public code = 'ERROR',
    public details?: unknown,
  ) {
    super(message);
  }
}

export const badRequest = (msg: string, details?: unknown) => new ApiError(400, msg, 'BAD_REQUEST', details);
export const unauthorized = (msg = 'Please log in to continue.') => new ApiError(401, msg, 'UNAUTHORIZED');
export const forbidden = (msg = 'You do not have permission to do that.') => new ApiError(403, msg, 'FORBIDDEN');
export const notFound = (msg = 'Not found.') => new ApiError(404, msg, 'NOT_FOUND');
export const conflict = (msg: string) => new ApiError(409, msg, 'CONFLICT');

export function parse<T extends ZodTypeAny>(schema: T, data: unknown): z.infer<T> {
  try {
    return schema.parse(data);
  } catch (err) {
    if (err instanceof ZodError) {
      const fields: Record<string, string> = {};
      for (const issue of err.issues) {
        const key = issue.path.join('.') || '_';
        if (!fields[key]) fields[key] = issue.message;
      }
      throw new ApiError(400, 'Please check the highlighted fields.', 'VALIDATION_ERROR', { fields });
    }
    throw err;
  }
}

export const body = <T extends ZodTypeAny>(req: Request, schema: T) => parse(schema, req.body ?? {});
export const query = <T extends ZodTypeAny>(req: Request, schema: T) => parse(schema, req.query ?? {});

export const param = (req: Request, name: string): string => {
  const v = req.params[name];
  if (typeof v !== 'string' || !/^[a-z0-9]{10,40}$/i.test(v)) throw notFound();
  return v;
};

// Shared zod helpers
export const optStr = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .optional()
    .nullable()
    .transform((v) => (v === undefined ? undefined : v || null));

export const intFromForm = z.preprocess((v) => (v === '' || v === null || v === undefined ? undefined : Number(v)), z.number().int());
