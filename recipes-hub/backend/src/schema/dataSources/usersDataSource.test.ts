import type { Pool } from 'pg';
import { describe, expect, it, vi } from 'vitest';
import { PostgresUserDataSource } from './usersDataSource.js';

describe('PostgresUserDataSource', () => {
    it('retrieves user by ID', async () => {
        const mockUser = {
            id: 1,
            email: 'user@example.com',
            username: 'testuser',
            avatarUrl: 'https://example.com/avatar.jpg',
            bio: 'Test bio',
            createdAt: '2024-01-01T00:00:00Z',
        };
        const query = vi.fn().mockResolvedValue({ rows: [mockUser] });
        const dataSource = new PostgresUserDataSource({ query } as unknown as Pool);

        const result = await dataSource.getById(1);

        expect(result).toEqual(mockUser);
        expect(query).toHaveBeenCalledWith(
            expect.stringContaining('SELECT id, email, username'),
            [1]
        );
    });

    it('returns null when user not found', async () => {
        const query = vi.fn().mockResolvedValue({ rows: [] });
        const dataSource = new PostgresUserDataSource({ query } as unknown as Pool);

        const result = await dataSource.getById(999);

        expect(result).toBeNull();
    });

    it('creates a new user', async () => {
        const newUser = {
            id: 2,
            email: 'newuser@example.com',
            username: 'newuser',
            avatarUrl: null,
            bio: null,
            createdAt: '2024-08-30T10:00:00Z',
        };
        const query = vi.fn().mockResolvedValue({ rows: [newUser] });
        const dataSource = new PostgresUserDataSource({ query } as unknown as Pool);

        const result = await dataSource.create(
            'newuser@example.com',
            'newuser',
            'hashedpassword123'
        );

        expect(result).toEqual(newUser);
        expect(query).toHaveBeenCalledWith(
            expect.stringContaining('INSERT INTO users'),
            ['newuser@example.com', 'newuser', 'hashedpassword123']
        );
    });

    it('throws error when user creation fails', async () => {
        const query = vi.fn().mockRejectedValue(new Error('Database error'));
        const dataSource = new PostgresUserDataSource({ query } as unknown as Pool);

        await expect(
            dataSource.create('test@example.com', 'testuser', 'password')
        ).rejects.toThrow('Database error');
    });

    it('correctly maps database columns to user object', async () => {
        const mappedRow = {
            id: 5,
            email: 'mapped@example.com',
            username: 'mapped_user',
            avatarUrl: 'https://example.com/mapped.jpg',
            bio: 'Mapped bio',
            createdAt: '2024-07-15T12:30:00Z',
        };
        const query = vi.fn().mockResolvedValue({ rows: [mappedRow] });
        const dataSource = new PostgresUserDataSource({ query } as unknown as Pool);

        const result = await dataSource.getById(5);

        expect(result).toEqual({
            id: 5,
            email: 'mapped@example.com',
            username: 'mapped_user',
            avatarUrl: 'https://example.com/mapped.jpg',
            bio: 'Mapped bio',
            createdAt: '2024-07-15T12:30:00Z',
        });
    });
});
