import type { Request, Response, NextFunction } from 'express';
import { isDbConnected } from '../db/connect';

export function requireDb(_req: Request, res: Response, next: NextFunction): void {
  if (!isDbConnected()) {
    res.status(503).json({
      error:
        'Database unavailable. The server cannot reach MongoDB. Check MONGODB_URI and your Atlas network access.',
    });
    return;
  }
  next();
}
