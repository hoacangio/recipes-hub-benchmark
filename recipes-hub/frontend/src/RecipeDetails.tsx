import React from 'react';
import { gql, useQuery } from '@apollo/client';

interface Ingredient {
    id: number;
    name: string;
    quantity: number | null;
    unit: string | null;
}

interface Category {
    id: number;
    name: string;
}

interface RecipeDetail {
    id: number;
    title: string;
    description: string | null;
    imageUrl: string | null;
    instructions: string;
    prepTimeMinutes: number | null;
    cookTimeMinutes: number | null;
    servings: number | null;
    averageRating: number | null;
    ingredients: Ingredient[];
    categories: Category[];
}

interface RecipeDetailsProps {
    recipeId: number;
    onBack: () => void;
}

interface RecipeQueryData {
    recipe: RecipeDetail | null;
}

interface RecipeQueryVariables {
    id: number;
}

const RECIPE_QUERY = gql`
  query Recipe($id: Int!) {
    recipe(id: $id) {
      id
      title
      description
      imageUrl
      instructions
      prepTimeMinutes
      cookTimeMinutes
      servings
      averageRating
      ingredients {
        id
        name
        quantity
        unit
      }
      categories {
        id
        name
      }
    }
  }
`;

export function RecipeDetails({ recipeId, onBack }: RecipeDetailsProps) {
    const { data, loading, error } = useQuery<RecipeQueryData, RecipeQueryVariables>(RECIPE_QUERY, {
        variables: { id: recipeId }
    });
    const recipe = data?.recipe ?? null;

    return (
        <section className="recipe-details">
            <button className="back-button" onClick={onBack}>← Back to list</button>

            {loading && (
                <div className="details-skeletons" aria-label="Loading recipe details" role="status">
                    <span className="skeleton skeleton-detail-title" />
                    <span className="skeleton skeleton-detail-image" />
                    <span className="skeleton skeleton-detail-line" />
                    <span className="skeleton skeleton-detail-line skeleton-detail-line-short" />
                    <span className="skeleton skeleton-detail-block" />
                </div>
            )}
            {error && <p className="details-error">{error.message || 'Failed to load recipe.'}</p>}
            {!loading && !error && !recipe && <p>Recipe not found.</p>}

            {recipe && (
                <>
                    <h2>{recipe.title}</h2>
                    {recipe.imageUrl && (
                        <img className="details-image" src={recipe.imageUrl} alt={recipe.title} />
                    )}
                    {recipe.description && <p className="details-desc">{recipe.description}</p>}

                    <div className="details-meta">
                        {recipe.prepTimeMinutes != null && <span>Prep: {recipe.prepTimeMinutes}m</span>}
                        {recipe.cookTimeMinutes != null && <span>Cook: {recipe.cookTimeMinutes}m</span>}
                        {recipe.servings != null && <span>Servings: {recipe.servings}</span>}
                        <span>Rating: {recipe.averageRating != null ? recipe.averageRating.toFixed(1) : '—'} ★</span>
                    </div>

                    {recipe.categories.length > 0 && (
                        <p className="details-categories">{recipe.categories.map((c) => c.name).join(', ')}</p>
                    )}

                    <h3>Ingredients</h3>
                    <ul className="details-ingredients">
                        {recipe.ingredients.map((i) => (
                            <li key={i.id}>
                                {i.quantity != null && `${i.quantity} `}
                                {i.unit && `${i.unit} `}
                                {i.name}
                            </li>
                        ))}
                    </ul>

                    <h3>Instructions</h3>
                    <p className="details-instructions">{recipe.instructions}</p>
                </>
            )}

            <style>{`
        .recipe-details { max-width: 760px; margin: 0 auto; }
        .details-skeletons { display: grid; gap: 16px; }
        .skeleton { display: block; border-radius: 5px; background: linear-gradient(90deg, rgba(158, 91, 64, 0.1) 25%, rgba(255, 248, 237, 0.8) 50%, rgba(158, 91, 64, 0.1) 75%); background-size: 200% 100%; animation: skeleton-shimmer 1.5s ease-in-out infinite; }
        .skeleton-detail-title { width: 68%; height: 70px; }
        .skeleton-detail-image { width: 100%; height: 300px; border-radius: 8px; }
        .skeleton-detail-line { width: 85%; height: 20px; }
        .skeleton-detail-line-short { width: 52%; }
        .skeleton-detail-block { width: 100%; height: 150px; margin-top: 14px; }
        @keyframes skeleton-shimmer { from { background-position: 200% 0; } to { background-position: -200% 0; } }
        .back-button { margin-bottom: 28px; padding: 9px 14px; border: 1px solid var(--line); border-radius: 999px; background: var(--cream); color: var(--primary); cursor: pointer; font: 700 0.8rem ui-sans-serif, system-ui, sans-serif; }
        .back-button:hover, .back-button:focus-visible { border-color: var(--primary); background: var(--primary); color: var(--cream); }
        .recipe-details h2 { margin-bottom: 20px; font-size: clamp(2.5rem, 7vw, 4.8rem); font-weight: 400; line-height: 0.98; }
        .recipe-details h3 { margin: 32px 0 12px; color: var(--primary); font: 700 0.76rem ui-sans-serif, system-ui, sans-serif; letter-spacing: 0.14em; text-transform: uppercase; }
        .details-error { color: #A33F32; }
        .details-image { width: 100%; height: 300px; object-fit: cover; border-radius: 8px; margin-bottom: 20px; }
        .details-desc { max-width: 48rem; color: var(--muted); font-size: 1.15rem; margin-bottom: 18px; }
        .details-meta { display: flex; gap: 10px; margin-bottom: 12px; flex-wrap: wrap; }
        .details-meta span, .details-categories { padding: 6px 10px; border-radius: 999px; background: #EADAC5; color: var(--primary-hover); font: 700 0.72rem ui-sans-serif, system-ui, sans-serif; }
        .details-categories { display: inline-block; margin-bottom: 8px; }
        .details-ingredients { display: grid; gap: 8px; padding-left: 20px; color: var(--ink); }
        .details-ingredients li::marker { color: var(--primary); }
        .details-instructions { white-space: pre-wrap; line-height: 1.8; }
        @media (max-width: 600px) { .details-image, .skeleton-detail-image { height: 220px; } .skeleton-detail-title { height: 48px; } }
      `}</style>
        </section>
    );
}
