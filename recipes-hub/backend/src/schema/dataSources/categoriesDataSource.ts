import type { Pool } from 'pg';
import type { Category, CategoryDataSource } from '../types.js';

export class PostgresCategoryDataSource implements CategoryDataSource {
    public constructor(private readonly db: Pool) { }

    public async listAll(): Promise<Category[]> {
        const result = await this.db.query<Category>('SELECT id, name FROM categories ORDER BY name');
        return result.rows;
    }
}
