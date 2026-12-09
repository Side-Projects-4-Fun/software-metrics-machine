export interface Repository<Item> {
  save(item: Item): Promise<void>;

  saveAll(items: Item[]): Promise<void>;

  load(): Promise<Item | null>;

  loadAll(): Promise<Item[]>;

  delete(): Promise<void>;

  exists(): Promise<boolean>;
}
