import { test as base, expect } from '@playwright/test';
import { resetDatabase } from '../backend/src/db/reset.js';

export { expect };

export const test = base.extend<{ databaseBaseline: void }>({
    databaseBaseline: [async ({ }, use) => {
        await resetDatabase();
        try {
            await use();
        } finally {
            await resetDatabase();
        }
    }, { auto: true }]
});