import bcrypt from 'bcryptjs';
import { db } from './client.js';

interface IngredientSeed {
    name: string;
    unit: string;
}

interface CategorySeed {
    ingredients: IngredientSeed[];
    dishes: string[];
}

const RECIPE_IMAGE_BY_CATEGORY: Record<string, string> = {
    Breakfast: 'https://images.unsplash.com/photo-1528207776546-365bb710ee93?auto=format&fit=crop&w=900&h=600&q=80',
    Lunch: 'https://images.unsplash.com/photo-1528735602780-2552fd46c7af?auto=format&fit=crop&w=900&h=600&q=80',
    Dinner: 'https://images.unsplash.com/photo-1555949258-eb67b1ef0ceb?auto=format&fit=crop&w=900&h=600&q=80',
    Dessert: 'https://images.unsplash.com/photo-1551024601-bec78aea704b?auto=format&fit=crop&w=900&h=600&q=80',
    Vegan: 'https://images.unsplash.com/photo-1540189549336-e6e99c3679fe?auto=format&fit=crop&w=900&h=600&q=80',
    Soup: 'https://images.unsplash.com/photo-1547592166-23ac45744acd?auto=format&fit=crop&w=900&h=600&q=80',
    Salad: 'https://images.unsplash.com/photo-1546793665-c74683f339c1?auto=format&fit=crop&w=900&h=600&q=80',
    Snack: 'https://images.unsplash.com/photo-1490645935967-10de6ba17061?auto=format&fit=crop&w=900&h=600&q=80'
};

