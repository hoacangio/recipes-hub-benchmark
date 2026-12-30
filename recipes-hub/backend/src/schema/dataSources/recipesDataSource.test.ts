import type { Pool } from 'pg';
import { describe, expect, it, vi } from 'vitest';
import { PostgresRecipeDataSource } from './recipesDataSource.js';

describe('PostgresRecipeDataSource', () => {
    it('searches recipes using a wildcard query and limit', async () => {
        const query = vi.fn().mockResolvedValue({ rows: [{ id: 1, title: 'Pasta' }] });
        const dataSource = new PostgresRecipeDataSource({ query } as unknown as Pool);

        await expect(dataSource.search('pasta', 5)).resolves.toEqual([{ id: 1, title: 'Pasta' }]);
        expect(query).toHaveBeenCalledWith(expect.stringContaining('ILIKE $1'), ['%pasta%', 5]);
    });

    it('returns null when a recipe has no ratings', async () => {
        const query = vi.fn().mockResolvedValue({ rows: [{ avg: null }] });
        const dataSource = new PostgresRecipeDataSource({ query } as unknown as Pool);

        await expect(dataSource.getAverageRating(7)).resolves.toBeNull();
    });

    it('converts a PostgreSQL average string to a number', async () => {
        const query = vi.fn().mockResolvedValue({ rows: [{ avg: '4.25' }] });
        const dataSource = new PostgresRecipeDataSource({ query } as unknown as Pool);

        await expect(dataSource.getAverageRating(7)).resolves.toBe(4.25);
    });
});
