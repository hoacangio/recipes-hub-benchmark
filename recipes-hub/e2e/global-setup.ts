import { db } from '../backend/src/db/client.js';
import { migrate } from '../backend/src/db/migrate.js';
import { resetDatabase } from '../backend/src/db/reset.js';

export default async function globalSetup() {
    await migrate();
    await resetDatabase();
    await db.end();
}