import { CustomCategory, CustomCategoryType } from '@/domain/models';
import { CustomCategoryRepository } from '@/data/repositories/customCategoryRepository';

export class CustomCategoryService {
  constructor(private customCategoryRepo: CustomCategoryRepository) {}

  async getCustomCategories(): Promise<CustomCategory[]> {
    return this.customCategoryRepo.getAll();
  }

  async findOrCreate(params: {
    name: string;
    type?: CustomCategoryType;
  }): Promise<CustomCategory> {
    const trimmed = params.name.trim();
    if (!trimmed) {
      throw new Error('Custom category name is required.');
    }
    return this.customCategoryRepo.findOrCreate({
      name: trimmed,
      type: params.type ?? 'both',
    });
  }

  async deleteCustomCategory(id: string): Promise<void> {
    await this.customCategoryRepo.delete(id);
  }
}
