/// <reference types="node" />
import { defineConfig, devices } from '@playwright/test';

interface ConfigOptions {
	isCI: boolean;
	useDockerStack: boolean;
	isFullRegression: boolean;
}

export function createPlaywrightConfig({ isCI, useDockerStack, isFullRegression }: ConfigOptions) {
	const e2eDatabaseUrl = process.env.E2E_DATABASE_URL
		?? process.env.DATABASE_URL
		?? 'postgresql://user:password@127.0.0.1:5432/recipe_hub_e2e';
	const backendPort = Number(process.env.E2E_BACKEND_PORT ?? 4001);
	const frontendPort = Number(process.env.E2E_FRONTEND_PORT ?? 5174);
	const backendServer = {
		command: `DATABASE_URL=${e2eDatabaseUrl} PORT=${backendPort} pnpm --filter backend exec tsx src/index.ts`,
		url: `http://127.0.0.1:${backendPort}/health`,
		reuseExistingServer: !isCI,
		timeout: 120_000
	};

	const frontendServer = {
		command: `BACKEND_URL=http://127.0.0.1:${backendPort} pnpm --filter frontend dev --host 127.0.0.1 --port ${frontendPort}`,
		url: `http://127.0.0.1:${frontendPort}`,
		reuseExistingServer: !isCI,
		timeout: 120_000
	};

	return defineConfig({
		testDir: './e2e',
		globalSetup: './e2e/global-setup.ts',
		timeout: 30_000,
		workers: 1,
		fullyParallel: false,
		forbidOnly: isCI,
		retries: isCI ? 2 : 0,
		reporter: isCI ? [['github'], ['html', { open: 'never' }]] : 'list',
		use: {
			baseURL: useDockerStack ? 'http://localhost:5173' : `http://127.0.0.1:${frontendPort}`,
			headless: isCI,
			trace: 'on-first-retry',
			screenshot: 'only-on-failure'
		},
		projects: [isCI ? {
			name: 'chromium',
			grep: isFullRegression ? undefined : /@light/,
			use: { ...devices['Desktop Chrome'] }
		} : {
			name: 'Google Chrome',
			grep: isFullRegression ? undefined : /@light/,
			use: { ...devices['Desktop Chrome'], channel: 'chrome' }, // or 'chrome-beta'
		},],
		// webServer is skipped when the stack is managed externally (e.g. Docker Compose on CI).
		webServer: useDockerStack ? undefined : [backendServer, frontendServer]
	});
}

export default createPlaywrightConfig({
	isCI: !!process.env.CI,
	useDockerStack: process.env.USE_DOCKER_STACK === 'true',
	isFullRegression: process.env.E2E_REGRESSION === 'full'
});
