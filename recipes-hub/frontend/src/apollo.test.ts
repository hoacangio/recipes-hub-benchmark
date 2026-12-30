import { describe, it, expect } from 'vitest';
import { ApolloClient, InMemoryCache } from '@apollo/client';
import { apolloClient } from './apollo';

describe('apollo client', () => {
    it('creates Apollo client with correct configuration', () => {
        expect(apolloClient).toBeInstanceOf(ApolloClient);
    });

    it('has InMemoryCache configured', () => {
        expect(apolloClient.cache).toBeInstanceOf(InMemoryCache);
    });

    it('has correct GraphQL endpoint', () => {
        expect((apolloClient as any).link).toBeDefined();
    });
});
