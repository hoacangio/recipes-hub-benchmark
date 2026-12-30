import type { Pool } from 'pg';

export interface AuthTokenPayload {
    userId: number;
    email?: string;
}

export interface User {
    id: number;
    email: string;
    username: string;
    avatarUrl: string | null;
    bio: string | null;
    createdAt: string;
}

export interface Recipe {
    id: number;
    userId: number;
    title: string;
    description: string | null;
    imageUrl: string | null;
    instructions: string;
    prepTimeMinutes: number | null;
    cookTimeMinutes: number | null;
    servings: number | null;
    createdAt: string;
}

export interface Ingredient {
    id: number;
    name: string;
    quantity: number | null;
    unit: string | null;
}

export interface Category {
    id: number;
    name: string;
}

export interface Rating {
    id: number;
    rating: number;
    user: User;
    createdAt: string;
}

export interface Comment {
    id: number;
    content: string;
    user: User;
    createdAt: string;
}

export interface RecipeDataSource {
    list(limit: number, offset: number): Promise<Recipe[]>;
    getById(id: number): Promise<Recipe | null>;
    search(query: string, limit: number): Promise<Recipe[]>;
    topRated(limit: number): Promise<Recipe[]>;
    getIngredients(recipeId: number): Promise<Ingredient[]>;
    getCategories(recipeId: number): Promise<Category[]>;
    getAverageRating(recipeId: number): Promise<number | null>;
}

export interface UserDataSource {
    getById(id: number): Promise<User | null>;
    create(email: string, username: string, passwordHash: string): Promise<User>;
}

export interface CategoryDataSource {
    listAll(): Promise<Category[]>;
}

export interface DataSources {
    users: UserDataSource;
    recipes: RecipeDataSource;
    categories: CategoryDataSource;
}

export interface GraphQLContext {
    db: Pool;
    user: AuthTokenPayload | null;
    dataSources: DataSources;
}
