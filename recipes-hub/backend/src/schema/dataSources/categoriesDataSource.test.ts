import type { Pool } from 'pg';
import { describe, expect, it, vi } from 'vitest';
import { PostgresCategoryDataSource } from './categoriesDataSource.js';

describe('PostgresCategoryDataSource', () => {
    it('lists all categories sorted by name', async () => {
        const mockCategories = [
            { id: 1, name: 'Breakfast' },
            { id: 2, name: 'Dessert' },
            { id: 3, name: 'Dinner' },
            { id: 4, name: 'Lunch' },
        ];
        const query = vi.fn().mockResolvedValue({ rows: mockCategories });
        const dataSource = new PostgresCategoryDataSource({ query } as unknown as Pool);

        const result = await dataSource.listAll();

        expect(result).toEqual(mockCategories);
        expect(query).toHaveBeenCalledWith(
            expect.stringContaining('SELECT id, name FROM categories ORDER BY name')
        );
    });

    it('returns empty array when no categories exist', async () => {
        const query = vi.fn().mockResolvedValue({ rows: [] });
        const dataSource = new PostgresCategoryDataSource({ query } as unknown as Pool);

        const result = await dataSource.listAll();

        expect(result).toEqual([]);
    });

    it('preserves category order from database query', async () => {
        const mockCategories = [
            { id: 10, name: 'Appetizer' },
            { id: 20, name: 'Main Course' },
            { id: 30, name: 'Salad' },
        ];
        const query = vi.fn().mockResolvedValue({ rows: mockCategories });
        const dataSource = new PostgresCategoryDataSource({ query } as unknown as Pool);

        const result = await dataSource.listAll();

        expect(result[0].name).toBe('Appetizer');
        expect(result[1].name).toBe('Main Course');
        expect(result[2].name).toBe('Salad');
    });

    it('throws error when database query fails', async () => {
        const query = vi.fn().mockRejectedValue(new Error('Connection error'));
        const dataSource = new PostgresCategoryDataSource({ query } as unknown as Pool);

        await expect(dataSource.listAll()).rejects.toThrow('Connection error');
    });

    it('handles categories with various characters in names', async () => {
        const mockCategories = [
            { id: 1, name: 'BBQ & Grilling' },
            { id: 2, name: 'Low-Carb' },
            { id: 3, name: 'Quick (30min)' },
        ];
        const query = vi.fn().mockResolvedValue({ rows: mockCategories });
        const dataSource = new PostgresCategoryDataSource({ query } as unknown as Pool);

        const result = await dataSource.listAll();

        expect(result).toContainEqual({ id: 1, name: 'BBQ & Grilling' });
        expect(result).toContainEqual({ id: 2, name: 'Low-Carb' });
        expect(result).toContainEqual({ id: 3, name: 'Quick (30min)' });
    });
});
