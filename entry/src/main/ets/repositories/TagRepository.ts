import { Tag } from '../models/Tag';
import StorageHelper from '../utils/StorageHelper';
import { generateId } from '../utils/IdGenerator';
import { getRandomColorToken } from '../theme/TagColorToken';

const STORAGE_KEY = 'tags';

class TagRepository {
  private static instance: TagRepository;
  private cache: Tag[] | null = null;

  private cloneTag(tag: Tag): Tag {
    return {
      id: tag.id,
      name: tag.name,
      colorToken: tag.colorToken,
      createdAt: tag.createdAt,
      updatedAt: tag.updatedAt,
    };
  }

  static getInstance(): TagRepository {
    if (!TagRepository.instance) {
      TagRepository.instance = new TagRepository();
    }
    return TagRepository.instance;
  }

  private async loadAll(): Promise<Tag[]> {
    if (this.cache !== null) {
      return this.cache;
    }
    const storage = StorageHelper.getInstance();
    this.cache = await storage.getObject<Tag[]>(STORAGE_KEY, []);
    return this.cache;
  }

  private async persist(): Promise<void> {
    if (this.cache === null) {
      return;
    }
    const storage = StorageHelper.getInstance();
    await storage.setObject(STORAGE_KEY, this.cache);
  }

  // Fix 6: 标签同名复用做大小写和空白归一化
  async getOrCreateByName(name: string): Promise<Tag> {
    const trimmed = name.trim();
    const normalized = trimmed.toLowerCase();
    const list = await this.loadAll();
    // Fix 6: 对比时使用归一化名称
    const existing = list.find((t) => t.name.toLowerCase() === normalized);
    if (existing) {
      // Fix 7: 返回浅拷贝
      return this.cloneTag(existing);
    }
    const now = Date.now();
    const tag: Tag = {
      id: generateId(),
      name: trimmed,
      colorToken: getRandomColorToken(),
      createdAt: now,
      updatedAt: now,
    };
    this.cache = list.concat([tag]);
    await this.persist();
    return this.cloneTag(tag);
  }

  async getById(id: string): Promise<Tag | undefined> {
    const list = await this.loadAll();
    const tag = list.find((t) => t.id === id);
    // Fix 7: 返回浅拷贝
    return tag ? this.cloneTag(tag) : undefined;
  }

  // Fix 7: listAll 返回浅拷贝数组
  async listAll(): Promise<Tag[]> {
    const list = await this.loadAll();
    return list.map((t) => this.cloneTag(t));
  }

  async getByIds(ids: string[]): Promise<Tag[]> {
    const list = await this.loadAll();
    return list.filter((t) => ids.includes(t.id)).map((t) => this.cloneTag(t));
  }

  async deleteUnused(usedTagIds: string[]): Promise<void> {
    const list = await this.loadAll();
    this.cache = list.filter((t) => usedTagIds.includes(t.id));
    await this.persist();
  }

  clearCache(): void {
    this.cache = null;
  }
}

export default TagRepository;
