import { makeExecutableSchema } from '@graphql-tools/schema';
import { generateToken } from '../middleware/auth.js';
import type { Comment, GraphQLContext, Rating, Recipe, User } from './types.js';

const typeDefs = `
  type User {
    id: Int!
    email: String!
    username: String!
    avatarUrl: String
    bio: String
    createdAt: String!
  }

  type Recipe {
    id: Int!
    userId: Int!
    title: String!
    description: String
    imageUrl: String
    instructions: String!
    prepTimeMinutes: Int
    cookTimeMinutes: Int
    servings: Int
    ingredients: [Ingredient!]!
    categories: [Category!]!
    ratings: [Rating!]!
    comments: [Comment!]!
    averageRating: Float
    createdAt: String!
  }

  type Ingredient {
    id: Int!
    name: String!
    quantity: Float
    unit: String
  }

  type Category {
    id: Int!
    name: String!
  }

  type Rating {
    id: Int!
    rating: Int!
    user: User!
    createdAt: String!
  }

  type Comment {
    id: Int!
    content: String!
    user: User!
    createdAt: String!
  }

  type Query {
    user(id: Int!): User
    me: User
    recipe(id: Int!): Recipe
    recipes(limit: Int, offset: Int): [Recipe!]!
    searchRecipes(query: String!, limit: Int): [Recipe!]!
    topRatedRecipes(limit: Int): [Recipe!]!
    categories: [Category!]!
  }

  type Mutation {
    signup(email: String!, username: String!, password: String!): AuthPayload!
    login(email: String!, password: String!): AuthPayload!
    createRecipe(input: CreateRecipeInput!): Recipe!
    updateRecipe(id: Int!, input: UpdateRecipeInput!): Recipe!
    deleteRecipe(id: Int!): Boolean!
    addRating(recipeId: Int!, rating: Int!): Rating!
    addComment(recipeId: Int!, content: String!): Comment!
    shareRecipe(recipeId: Int!, userId: Int!): Boolean!
  }

  type AuthPayload {
    token: String!
    user: User!
  }

  input CreateRecipeInput {
    title: String!
    description: String
    imageUrl: String
    instructions: String!
    prepTimeMinutes: Int
    cookTimeMinutes: Int
    servings: Int
    ingredients: [IngredientInput!]!
    categoryIds: [Int!]
  }

  input UpdateRecipeInput {
    title: String
    description: String
    imageUrl: String
    instructions: String
    prepTimeMinutes: Int
    cookTimeMinutes: Int
    servings: Int
    ingredients: [IngredientInput!]
    categoryIds: [Int!]
  }

  input IngredientInput {
    name: String!
    quantity: Float
    unit: String
  }
`;

const resolvers = {
    Query: {
        user: async (_parent: unknown, { id }: { id: number }, { dataSources }: GraphQLContext): Promise<User | null> => {
            return dataSources.users.getById(id);
        },
        me: async (_parent: unknown, _args: unknown, { user, dataSources }: GraphQLContext): Promise<User | null> => {
            if (!user) return null;
            return dataSources.users.getById(user.userId);
        },
        recipes: async (_parent: unknown, { limit = 10, offset = 0 }: { limit?: number; offset?: number }, { dataSources }: GraphQLContext): Promise<Recipe[]> => {
            return dataSources.recipes.list(limit, offset);
        },
        recipe: async (_parent: unknown, { id }: { id: number }, { dataSources }: GraphQLContext): Promise<Recipe | null> => {
            return dataSources.recipes.getById(id);
        },
        searchRecipes: async (_parent: unknown, { query, limit = 20 }: { query: string; limit?: number }, { dataSources }: GraphQLContext): Promise<Recipe[]> => {
            return dataSources.recipes.search(query, limit);
        },
        topRatedRecipes: async (_parent: unknown, { limit = 10 }: { limit?: number }, { dataSources }: GraphQLContext): Promise<Recipe[]> => {
            return dataSources.recipes.topRated(limit);
        },
        categories: async (_parent: unknown, _args: unknown, { dataSources }: GraphQLContext) => {
            return dataSources.categories.listAll();
        }
    },
    Recipe: {
        ingredients: async (recipe: Recipe, _args: unknown, { dataSources }: GraphQLContext) => {
            return dataSources.recipes.getIngredients(recipe.id);
        },
        categories: async (recipe: Recipe, _args: unknown, { dataSources }: GraphQLContext) => {
            return dataSources.recipes.getCategories(recipe.id);
        },
        // Ratings and comments are out of scope for the search MVP.
        ratings: (): Rating[] => [],
        comments: (): Comment[] => [],
        averageRating: async (recipe: Recipe, _args: unknown, { dataSources }: GraphQLContext): Promise<number | null> => {
            return dataSources.recipes.getAverageRating(recipe.id);
        }
    },
    Mutation: {
        signup: async (_parent: unknown, { email, username, password }: { email: string; username: string; password: string }, { dataSources }: GraphQLContext) => {
            const bcrypt = await import('bcryptjs');
            const hash = await bcrypt.default.hash(password, 10);
            const user = await dataSources.users.create(email, username, hash);
            const token = generateToken(user.id, user.email);
            return { token, user };
        }
    }
};

export const schema = makeExecutableSchema({
    typeDefs,
    resolvers
});
