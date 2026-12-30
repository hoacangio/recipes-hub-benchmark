import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import * as apolloClient from '@apollo/client';
import { RecipeDetails } from './RecipeDetails';
import '@testing-library/jest-dom/vitest';

// Mock @apollo/client useQuery hook
vi.mock('@apollo/client', async () => {
    const actual = await vi.importActual('@apollo/client');
    return {
        ...actual,
        useQuery: vi.fn(),
    };
});

describe('RecipeDetails', () => {
    const mockOnBack = vi.fn();
    const mockRecipe = {
        id: 1,
        title: 'Spaghetti Aglio e Olio',
        description: 'Simple garlic and oil pasta',
        imageUrl: 'https://example.com/aglio.jpg',
        instructions: 'Boil pasta.\nHeat oil with garlic.\nCombine and serve.',
        prepTimeMinutes: 5,
        cookTimeMinutes: 15,
        servings: 2,
        averageRating: 4.8,
        ingredients: [
            { id: 1, name: 'Spaghetti', quantity: 400, unit: 'g' },
            { id: 2, name: 'Garlic', quantity: 4, unit: 'cloves' },
            { id: 3, name: 'Olive oil', quantity: 100, unit: 'ml' },
        ],
        categories: [
            { id: 1, name: 'Italian' },
            { id: 2, name: 'Pasta' },
        ],
    };

    beforeEach(() => {
        mockOnBack.mockClear();
        vi.clearAllMocks();
    });

    it('renders loading state', () => {
        (apolloClient as any).useQuery.mockReturnValueOnce({
            data: null,
            loading: true,
            error: null,
        });

        render(<RecipeDetails recipeId={1} onBack={mockOnBack} />);

        expect(screen.getByLabelText('Loading recipe details')).toBeInTheDocument();
    });

    it('displays recipe details when data loads', () => {
        (apolloClient as any).useQuery.mockReturnValueOnce({
            data: { recipe: mockRecipe },
            loading: false,
            error: null,
        });

        render(<RecipeDetails recipeId={1} onBack={mockOnBack} />);

        expect(screen.getByText('Spaghetti Aglio e Olio')).toBeInTheDocument();
        expect(screen.getByText('Simple garlic and oil pasta')).toBeInTheDocument();
        expect(screen.getByText('Prep: 5m')).toBeInTheDocument();
        expect(screen.getByText('Cook: 15m')).toBeInTheDocument();
        expect(screen.getByText('Servings: 2')).toBeInTheDocument();
        expect(screen.getByText('Rating: 4.8 ★')).toBeInTheDocument();
    });

    it('displays error message on failure', () => {
        (apolloClient as any).useQuery.mockReturnValueOnce({
            data: null,
            loading: false,
            error: new Error('Network error'),
        });

        render(<RecipeDetails recipeId={1} onBack={mockOnBack} />);

        expect(screen.getByText('Network error')).toBeInTheDocument();
    });

    it('shows message when recipe not found', () => {
        (apolloClient as any).useQuery.mockReturnValueOnce({
            data: { recipe: null },
            loading: false,
            error: null,
        });

        render(<RecipeDetails recipeId={999} onBack={mockOnBack} />);

        expect(screen.getByText('Recipe not found.')).toBeInTheDocument();
    });

    it('calls onBack when back button is clicked', async () => {
        (apolloClient as any).useQuery.mockReturnValueOnce({
            data: { recipe: mockRecipe },
            loading: false,
            error: null,
        });

        const user = userEvent.setup();
        render(<RecipeDetails recipeId={1} onBack={mockOnBack} />);

        const backButton = screen.getByText('← Back to list');
        await user.click(backButton);

        expect(mockOnBack).toHaveBeenCalled();
    });

    it('displays all ingredients with quantity and unit', () => {
        (apolloClient as any).useQuery.mockReturnValueOnce({
            data: { recipe: mockRecipe },
            loading: false,
            error: null,
        });

        render(<RecipeDetails recipeId={1} onBack={mockOnBack} />);

        expect(screen.getByText('400 g Spaghetti')).toBeInTheDocument();
        expect(screen.getByText('4 cloves Garlic')).toBeInTheDocument();
        expect(screen.getByText('100 ml Olive oil')).toBeInTheDocument();
    });

    it('displays categories', () => {
        (apolloClient as any).useQuery.mockReturnValueOnce({
            data: { recipe: mockRecipe },
            loading: false,
            error: null,
        });

        render(<RecipeDetails recipeId={1} onBack={mockOnBack} />);

        expect(screen.getByText(/Italian, Pasta/)).toBeInTheDocument();
    });

    it('displays instructions with preserved formatting', () => {
        (apolloClient as any).useQuery.mockReturnValueOnce({
            data: { recipe: mockRecipe },
            loading: false,
            error: null,
        });

        render(<RecipeDetails recipeId={1} onBack={mockOnBack} />);

        expect(screen.getByText(/Boil pasta/)).toBeInTheDocument();
        expect(screen.getByText(/Heat oil with garlic/)).toBeInTheDocument();
        expect(screen.getByText(/Combine and serve/)).toBeInTheDocument();
    });

    it('passes correct recipeId to useQuery', () => {
        (apolloClient as any).useQuery.mockReturnValueOnce({
            data: { recipe: mockRecipe },
            loading: false,
            error: null,
        });

        render(<RecipeDetails recipeId={42} onBack={mockOnBack} />);

        expect((apolloClient as any).useQuery).toHaveBeenCalledWith(
            expect.anything(),
            { variables: { id: 42 } }
        );
    });

    it('handles ingredients without quantity or unit', () => {
        const recipeWithoutQuantities = {
            ...mockRecipe,
            ingredients: [
                { id: 1, name: 'Salt', quantity: null, unit: null },
                { id: 2, name: 'Pepper', quantity: 2, unit: null },
            ],
        };

        (apolloClient as any).useQuery.mockReturnValueOnce({
            data: { recipe: recipeWithoutQuantities },
            loading: false,
            error: null,
        });

        render(<RecipeDetails recipeId={1} onBack={mockOnBack} />);

        expect(screen.getByText('Salt')).toBeInTheDocument();
        expect(screen.getByText('2 Pepper')).toBeInTheDocument();
    });
});
