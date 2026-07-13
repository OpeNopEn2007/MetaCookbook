export type RecipeSourceType = 'manual' | 'camera' | 'album';

export interface Recipe {
  id: string;
  title: string;
  content: string;
  tagIds: string[];
  sourceType: RecipeSourceType;
  createdAt: number;
  updatedAt: number;
  lastOpenedAt: number;
  isFavorite: boolean;
}
