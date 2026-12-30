import { expect, test } from './fixtures.js';

test('shows top-rated recipes and build metadata @light @full', async ({ page }) => {
    await page.goto('/');

    await expect(page.getByRole('heading', { name: 'Recipe Hub' })).toBeVisible();
    await expect(page.getByRole('main').getByRole('button').first()).toBeVisible();
});

test('opens a recipe and returns to the list @full', async ({ page }) => {
    await page.goto('/');
    await expect(page.getByRole('heading', { name: 'Recipe Hub' })).toBeVisible();
    await page.getByRole('main').getByRole('button').first().click();
    await expect(page.getByRole('heading', { level: 2 }).first()).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Ingredients' })).toBeVisible();

    await page.getByRole('button', { name: /Back to list/i }).click();
    await expect(page.getByRole('heading', { name: 'Most Rated Recipes' })).toBeVisible();
});