const RECIPE_IMAGE_BY_TITLE: Record<string, string> = {
    'Classic Pancakes': 'https://images.unsplash.com/photo-1528207776546-365bb710ee93?auto=format&fit=crop&w=900&h=600&q=80',
    'French Toast': 'https://images.unsplash.com/photo-1482049016688-2d3e1b311543?auto=format&fit=crop&w=900&h=600&q=80',
    'Belgian Waffles': 'https://images.unsplash.com/photo-1568051243851-f9b136146e97?auto=format&fit=crop&w=900&h=600&q=80',
    'Veggie Omelette': 'https://images.unsplash.com/photo-1513442542250-854d436a73f2?auto=format&fit=crop&w=900&h=600&q=80',
    'Overnight Oats': 'https://images.unsplash.com/photo-1511690743698-d9d85f2fbf38?auto=format&fit=crop&w=900&h=600&q=80',
    'Breakfast Burrito': 'https://images.unsplash.com/photo-1552332386-f8dd00dc2f85?auto=format&fit=crop&w=900&h=600&q=80',
    'Banana Pancakes': 'https://images.unsplash.com/photo-1528207776546-365bb710ee93?auto=format&fit=crop&w=900&h=600&q=80',
    'Granola Bowl': 'https://images.unsplash.com/photo-1490645935967-10de6ba17061?auto=format&fit=crop&w=900&h=600&q=80',
    'Caesar Salad': 'https://images.unsplash.com/photo-1546793665-c74683f339c1?auto=format&fit=crop&w=900&h=600&q=80',
    'Chicken Wrap': 'https://images.unsplash.com/photo-1559847844-5315695dadae?auto=format&fit=crop&w=900&h=600&q=80',
    'Club Sandwich': 'https://images.unsplash.com/photo-1528735602780-2552fd46c7af?auto=format&fit=crop&w=900&h=600&q=80',
    'Quinoa Salad': 'https://images.unsplash.com/photo-1540189549336-e6e99c3679fe?auto=format&fit=crop&w=900&h=600&q=80',
    'Tomato Soup': 'https://images.unsplash.com/photo-1547592166-23ac45744acd?auto=format&fit=crop&w=900&h=600&q=80',
    'Grilled Cheese': 'https://images.unsplash.com/photo-1528735602780-2552fd46c7af?auto=format&fit=crop&w=900&h=600&q=80',
    'Turkey Sandwich': 'https://images.unsplash.com/photo-1553909489-cd47e0ef937f?auto=format&fit=crop&w=900&h=600&q=80',
    'Spaghetti Bolognese': 'https://images.unsplash.com/photo-1555949258-eb67b1ef0ceb?auto=format&fit=crop&w=900&h=600&q=80',
    'Chicken Curry': 'https://images.unsplash.com/photo-1547592180-85f173990554?auto=format&fit=crop&w=900&h=600&q=80',
    'Beef Stir Fry': 'https://images.unsplash.com/photo-1512058564366-18510be2db19?auto=format&fit=crop&w=900&h=600&q=80',
    'Grilled Salmon': 'https://images.unsplash.com/photo-1467003909585-2f8a72700288?auto=format&fit=crop&w=900&h=600&q=80',
    'Margherita Pizza': 'https://images.unsplash.com/photo-1513104890138-7c749659a591?auto=format&fit=crop&w=900&h=600&q=80',
    'Beef Tacos': 'https://images.unsplash.com/photo-1552332386-f8dd00dc2f85?auto=format&fit=crop&w=900&h=600&q=80',
    'Vegetable Stir Fry': 'https://images.unsplash.com/photo-1512058564366-18510be2db19?auto=format&fit=crop&w=900&h=600&q=80',
    'Roast Chicken': 'https://images.unsplash.com/photo-1604908176997-125f25cc6f3d?auto=format&fit=crop&w=900&h=600&q=80',
    'Shrimp Scampi': 'https://images.unsplash.com/photo-1559847844-5315695dadae?auto=format&fit=crop&w=900&h=600&q=80',
    'Butter Chicken': 'https://images.unsplash.com/photo-1603894584373-5ac82b2ae398?auto=format&fit=crop&w=900&h=600&q=80',
    'Fried Rice': 'https://images.unsplash.com/photo-1512058564366-18510be2db19?auto=format&fit=crop&w=900&h=600&q=80',
    'Chili Con Carne': 'https://images.unsplash.com/photo-1547592166-23ac45744acd?auto=format&fit=crop&w=900&h=600&q=80',
    'Chocolate Chip Cookies': 'https://images.unsplash.com/photo-1499636136210-6d847e6f3f6a?auto=format&fit=crop&w=900&h=600&q=80',
    'Brownies': 'https://images.unsplash.com/photo-1606313564200-e75d5e30476c?auto=format&fit=crop&w=900&h=600&q=80',
    'Tiramisu': 'https://images.unsplash.com/photo-1571877227200-a0d98ea607e9?auto=format&fit=crop&w=900&h=600&q=80',
    'Apple Pie': 'https://images.unsplash.com/photo-1519915028121-7d3463d20b13?auto=format&fit=crop&w=900&h=600&q=80',
    'Cheesecake': 'https://images.unsplash.com/photo-1533134242443-d6fd0f9a6b1b?auto=format&fit=crop&w=900&h=600&q=80',
    'Banana Bread': 'https://images.unsplash.com/photo-1509440159596-0249088772ff?auto=format&fit=crop&w=900&h=600&q=80',
    'Lemon Bars': 'https://images.unsplash.com/photo-1519864600265-abb23847ef2c?auto=format&fit=crop&w=900&h=600&q=80',
    'Carrot Cake': 'https://images.unsplash.com/photo-1578985545062-69928b1d9587?auto=format&fit=crop&w=900&h=600&q=80',
    'Vegan Buddha Bowl': 'https://images.unsplash.com/photo-1540189549336-e6e99c3679fe?auto=format&fit=crop&w=900&h=600&q=80',
    'Vegan Chili': 'https://images.unsplash.com/photo-1547592180-85f173990554?auto=format&fit=crop&w=900&h=600&q=80',
    'Lentil Soup': 'https://images.unsplash.com/photo-1547592166-23ac45744acd?auto=format&fit=crop&w=900&h=600&q=80',
    'Stuffed Bell Peppers': 'https://images.unsplash.com/photo-1604908176997-125f25cc6f3d?auto=format&fit=crop&w=900&h=600&q=80',
    'Vegan Tacos': 'https://images.unsplash.com/photo-1552332386-f8dd00dc2f85?auto=format&fit=crop&w=900&h=600&q=80',
    'Chickpea Curry': 'https://images.unsplash.com/photo-1547592180-85f173990554?auto=format&fit=crop&w=900&h=600&q=80',
    'Chicken Noodle Soup': 'https://images.unsplash.com/photo-1547592166-23ac45744acd?auto=format&fit=crop&w=900&h=600&q=80',
    'Minestrone Soup': 'https://images.unsplash.com/photo-1547592166-23ac45744acd?auto=format&fit=crop&w=900&h=600&q=80',
    'Butternut Squash Soup': 'https://images.unsplash.com/photo-1547592166-23ac45744acd?auto=format&fit=crop&w=900&h=600&q=80',
    'Greek Salad': 'https://images.unsplash.com/photo-1546793665-c74683f339c1?auto=format&fit=crop&w=900&h=600&q=80',
    'Caprese Salad': 'https://images.unsplash.com/photo-1512621776951-a57141f2eefd?auto=format&fit=crop&w=900&h=600&q=80',
    'Cobb Salad': 'https://images.unsplash.com/photo-1546793665-c74683f339c1?auto=format&fit=crop&w=900&h=600&q=80',
    'Hummus and Veggies': 'https://images.unsplash.com/photo-1514996937319-344454492b37?auto=format&fit=crop&w=900&h=600&q=80',
    'Trail Mix': 'https://images.unsplash.com/photo-1504674900247-0877df9cc836?auto=format&fit=crop&w=900&h=600&q=80',
    'Energy Balls': 'https://images.unsplash.com/photo-1490645935967-10de6ba17061?auto=format&fit=crop&w=900&h=600&q=80'
};

