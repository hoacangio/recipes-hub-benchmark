import jwt from 'jsonwebtoken';
import type { Request, Response, NextFunction } from 'express';

export interface AuthTokenPayload {
    userId: number;
    email?: string;
    iat?: number;
    exp?: number;
}

export function getUserFromAuthHeader(authHeader?: string): AuthTokenPayload | null {
    if (!authHeader) {
        return null;
    }

    try {
        const token = authHeader.replace('Bearer ', '');
        const decoded = jwt.verify(token, process.env.JWT_SECRET || 'dev-secret');

        if (
            typeof decoded === 'object' &&
            decoded !== null &&
            'userId' in decoded &&
            typeof decoded.userId === 'number'
        ) {
            return decoded as AuthTokenPayload;
        }
    } catch {
        return null;
    }

    return null;
}

export function authMiddleware(req: Request, res: Response, next: NextFunction) {
    const authHeader = req.headers.authorization;

    if (!authHeader) {
        return next();
    }

    try {
        const decoded = getUserFromAuthHeader(authHeader);
        (req as Request & { user?: AuthTokenPayload }).user = decoded ?? undefined;
    } catch (err) {
        console.error('Auth error:', err);
    }

    next();
}

export function generateToken(userId: number, email: string) {
    return jwt.sign(
        { userId, email },
        process.env.JWT_SECRET || 'dev-secret',
        { expiresIn: '7d' }
    );
}
