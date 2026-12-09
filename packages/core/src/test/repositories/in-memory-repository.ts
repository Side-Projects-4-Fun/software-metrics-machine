import type { Repository } from '../../index';

export class InMemoryRepository<Item> implements Repository<Item> {
  private items: Item[] = [];

  async save(item: Item): Promise<void> {
    this.items = [item];
  }

  async saveAll(items: Item[]): Promise<void> {
    this.items = [...items];
  }

  async load(): Promise<Item | null> {
    return this.items.length > 0 ? this.items[0] : null;
  }

  async loadAll(): Promise<Item[]> {
    return [...this.items];
  }

  async delete(): Promise<void> {
    this.items = [];
  }

  async exists(): Promise<boolean> {
    return this.items.length > 0;
  }
}
