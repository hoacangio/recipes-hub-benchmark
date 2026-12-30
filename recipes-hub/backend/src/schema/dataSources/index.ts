import type { Pool } from 'pg';
import type { DataSources } from '../types.js';
import { PostgresCategoryDataSource } from './categoriesDataSource.js';
import { PostgresRecipeDataSource } from './recipesDataSource.js';
import { PostgresUserDataSource } from './usersDataSource.js';

export function createDataSources(db: Pool): DataSources {
    return {
        users: new PostgresUserDataSource(db),
        recipes: new PostgresRecipeDataSource(db),
        categories: new PostgresCategoryDataSource(db)
    };
}
