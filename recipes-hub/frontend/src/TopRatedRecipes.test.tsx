import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import * as apolloClient from '@apollo/client';
import { TopRatedRecipes } from './TopRatedRecipes';

// Mock @apollo/client useQuery hook
vi.mock('@apollo/client', async () => {
    const actual = await vi.importActual('@apollo/client');
    return {
        ...actual,
        useQuery: vi.fn(),
    };
});

describe('TopRatedRecipes', () => {
    const mockOnSelect = vi.fn();
    const mockRecipes = [
        {
            id: 1,
            title: 'Pasta Carbonara',
            description: 'Classic Italian pasta',
            imageUrl: 'https://example.com/pasta.jpg',
            averageRating: 4.5,
        },
        {
            id: 2,
            title: 'Margherita Pizza',
            description: 'Fresh pizza',
            imageUrl: 'https://example.com/pizza.jpg',
            averageRating: 4.2,
        },
    ];

    beforeEach(() => {
        mockOnSelect.mockClear();
        vi.clearAllMocks();
    });

    it('renders loading state', () => {
        (apolloClient as any).useQuery.mockReturnValueOnce({
            data: null,
            loading: true,
            error: null,
        });

        render(<TopRatedRecipes onSelect={mockOnSelect} />);

        expect(screen.getByLabelText('Loading recipes')).toBeInTheDocument();
    });

    it('displays recipes when data loads', () => {
        (apolloClient as any).useQuery.mockReturnValueOnce({
            data: { topRatedRecipes: mockRecipes },
            loading: false,
            error: null,
        });

        render(<TopRatedRecipes onSelect={mockOnSelect} />);

        expect(screen.getByText('Pasta Carbonara')).toBeInTheDocument();
        expect(screen.getByText('Margherita Pizza')).toBeInTheDocument();
        expect(screen.getByText('Classic Italian pasta')).toBeInTheDocument();
    });

    it('displays error message on failure', () => {
        const errorMessage = 'Failed to fetch recipes';
        (apolloClient as any).useQuery.mockReturnValueOnce({
            data: null,
            loading: false,
            error: new Error(errorMessage),
        });

        render(<TopRatedRecipes onSelect={mockOnSelect} />);

        expect(screen.getByText(errorMessage)).toBeInTheDocument();
    });

    it('calls onSelect when recipe item is clicked', async () => {
        (apolloClient as any).useQuery.mockReturnValueOnce({
            data: { topRatedRecipes: mockRecipes },
            loading: false,
            error: null,
        });

        const user = userEvent.setup();
        render(<TopRatedRecipes onSelect={mockOnSelect} />);

        const firstRecipe = screen.getByText('Pasta Carbonara').closest('li');
        await user.click(firstRecipe!);

        expect(mockOnSelect).toHaveBeenCalledWith(1);
    });

    it('calls onSelect when recipe item is activated via keyboard', async () => {
        (apolloClient as any).useQuery.mockReturnValueOnce({
            data: { topRatedRecipes: mockRecipes },
            loading: false,
            error: null,
        });

        const user = userEvent.setup();
        render(<TopRatedRecipes onSelect={mockOnSelect} />);

        const firstRecipe = screen.getByText('Pasta Carbonara').closest('li');
        firstRecipe?.focus();
        await user.keyboard('{Enter}');

        expect(mockOnSelect).toHaveBeenCalledWith(1);
    });

    it('shows message when no recipes available', () => {
        (apolloClient as any).useQuery.mockReturnValueOnce({
            data: { topRatedRecipes: [] },
            loading: false,
            error: null,
        });

        render(<TopRatedRecipes onSelect={mockOnSelect} />);

        expect(screen.getByText('No recipes yet.')).toBeInTheDocument();
    });

    it('displays rating as fixed decimal', () => {
        (apolloClient as any).useQuery.mockReturnValueOnce({
            data: { topRatedRecipes: mockRecipes },
            loading: false,
            error: null,
        });

        render(<TopRatedRecipes onSelect={mockOnSelect} />);

        expect(screen.getByText('4.5 ★')).toBeInTheDocument();
        expect(screen.getByText('4.2 ★')).toBeInTheDocument();
    });

    it('displays dash when rating is null', () => {
        const recipesWithoutRating = [
            {
                id: 3,
                title: 'New Recipe',
                description: null,
                imageUrl: null,
                averageRating: null,
            },
        ];

        (apolloClient as any).useQuery.mockReturnValueOnce({
            data: { topRatedRecipes: recipesWithoutRating },
            loading: false,
            error: null,
        });

        render(<TopRatedRecipes onSelect={mockOnSelect} />);

        expect(screen.getByText('— ★')).toBeInTheDocument();
    });
});