const CATEGORY_DATA: Record<string, CategorySeed> = {
    Breakfast: {
        ingredients: [
            { name: 'Flour', unit: 'cup' },
            { name: 'Egg', unit: 'unit' },
            { name: 'Milk', unit: 'cup' },
            { name: 'Butter', unit: 'tbsp' },
            { name: 'Banana', unit: 'unit' },
            { name: 'Rolled Oats', unit: 'cup' },
            { name: 'Honey', unit: 'tbsp' },
            { name: 'Cinnamon', unit: 'tsp' }
        ],
        dishes: [
            'Classic Pancakes', 'French Toast', 'Belgian Waffles', 'Veggie Omelette',
            'Overnight Oats', 'Breakfast Burrito', 'Banana Pancakes', 'Granola Bowl'
        ]
    },
    Lunch: {
        ingredients: [
            { name: 'Chicken Breast', unit: 'g' },
            { name: 'Lettuce', unit: 'cup' },
            { name: 'Tomato', unit: 'unit' },
            { name: 'Bread', unit: 'slice' },
            { name: 'Cheddar Cheese', unit: 'slice' },
            { name: 'Mayonnaise', unit: 'tbsp' },
            { name: 'Quinoa', unit: 'cup' }
        ],
        dishes: [
            'Caesar Salad', 'Chicken Wrap', 'Club Sandwich', 'Quinoa Salad',
            'Tomato Soup', 'Grilled Cheese', 'Turkey Sandwich'
        ]
    },
    Dinner: {
        ingredients: [
            { name: 'Spaghetti', unit: 'g' },
            { name: 'Ground Beef', unit: 'g' },
            { name: 'Tomato Sauce', unit: 'cup' },
            { name: 'Garlic', unit: 'clove' },
            { name: 'Chicken Thigh', unit: 'g' },
            { name: 'Soy Sauce', unit: 'tbsp' },
            { name: 'Rice', unit: 'cup' },
            { name: 'Salmon Fillet', unit: 'unit' },
            { name: 'Bell Pepper', unit: 'unit' },
            { name: 'Onion', unit: 'unit' }
        ],
        dishes: [
            'Spaghetti Bolognese', 'Chicken Curry', 'Beef Stir Fry', 'Grilled Salmon',
            'Margherita Pizza', 'Beef Tacos', 'Vegetable Stir Fry', 'Roast Chicken',
            'Shrimp Scampi', 'Butter Chicken', 'Fried Rice', 'Chili Con Carne'
        ]
    },
    Dessert: {
        ingredients: [
            { name: 'Flour', unit: 'cup' },
            { name: 'Butter', unit: 'cup' },
            { name: 'Chocolate Chips', unit: 'cup' },
            { name: 'Sugar', unit: 'cup' },
            { name: 'Egg', unit: 'unit' },
            { name: 'Vanilla Extract', unit: 'tsp' },
            { name: 'Cream Cheese', unit: 'g' },
            { name: 'Apple', unit: 'unit' }
        ],
        dishes: [
            'Chocolate Chip Cookies', 'Brownies', 'Tiramisu', 'Apple Pie',
            'Cheesecake', 'Banana Bread', 'Lemon Bars', 'Carrot Cake'
        ]
    },
    Vegan: {
        ingredients: [
            { name: 'Quinoa', unit: 'cup' },
            { name: 'Chickpeas', unit: 'cup' },
            { name: 'Sweet Potato', unit: 'unit' },
            { name: 'Tahini', unit: 'tbsp' },
            { name: 'Lentils', unit: 'cup' },
            { name: 'Coconut Milk', unit: 'cup' },
            { name: 'Spinach', unit: 'cup' }
        ],
        dishes: [
            'Vegan Buddha Bowl', 'Vegan Chili', 'Lentil Soup',
            'Stuffed Bell Peppers', 'Vegan Tacos', 'Chickpea Curry'
        ]
    },
    Soup: {
        ingredients: [
            { name: 'Chicken Stock', unit: 'cup' },
            { name: 'Carrot', unit: 'unit' },
            { name: 'Celery', unit: 'stalk' },
            { name: 'Butternut Squash', unit: 'cup' },
            { name: 'Onion', unit: 'unit' }
        ],
        dishes: ['Chicken Noodle Soup', 'Minestrone Soup', 'Butternut Squash Soup']
    },
    Salad: {
        ingredients: [
            { name: 'Cucumber', unit: 'unit' },
            { name: 'Feta Cheese', unit: 'g' },
            { name: 'Mozzarella', unit: 'g' },
            { name: 'Olive Oil', unit: 'tbsp' },
            { name: 'Lettuce', unit: 'cup' }
        ],
        dishes: ['Greek Salad', 'Caprese Salad', 'Cobb Salad']
    },
    Snack: {
        ingredients: [
            { name: 'Chickpeas', unit: 'cup' },
            { name: 'Almonds', unit: 'cup' },
            { name: 'Dates', unit: 'unit' },
            { name: 'Peanut Butter', unit: 'tbsp' },
            { name: 'Oats', unit: 'cup' }
        ],
        dishes: ['Hummus and Veggies', 'Trail Mix', 'Energy Balls']
    }
};

