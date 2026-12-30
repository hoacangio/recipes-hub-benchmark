import pkg from 'pg';
import fs from 'node:fs';
const { Pool } = pkg;

// Only RDS (production/staging) forces SSL; local/e2e Postgres containers don't support it.
const useRdsSsl = process.env.NODE_ENV === 'production';
const rdsCaBundlePath = process.env.RDS_CA_BUNDLE_PATH || '/app/backend/rds-ca-bundle.pem';
const rdsCa = useRdsSsl && fs.existsSync(rdsCaBundlePath)
    ? fs.readFileSync(rdsCaBundlePath, 'utf8')
    : undefined;

const pool = new Pool({
    connectionString: process.env.DATABASE_URL || 'postgresql://user:password@localhost:5432/recipe_hub',
    ssl: useRdsSsl ? { ca: rdsCa, rejectUnauthorized: Boolean(rdsCa) } : false
});

pool.on('error', (err) => {
    console.error('Unexpected error on idle client', err);
    process.exit(-1);
});

export const db = pool;
