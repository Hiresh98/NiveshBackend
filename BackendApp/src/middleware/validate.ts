import type { RequestHandler } from 'express';
import type { ZodTypeAny, infer as ZodInfer } from 'zod';

interface ValidationTargets {
  body?: ZodTypeAny;
  query?: ZodTypeAny;
  params?: ZodTypeAny;
}

/**
 * Validates and narrows request parts against Zod schemas. Parsed (and thus
 * type-coerced/defaulted) values replace the originals, so downstream handlers
 * receive clean, typed input. Errors are forwarded to the central handler.
 */
export function validate(schemas: ValidationTargets): RequestHandler {
  return (req, _res, next) => {
    try {
      if (schemas.body) req.body = schemas.body.parse(req.body);
      if (schemas.query)
        Object.assign(req.query, schemas.query.parse(req.query));
      if (schemas.params)
        Object.assign(req.params, schemas.params.parse(req.params));
      next();
    } catch (err) {
      next(err);
    }
  };
}

export type Infer<T extends ZodTypeAny> = ZodInfer<T>;