const RATER_EMAILS = [
    'demo@recipehub.dev',
    'alice@recipehub.dev',
    'bob@recipehub.dev',
    'carol@recipehub.dev',
    'dave@recipehub.dev',
    'erin@recipehub.dev'
];

function pickRandom<T>(items: T[], count: number): T[] {
    const shuffled = [...items].sort(() => Math.random() - 0.5);
    return shuffled.slice(0, count);
}

function randomInt(min: number, max: number): number {
    return Math.floor(Math.random() * (max - min + 1)) + min;
}

function getRecipeImageUrl(category: string, title: string): string {
    return RECIPE_IMAGE_BY_TITLE[title] ?? RECIPE_IMAGE_BY_CATEGORY[category] ?? RECIPE_IMAGE_BY_CATEGORY.Dinner;
}

async function ensureUsers(passwordHash: string): Promise<Record<string, number>> {
    const userIds: Record<string, number> = {};
    for (const email of RATER_EMAILS) {
        const username = email.split('@')[0];
        await db.query(
            `INSERT INTO users (email, username, password_hash) VALUES ($1, $2, $3)
       ON CONFLICT (email) DO NOTHING`,
            [email, username, passwordHash]
        );
        const result = await db.query('SELECT id FROM users WHERE email = $1', [email]);
        userIds[email] = result.rows[0].id;
    }
    return userIds;
}

