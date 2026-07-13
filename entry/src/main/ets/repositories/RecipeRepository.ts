import { Recipe, RecipeSourceType } from '../models/Recipe';
import { Tag } from '../models/Tag';
import StorageHelper from '../utils/StorageHelper';
import { generateId } from '../utils/IdGenerator';

const STORAGE_KEY = 'recipes';

class RecipeRepository {
  private static instance: RecipeRepository;
  private cache: Recipe[] | null = null;

  private cloneRecipe(recipe: Recipe): Recipe {
    return {
      id: recipe.id,
      title: recipe.title,
      content: recipe.content,
      tagIds: recipe.tagIds,
      sourceType: recipe.sourceType,
      createdAt: recipe.createdAt,
      updatedAt: recipe.updatedAt,
      lastOpenedAt: recipe.lastOpenedAt,
      isFavorite: recipe.isFavorite,
    };
  }

  static getInstance(): RecipeRepository {
    if (!RecipeRepository.instance) {
      RecipeRepository.instance = new RecipeRepository();
    }
    return RecipeRepository.instance;
  }

  private async loadAll(): Promise<Recipe[]> {
    if (this.cache !== null) {
      return this.cache;
    }
    const storage = StorageHelper.getInstance();
    this.cache = await storage.getObject<Recipe[]>(STORAGE_KEY, []);
    return this.cache;
  }

  private async persist(): Promise<void> {
    if (this.cache === null) {
      return;
    }
    const storage = StorageHelper.getInstance();
    await storage.setObject(STORAGE_KEY, this.cache);
  }

  async create(title: string, content: string, tagIds: string[], sourceType?: RecipeSourceType): Promise<Recipe> {
    const now = Date.now();
    const recipe: Recipe = {
      id: generateId(),
      title,
      content,
      tagIds,
      sourceType: sourceType ?? 'manual',
      createdAt: now,
      updatedAt: now,
      lastOpenedAt: now,
      isFavorite: false,
    };
    const list = await this.loadAll();
    list.unshift(recipe);
    this.cache = list;
    await this.persist();
    // Fix 7: 返回浅拷贝防止外部修改缓存
    return this.cloneRecipe(recipe);
  }

  async update(recipe: Recipe): Promise<void> {
    const list = await this.loadAll();
    const index = list.findIndex((r) => r.id === recipe.id);
    if (index !== -1) {
      recipe.updatedAt = Date.now();
      list[index] = recipe;
      this.cache = list;
      await this.persist();
    }
  }

  async delete(id: string): Promise<void> {
    const list = await this.loadAll();
    const filtered = list.filter((r) => r.id !== id);
    this.cache = filtered;
    await this.persist();
  }

  async getById(id: string): Promise<Recipe | undefined> {
    const list = await this.loadAll();
    const recipe = list.find((r) => r.id === id);
    // Fix 7: 返回浅拷贝防止外部修改缓存
    return recipe ? this.cloneRecipe(recipe) : undefined;
  }

  // Fix 7: listAll 返回浅拷贝数组，防止外部修改缓存
  async listAll(): Promise<Recipe[]> {
    const list = await this.loadAll();
    return list.map((r) => this.cloneRecipe(r));
  }

  async updateLastOpenedAt(id: string): Promise<void> {
    const list = await this.loadAll();
    const recipe = list.find((r) => r.id === id);
    if (recipe) {
      recipe.lastOpenedAt = Date.now();
      this.cache = list;
      await this.persist();
    }
  }

  async search(query: string, tags?: Tag[]): Promise<Recipe[]> {
    const list = await this.loadAll();
    const q = query.toLowerCase();
    const matchingTagIds: string[] = tags
      ? tags.filter((t) => t.name.toLowerCase().includes(q)).map((t) => t.id)
      : [];
    return list.filter((r) => {
      if (r.title.toLowerCase().includes(q)) {
        return true;
      }
      if (r.content.toLowerCase().includes(q)) {
        return true;
      }
      if (matchingTagIds.length > 0 && r.tagIds.some((tid) => matchingTagIds.includes(tid))) {
        return true;
      }
      return false;
    }).map((r) => this.cloneRecipe(r));
  }

  async searchByTag(tagIds: string[]): Promise<Recipe[]> {
    const list = await this.loadAll();
    if (tagIds.length === 0) {
      return list.map((r) => this.cloneRecipe(r));
    }
    return list.filter((r) => tagIds.some((tid) => r.tagIds.includes(tid))).map((r) => this.cloneRecipe(r));
  }

  async searchAll(query: string, tagIds: string[], tags?: Tag[]): Promise<Recipe[]> {
    let list = await this.loadAll();
    if (query) {
      const q = query.toLowerCase();
      // 搜索匹配的标签 ID（按标签名称搜索）
      const matchingTagIds: string[] = tags
        ? tags.filter((t) => t.name.toLowerCase().includes(q)).map((t) => t.id)
        : [];
      list = list.filter((r) => {
        if (r.title.toLowerCase().includes(q)) {
          return true;
        }
        if (r.content.toLowerCase().includes(q)) {
          return true;
        }
        // 配方标签匹配搜索关键词中的标签名
        if (matchingTagIds.length > 0 && r.tagIds.some((tid) => matchingTagIds.includes(tid))) {
          return true;
        }
        return false;
      });
    }
    if (tagIds.length > 0) {
      list = list.filter((r) => tagIds.some((tid) => r.tagIds.includes(tid)));
    }
    return list.map((r) => this.cloneRecipe(r));
  }

  async sortByLastOpened(recipes: Recipe[]): Promise<Recipe[]> {
    return [...recipes].sort((a, b) => b.lastOpenedAt - a.lastOpenedAt);
  }

  clearCache(): void {
    this.cache = null;
  }
}

export default RecipeRepository;
