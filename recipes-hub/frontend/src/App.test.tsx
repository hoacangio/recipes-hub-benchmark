import { describe, it, expect, beforeEach, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import { App } from './App';

global.fetch = vi.fn();

// Mock Apollo client to avoid initialization issues in tests
vi.mock('@apollo/client', () => ({
    ApolloClient: vi.fn(),
    InMemoryCache: vi.fn(),
    useQuery: vi.fn(() => ({
        data: null,
        loading: false,
        error: null,
    })),
    gql: vi.fn((query) => query),
}));

describe('App', () => {
    beforeEach(() => {
        vi.clearAllMocks();
    });

    it('renders loading state initially', () => {
        (global.fetch as any).mockImplementation(() => new Promise(() => { }));
        render(<App />);

        expect(screen.getByLabelText('Loading Recipe Hub')).toBeInTheDocument();
    });

    it('loads and displays config after fetch', async () => {
        const mockConfig = { version: '1.0.0', environment: 'test' };
        (global.fetch as any).mockResolvedValueOnce({
            json: async () => mockConfig,
        });

        render(<App />);

        await waitFor(() => {
            expect(screen.getByText(/Recipe Hub v1\.0\.0/)).toBeInTheDocument();
        });
    });

    it('handles config fetch errors gracefully', async () => {
        (global.fetch as any).mockRejectedValueOnce(new Error('Network error'));

        render(<App />);

        await waitFor(() => {
            expect(screen.queryByLabelText('Loading Recipe Hub')).not.toBeInTheDocument();
        });
    });

    it('renders header with title', async () => {
        const mockConfig = { version: '1.0.0', environment: 'test' };
        (global.fetch as any).mockResolvedValueOnce({
            json: async () => mockConfig,
        });

        render(<App />);

        await waitFor(() => {
            expect(screen.getByText('Recipe Hub')).toBeInTheDocument();
            expect(screen.getByText('A table for good food')).toBeInTheDocument();
        });
    });
});
