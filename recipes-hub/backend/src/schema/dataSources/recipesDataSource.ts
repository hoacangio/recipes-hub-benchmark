import type { Pool } from 'pg';
import type { Category, Ingredient, Recipe, RecipeDataSource } from '../types.js';

interface AverageRatingRow {
    avg: number | string | null;
}

export class PostgresRecipeDataSource implements RecipeDataSource {
    public constructor(private readonly db: Pool) { }

    public async list(limit: number, offset: number): Promise<Recipe[]> {
        const result = await this.db.query<Recipe>(
            'SELECT id, user_id as "userId", title, description, image_url as "imageUrl", instructions, prep_time_minutes as "prepTimeMinutes", cook_time_minutes as "cookTimeMinutes", servings, created_at as "createdAt" FROM recipes ORDER BY created_at DESC LIMIT $1 OFFSET $2',
            [limit, offset]
        );
        return result.rows;
    }

    public async getById(id: number): Promise<Recipe | null> {
        const result = await this.db.query<Recipe>(
            'SELECT id, user_id as "userId", title, description, image_url as "imageUrl", instructions, prep_time_minutes as "prepTimeMinutes", cook_time_minutes as "cookTimeMinutes", servings, created_at as "createdAt" FROM recipes WHERE id = $1',
            [id]
        );
        return result.rows[0] ?? null;
    }

    public async search(query: string, limit: number): Promise<Recipe[]> {
        const result = await this.db.query<Recipe>(
            `SELECT DISTINCT r.id, r.user_id as "userId", r.title, r.description, r.image_url as "imageUrl",
                    r.instructions, r.prep_time_minutes as "prepTimeMinutes", r.cook_time_minutes as "cookTimeMinutes",
                    r.servings, r.created_at as "createdAt"
             FROM recipes r
             LEFT JOIN ingredients i ON i.recipe_id = r.id
             WHERE r.title ILIKE $1 OR r.description ILIKE $1 OR i.name ILIKE $1
             ORDER BY r.created_at DESC
             LIMIT $2`,
            [`%${query}%`, limit]
        );
        return result.rows;
    }

    public async topRated(limit: number): Promise<Recipe[]> {
        const result = await this.db.query<Recipe>(
            `SELECT r.id, r.user_id as "userId", r.title, r.description, r.image_url as "imageUrl",
                    r.instructions, r.prep_time_minutes as "prepTimeMinutes", r.cook_time_minutes as "cookTimeMinutes",
                    r.servings, r.created_at as "createdAt"
             FROM recipes r
             LEFT JOIN ratings rt ON rt.recipe_id = r.id
             GROUP BY r.id
             ORDER BY COALESCE(AVG(rt.rating), 0) DESC, r.created_at DESC
             LIMIT $1`,
            [limit]
        );
        return result.rows;
    }

    public async getIngredients(recipeId: number): Promise<Ingredient[]> {
        const result = await this.db.query<Ingredient>(
            'SELECT id, name, quantity, unit FROM ingredients WHERE recipe_id = $1 ORDER BY id',
            [recipeId]
        );
        return result.rows;
    }

    public async getCategories(recipeId: number): Promise<Category[]> {
        const result = await this.db.query<Category>(
            `SELECT c.id, c.name FROM categories c
             JOIN recipe_categories rc ON rc.category_id = c.id
             WHERE rc.recipe_id = $1 ORDER BY c.name`,
            [recipeId]
        );
        return result.rows;
    }

    public async getAverageRating(recipeId: number): Promise<number | null> {
        const result = await this.db.query<AverageRatingRow>(
            'SELECT AVG(rating) as avg FROM ratings WHERE recipe_id = $1',
            [recipeId]
        );
        const avg = result.rows[0]?.avg;

        if (avg === null || avg === undefined) {
            return null;
        }

        return Number(avg);
    }
}
