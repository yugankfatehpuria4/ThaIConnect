// Fields the backend adds to every Express request, so route code can use
// req.user, req.sessionId and req.io with their real types.
import type { HydratedDocument } from 'mongoose';
import type { Server } from 'socket.io';
import type { IUser } from '../models/User';

declare global {
  namespace Express {
    interface Request {
      /** The signed-in user, loaded from the database by authMiddleware. */
      user?: HydratedDocument<IUser>;
      /** The id of the signed-in session (set by authMiddleware). */
      sessionId?: string;
      /** Socket.IO server, for live updates (set in index.ts). */
      io?: Server;
    }
  }
}

export {};
