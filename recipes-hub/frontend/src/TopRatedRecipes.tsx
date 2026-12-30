import React from 'react';
import { gql, useQuery } from '@apollo/client';

interface Recipe {
    id: number;
    title: string;
    description: string | null;
    imageUrl: string | null;
    averageRating: number | null;
}

interface TopRatedRecipesProps {
    onSelect: (id: number) => void;
}

interface TopRatedQueryData {
    topRatedRecipes: Recipe[];
}

const TOP_RATED_QUERY = gql`
  query TopRatedRecipes {
    topRatedRecipes(limit: 10) {
      id
      title
      description
      imageUrl
      averageRating
    }
  }
`;

export function TopRatedRecipes({ onSelect }: TopRatedRecipesProps) {
    const { data, loading, error } = useQuery<TopRatedQueryData>(TOP_RATED_QUERY);
    const recipes = data?.topRatedRecipes ?? [];

    return (
        <section className="top-rated">
            <div className="section-heading">
                <p className="section-kicker">From the community</p>
                <h2>Most Rated Recipes</h2>
            </div>

            {loading && (
                <div className="top-rated-skeletons" aria-label="Loading recipes" role="status">
                    {Array.from({ length: 5 }, (_, index) => (
                        <div className="top-rated-skeleton" key={index}>
                            <span className="skeleton skeleton-image" />
                            <span className="skeleton skeleton-copy" />
                        </div>
                    ))}
                </div>
            )}
            {error && <p className="top-rated-error">{error.message || 'Failed to load recipes.'}</p>}
            {!loading && !error && recipes.length === 0 && <p>No recipes yet.</p>}

            <ol className="top-rated-list">
                {recipes.map((recipe) => (
                    <li
                        key={recipe.id}
                        className="top-rated-item"
                        onClick={() => onSelect(recipe.id)}
                        onKeyDown={(event) => {
                            if (event.key === 'Enter' || event.key === ' ') {
                                event.preventDefault();
                                onSelect(recipe.id);
                            }
                        }}
                        role="button"
                        tabIndex={0}
                    >
                        {recipe.imageUrl && (
                            <img className="top-rated-image" src={recipe.imageUrl} alt={recipe.title} />
                        )}

                        <div className="top-rated-copy">
                            <span className="top-rated-title">{recipe.title}</span>
                            {recipe.description && <span className="top-rated-desc">{recipe.description}</span>}
                            <span className="top-rated-rating">
                                {recipe.averageRating != null ? recipe.averageRating.toFixed(1) : '—'} ★
                            </span>
                        </div>
                    </li>
                ))}
            </ol>

            <style>{`
        .top-rated { max-width: 760px; margin: 0 auto; }
        .section-heading { margin-bottom: 26px; }
        .section-kicker { color: var(--primary); font: 700 0.7rem/1.2 ui-sans-serif, system-ui, sans-serif; letter-spacing: 0.14em; text-transform: uppercase; }
        .top-rated h2 { margin-top: 7px; font-size: clamp(2rem, 5vw, 3.2rem); font-weight: 400; line-height: 1; }
        .top-rated-error { color: #A33F32; }
        .top-rated-list { display: grid; gap: 10px; list-style: decimal; list-style-position: inside; padding-left: 0; }
        .top-rated-skeletons { display: grid; gap: 10px; }
        .top-rated-skeleton { display: flex; align-items: center; gap: 16px; min-height: 110px; padding: 16px 18px; border: 1px solid var(--line); border-radius: 8px; background: var(--card); }
        .skeleton { display: block; border-radius: 5px; background: linear-gradient(90deg, rgba(158, 91, 64, 0.1) 25%, rgba(255, 248, 237, 0.8) 50%, rgba(158, 91, 64, 0.1) 75%); background-size: 200% 100%; animation: skeleton-shimmer 1.5s ease-in-out infinite; }
        .skeleton-image { width: 76px; height: 76px; flex-shrink: 0; border-radius: 6px; }
        .skeleton-copy { width: 70%; height: 42px; }
        @keyframes skeleton-shimmer { from { background-position: 200% 0; } to { background-position: -200% 0; } }
        .top-rated-item { min-width: 0; padding: 16px 18px; border: 1px solid var(--line); border-radius: 8px; background: var(--card); cursor: pointer; }
        .top-rated-item:hover, .top-rated-item:focus-visible { border-color: var(--primary); background: var(--cream); outline: none; }
        .top-rated-item::marker { color: var(--primary); font-weight: 700; }
        .top-rated-item { display: flex; align-items: center; gap: 16px; }
        .top-rated-image { width: 76px; height: 76px; object-fit: cover; border-radius: 6px; flex-shrink: 0; }
        .top-rated-copy { min-width: 0; flex: 1; display: grid; gap: 4px; }
        .top-rated-title { width: fit-content; color: var(--primary); font-weight: 700; }
        .top-rated-item:hover .top-rated-title, .top-rated-item:focus-visible .top-rated-title { color: var(--primary-hover); text-decoration: underline; }
        .top-rated-desc { overflow: hidden; color: var(--muted); font-size: 0.92rem; text-overflow: ellipsis; white-space: nowrap; }
        .top-rated-rating { color: var(--primary); font: 700 0.78rem ui-sans-serif, system-ui, sans-serif; }
        @media (max-width: 600px) { .top-rated-item, .top-rated-skeleton { align-items: flex-start; padding: 13px 12px; } .top-rated-image, .skeleton-image { width: 60px; height: 60px; } .top-rated-desc { white-space: normal; } }
      `}</style>
        </section>
    );
}

