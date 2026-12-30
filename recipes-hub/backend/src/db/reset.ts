import { db } from './client.js';
import { seed } from './seed.js';

const applicationTables = [
    'shares',
    'comments',
    'ratings',
    'recipe_categories',
    'ingredients',
    'recipes',
    'categories',
    'users'
];

export async function resetDatabase() {
    await db.query(`TRUNCATE TABLE ${applicationTables.join(', ')} RESTART IDENTITY CASCADE`);
    await seed();
}