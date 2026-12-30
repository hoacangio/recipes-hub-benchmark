import type { Pool } from 'pg';
import type { User, UserDataSource } from '../types.js';

export class PostgresUserDataSource implements UserDataSource {
    public constructor(private readonly db: Pool) { }

    public async getById(id: number): Promise<User | null> {
        const result = await this.db.query<User>(
            'SELECT id, email, username, avatar_url as "avatarUrl", bio, created_at as "createdAt" FROM users WHERE id = $1',
            [id]
        );
        return result.rows[0] ?? null;
    }

    public async create(email: string, username: string, passwordHash: string): Promise<User> {
        const result = await this.db.query<User>(
            'INSERT INTO users (email, username, password_hash) VALUES ($1, $2, $3) RETURNING id, email, username, avatar_url as "avatarUrl", bio, created_at as "createdAt"',
            [email, username, passwordHash]
        );
        return result.rows[0];
    }
}