async function ensureCategories(): Promise<Record<string, number>> {
    const categoryIds: Record<string, number> = {};
    for (const name of Object.keys(CATEGORY_DATA)) {
        const result = await db.query(
            `INSERT INTO categories (name) VALUES ($1)
       ON CONFLICT (name) DO UPDATE SET name = EXCLUDED.name RETURNING id`,
            [name]
        );
        categoryIds[name] = result.rows[0].id;
    }
    return categoryIds;
}

export async function seed() {
    const passwordHash = await bcrypt.hash('password123', 10);
    const userIds = await ensureUsers(passwordHash);
    const categoryIds = await ensureCategories();
    const ownerId = userIds['demo@recipehub.dev'];
    const raterIds = Object.values(userIds);

    let created = 0;
    for (const [category, { ingredients, dishes }] of Object.entries(CATEGORY_DATA)) {
        for (const title of dishes) {
            const existing = await db.query(
                'SELECT id FROM recipes WHERE title = $1 AND user_id = $2',
                [title, ownerId]
            );
            if (existing.rows.length > 0) continue;

            const description = `A delicious ${category.toLowerCase()} recipe: ${title}.`;
            const instructions = `Prepare all the ingredients. Combine and cook them following the classic ${title.toLowerCase()} method. Serve warm and enjoy.`;
            const prepTimeMinutes = randomInt(10, 30);
            const cookTimeMinutes = randomInt(10, 60);
            const servings = randomInt(2, 6);
            const imageUrl = getRecipeImageUrl(category, title);

            const recipeResult = await db.query(
                `INSERT INTO recipes (user_id, title, description, image_url, instructions, prep_time_minutes, cook_time_minutes, servings)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8) RETURNING id`,
                [ownerId, title, description, imageUrl, instructions, prepTimeMinutes, cookTimeMinutes, servings]
            );
            const recipeId = recipeResult.rows[0].id;

            const chosenIngredients = pickRandom(ingredients, Math.min(4, ingredients.length));
            for (const ingredient of chosenIngredients) {
                await db.query(
                    'INSERT INTO ingredients (recipe_id, name, quantity, unit) VALUES ($1, $2, $3, $4)',
                    [recipeId, ingredient.name, randomInt(1, 4), ingredient.unit]
                );
            }

            await db.query(
                'INSERT INTO recipe_categories (recipe_id, category_id) VALUES ($1, $2)',
                [recipeId, categoryIds[category]]
            );

            const raters = pickRandom(raterIds, randomInt(0, raterIds.length));
            for (const raterId of raters) {
                await db.query(
                    `INSERT INTO ratings (recipe_id, user_id, rating) VALUES ($1, $2, $3)
           ON CONFLICT (recipe_id, user_id) DO NOTHING`,
                    [recipeId, raterId, randomInt(3, 5)]
                );
            }

            created++;
        }
    }

    console.log(`✅ Seed data inserted (${created} new recipes)`);
}

const isDirectExecution = process.argv[1]?.endsWith('seed.ts') || process.argv[1]?.endsWith('seed.js');

if (isDirectExecution) {
    seed()
        .then(async () => {
            await db.end();
            process.exit(0);
        })
        .catch(async (err) => {
            console.error('❌ Seed error:', err);
            await db.end();
            process.exit(1);
        });
}
