import { describe, it, expect, vi, beforeEach } from 'vitest';
import type { GraphQLContext } from './types.js';

describe('GraphQL Resolvers', () => {
    const mockDataSources = {
        users: {
            getById: vi.fn(),
            create: vi.fn(),
        },
        recipes: {
            list: vi.fn(),
            getById: vi.fn(),
            search: vi.fn(),
            topRated: vi.fn(),
            getIngredients: vi.fn(),
            getCategories: vi.fn(),
            getAverageRating: vi.fn(),
        },
        categories: {
            listAll: vi.fn(),
        },
    };

    const createMockContext = (user: any = null): GraphQLContext => ({
        dataSources: mockDataSources as any,
        user,
    });

    beforeEach(() => {
        vi.clearAllMocks();
    });

    describe('Query resolvers', () => {
        it('user query calls dataSource.getById', async () => {
            const mockUser = {
                id: 1,
                email: 'test@example.com',
                username: 'testuser',
                avatarUrl: 'https://example.com/avatar.jpg',
                bio: 'Test bio',
                createdAt: '2024-01-01T00:00:00Z',
            };
            mockDataSources.users.getById.mockResolvedValue(mockUser);

            const { schema } = await import('./index.js');
            const resolver = schema.getQueryType()!.getFields().user.resolve;
            const result = await resolver(null, { id: 1 }, createMockContext(), {});

            expect(result).toEqual(mockUser);
            expect(mockDataSources.users.getById).toHaveBeenCalledWith(1);
        });

        it('recipes query with defaults', async () => {
            const mockRecipes = [
                {
                    id: 1,
                    title: 'Pasta',
                    userId: 1,
                    description: 'Italian pasta',
                    imageUrl: null,
                    instructions: 'Cook pasta',
                    prepTimeMinutes: null,
                    cookTimeMinutes: 15,
                    servings: null,
                    createdAt: '2024-01-01T00:00:00Z',
                },
            ];
            mockDataSources.recipes.list.mockResolvedValue(mockRecipes);

            const { schema } = await import('./index.js');
            const resolver = schema.getQueryType()!.getFields().recipes.resolve;
            const result = await resolver(null, {}, createMockContext(), {});

            expect(result).toEqual(mockRecipes);
            expect(mockDataSources.recipes.list).toHaveBeenCalledWith(10, 0);
        });

        it('recipes query with custom limit and offset', async () => {
            mockDataSources.recipes.list.mockResolvedValue([]);

            const { schema } = await import('./index.js');
            const resolver = schema.getQueryType()!.getFields().recipes.resolve;
            await resolver(null, { limit: 5, offset: 10 }, createMockContext(), {});

            expect(mockDataSources.recipes.list).toHaveBeenCalledWith(5, 10);
        });

        it('searchRecipes query calls search', async () => {
            const mockResults = [
                {
                    id: 2,
                    title: 'Chicken Pasta',
                    userId: 1,
                    description: null,
                    imageUrl: null,
                    instructions: 'Cook',
                    prepTimeMinutes: null,
                    cookTimeMinutes: null,
                    servings: null,
                    createdAt: '2024-01-01T00:00:00Z',
                },
            ];
            mockDataSources.recipes.search.mockResolvedValue(mockResults);

            const { schema } = await import('./index.js');
            const resolver = schema.getQueryType()!.getFields().searchRecipes.resolve;
            const result = await resolver(
                null,
                { query: 'pasta' },
                createMockContext(),
                {}
            );

            expect(result).toEqual(mockResults);
            expect(mockDataSources.recipes.search).toHaveBeenCalledWith('pasta', 20);
        });

        it('topRatedRecipes query', async () => {
            const mockRecipes = [
                {
                    id: 5,
                    title: 'Best Recipe',
                    userId: 2,
                    description: null,
                    imageUrl: null,
                    instructions: 'Best',
                    prepTimeMinutes: null,
                    cookTimeMinutes: null,
                    servings: null,
                    createdAt: '2024-01-01T00:00:00Z',
                },
            ];
            mockDataSources.recipes.topRated.mockResolvedValue(mockRecipes);

            const { schema } = await import('./index.js');
            const resolver = schema.getQueryType()!.getFields().topRatedRecipes.resolve;
            const result = await resolver(null, { limit: 10 }, createMockContext(), {});

            expect(result).toEqual(mockRecipes);
            expect(mockDataSources.recipes.topRated).toHaveBeenCalledWith(10);
        });

        it('categories query', async () => {
            const mockCategories = [
                { id: 1, name: 'Breakfast' },
                { id: 2, name: 'Lunch' },
            ];
            mockDataSources.categories.listAll.mockResolvedValue(mockCategories);

            const { schema } = await import('./index.js');
            const resolver = schema.getQueryType()!.getFields().categories.resolve;
            const result = await resolver(null, {}, createMockContext(), {});

            expect(result).toEqual(mockCategories);
        });
    });

    describe('Recipe field resolvers', () => {
        it('averageRating resolver', async () => {
            mockDataSources.recipes.getAverageRating.mockResolvedValue(4.5);

            const { schema } = await import('./index.js');
            const recipeType = schema.getType('Recipe');
            const resolver = recipeType!.getFields().averageRating.resolve;
            const mockRecipe = { id: 1 };

            const result = await resolver(mockRecipe, {}, createMockContext(), {});

            expect(result).toBe(4.5);
            expect(mockDataSources.recipes.getAverageRating).toHaveBeenCalledWith(1);
        });

        it('ingredients resolver', async () => {
            const mockIngredients = [
                { id: 1, name: 'Flour', quantity: 500, unit: 'g' },
                { id: 2, name: 'Sugar', quantity: 200, unit: 'g' },
            ];
            mockDataSources.recipes.getIngredients.mockResolvedValue(mockIngredients);

            const { schema } = await import('./index.js');
            const recipeType = schema.getType('Recipe');
            const resolver = recipeType!.getFields().ingredients.resolve;
            const mockRecipe = { id: 1 };

            const result = await resolver(mockRecipe, {}, createMockContext(), {});

            expect(result).toEqual(mockIngredients);
            expect(mockDataSources.recipes.getIngredients).toHaveBeenCalledWith(1);
        });

        it('categories resolver', async () => {
            const mockCategories = [
                { id: 1, name: 'Dessert' },
                { id: 2, name: 'Baking' },
            ];
            mockDataSources.recipes.getCategories.mockResolvedValue(mockCategories);

            const { schema } = await import('./index.js');
            const recipeType = schema.getType('Recipe');
            const resolver = recipeType!.getFields().categories.resolve;
            const mockRecipe = { id: 1 };

            const result = await resolver(mockRecipe, {}, createMockContext(), {});

            expect(result).toEqual(mockCategories);
            expect(mockDataSources.recipes.getCategories).toHaveBeenCalledWith(1);
        });

        it('ratings resolver returns empty array', async () => {
            const { schema } = await import('./index.js');
            const recipeType = schema.getType('Recipe');
            const resolver = recipeType!.getFields().ratings.resolve;

            const result = resolver({}, {}, createMockContext(), {});

            expect(result).toEqual([]);
        });

        it('comments resolver returns empty array', async () => {
            const { schema } = await import('./index.js');
            const recipeType = schema.getType('Recipe');
            const resolver = recipeType!.getFields().comments.resolve;

            const result = resolver({}, {}, createMockContext(), {});

            expect(result).toEqual([]);
        });
    });
});
