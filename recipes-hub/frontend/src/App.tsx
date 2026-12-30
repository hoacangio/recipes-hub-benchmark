import React from 'react';
import { TopRatedRecipes } from './TopRatedRecipes';
import { RecipeDetails } from './RecipeDetails';

interface AppConfig {
    version: string;
    environment: string;
    commitHash?: string;
}

export function App() {
    const [config, setConfig] = React.useState<AppConfig | null>(null);
    const [loading, setLoading] = React.useState(true);
    const [selectedRecipeId, setSelectedRecipeId] = React.useState<number | null>(null);

    React.useEffect(() => {
        fetch('/config')
            .then(res => res.json())
            .then(data => {
                setConfig(data);
                setLoading(false);
            })
            .catch(err => {
                console.error('Failed to load config:', err);
                setLoading(false);
            });
    }, []);

    if (loading) {
        return (
            <div className="container app-status">
                <div className="app-loading" aria-label="Loading Recipe Hub" role="status">
                    <span className="skeleton skeleton-kicker" />
                    <span className="skeleton skeleton-title" />
                    <span className="skeleton skeleton-line" />
                </div>
            </div>
        );
    }

    return (
        <div className="container">
            <header className="header">
                <p className="eyebrow">A table for good food</p>
                <h1>Recipe Hub</h1>
                <p className="header-intro">Keep the recipes worth passing around.</p>
                <p className="header-note">Discover and share the best recipes from around the world.</p>
            </header>

            <main className="main">
                {selectedRecipeId != null ? (
                    <RecipeDetails recipeId={selectedRecipeId} onBack={() => setSelectedRecipeId(null)} />
                ) : (
                    <TopRatedRecipes onSelect={setSelectedRecipeId} />
                )}
            </main>

            {config && (
                <footer className="footer">
                    <p>
                        Recipe Hub v{config.version} • {config.environment}
                        {config.commitHash && ` • ${config.commitHash}`}
                    </p>
                </footer>
            )}


            <style>{`
                :root {
                    --primary: #9E5B40;
                    --primary-hover: #7F432E;
                    --ink: #33251F;
                    --muted: #806E64;
                    --cream: #FFF8ED;
                    --paper: #F4E9D8;
                    --line: #E3D4C2;
                    --card: rgba(255, 252, 246, 0.86);
                }
                * { margin: 0; padding: 0; box-sizing: border-box; }
                body { min-width: 320px; overflow-x: hidden; background: var(--paper); color: var(--ink); font-family: Georgia, 'Times New Roman', serif; line-height: 1.6; }
                button { font: inherit; }
                .container { width: min(100%, 1280px); min-height: 100vh; margin: 0 auto; padding: 28px clamp(16px, 4vw, 48px); }
                .header { padding: 42px 0 36px; border-bottom: 1px solid var(--line); }
                .eyebrow { color: var(--primary); font: 700 0.75rem/1.2 ui-sans-serif, system-ui, sans-serif; letter-spacing: 0.16em; text-transform: uppercase; }
                .header h1 { margin-top: 8px; color: var(--primary); font-size: clamp(2.8rem, 7vw, 5.5rem); font-weight: 400; letter-spacing: -0.04em; line-height: 0.95; }
                .header-intro { max-width: 28rem; margin-top: 18px; color: var(--muted); font-size: 1.15rem; }
                .main { padding: 52px 0; }
                .footer { padding: 20px 0; border-top: 1px solid var(--line); color: var(--muted); font: 0.75rem ui-sans-serif, system-ui, sans-serif; letter-spacing: 0.04em; text-transform: uppercase; }
                .app-status { display: grid; min-height: 100vh; place-items: center; }
                .app-loading { width: min(100%, 420px); display: grid; gap: 14px; }
                .skeleton { display: block; border-radius: 5px; background: linear-gradient(90deg, rgba(158, 91, 64, 0.1) 25%, rgba(255, 248, 237, 0.8) 50%, rgba(158, 91, 64, 0.1) 75%); background-size: 200% 100%; animation: skeleton-shimmer 1.5s ease-in-out infinite; }
                .skeleton-kicker { width: 130px; height: 10px; }
                .skeleton-title { width: min(100%, 330px); height: 64px; }
                .skeleton-line { width: 220px; height: 16px; }
                @keyframes skeleton-shimmer { from { background-position: 200% 0; } to { background-position: -200% 0; } }
                @media (max-width: 600px) { .container { padding-block: 20px; } .header { padding: 30px 0; } .main { padding: 34px 0; } }
      `}</style>
        </div>
    );
}

