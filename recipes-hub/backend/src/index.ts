import express, { type Express } from 'express';
import cors from 'cors';
import dotenv from 'dotenv';
import { createYoga } from 'graphql-yoga';
import { schema } from './schema/index.js';
import { db as defaultDb } from './db/client.js';
import { migrate } from './db/migrate.js';
import { authMiddleware, getUserFromAuthHeader } from './middleware/auth.js';
import { createDataSources } from './schema/dataSources/index.js';
import type { DataSources, GraphQLContext } from './schema/types.js';

dotenv.config();

const port = process.env.PORT || 4000;

export function createApp(database = defaultDb, dataSources: DataSources = createDataSources(database)): Express {
    const app = express();

    app.use(cors({
        origin: process.env.FRONTEND_URL || 'http://localhost:5173',
        credentials: true
    }));

    // Middleware
    app.use(express.json({ limit: '10mb' }));
    app.use(express.urlencoded({ limit: '10mb', extended: true }));

    // Health check
    app.get('/health', (_req, res) => {
        res.json({ status: 'ok', timestamp: new Date().toISOString() });
    });

    // Load config
    app.get('/config', async (_req, res) => {
        // Resolved at request time (not baked into config.json at build time) so the
        // same built image reports the correct value when deployed to different
        // environments (e.g. staging vs. production).
        const environment = process.env.APP_ENVIRONMENT || process.env.NODE_ENV || 'development';
        try {
            const fs = await import('fs');
            const path = await import('path');
            const { fileURLToPath } = await import('url');
            // config.json is generated alongside the compiled output, not the process cwd.
            // Uses fileURLToPath instead of import.meta.dirname (needs Node >=20.11), since
            // the runtime image is pinned to an older Node patch version (see Dockerfile).
            const dirname = path.default.dirname(fileURLToPath(import.meta.url));
            const configPath = path.default.join(dirname, 'config.json');
            const baseConfig = fs.default.existsSync(configPath)
                ? JSON.parse(fs.default.readFileSync(configPath, 'utf-8'))
                : { name: 'recipe-hub', version: '1.0.0' };
            res.json({ ...baseConfig, environment });
        } catch {
            res.json({ name: 'recipe-hub', version: '1.0.0', environment });
        }
    });

    // GraphQL endpoint
    const yoga = createYoga({
        schema,
        context: async (ctx): Promise<GraphQLContext> => {
            const authorization = ctx.request.headers.get('authorization') ?? undefined;
            const headerUserId = ctx.request.headers.get('x-user-id');
            const parsedHeaderUserId = headerUserId ? Number(headerUserId) : null;

            const user = getUserFromAuthHeader(authorization)
                ?? (Number.isInteger(parsedHeaderUserId) ? { userId: parsedHeaderUserId as number } : null);

            return {
                user,
                db: database,
                dataSources
            };
        }
    });

    app.use('/graphql', authMiddleware, yoga);

    return app;
}

if (process.env.RECIPE_HUB_E2E !== 'true') {
    migrate()
        .then(() => {
            createApp().listen(port, () => {
                console.log(`🚀 Server ready at http://localhost:${port}/graphql`);
            });
        })
        .catch((err) => {
            console.error('❌ Failed to migrate database, exiting:', err);
            process.exit(1);
        });
}

// Graceful shutdown
process.on('SIGTERM', async () => {
    console.log('SIGTERM signal received: closing HTTP server');
    await defaultDb.end();
    process.exit(0);
});
