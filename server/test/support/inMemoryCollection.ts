import type { Model } from 'mongoose';

type Doc = Record<string, any>;

function clone(value: any): any {
  if (Array.isArray(value)) return value.map(clone);
  if (value === null || typeof value !== 'object' || value._bsontype || value instanceof Date) return value;
  return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, clone(v)]));
}

function matches(doc: Doc, filter: Doc): boolean {
  const same = (a: unknown, b: unknown) => String(a) === String(b);
  return Object.entries(filter).every(([key, wanted]) =>
    wanted?.$in ? wanted.$in.some((v: unknown) => same(v, doc[key])) : same(wanted, doc[key]),
  );
}

function setPath(doc: Doc, path: string, value: unknown): void {
  const keys = path.split('.');
  const last = keys.pop()!;
  keys.reduce((node, key) => node[key], doc)[last] = clone(value);
}

function applyUpdate(doc: Doc, { $set = {}, $inc = {}, $setOnInsert, ...unsupported }: Doc): void {
  if (Object.keys(unsupported).length > 0) throw new Error(`Unsupported update: ${Object.keys(unsupported)}`);
  for (const [path, value] of Object.entries($set)) setPath(doc, path, value);
  for (const [path, value] of Object.entries($inc)) doc[path] = (doc[path] ?? 0) + (value as number);
}

export function useInMemoryCollection(model: Model<any, any, any>): void {
  const docs: Doc[] = [];
  const find = (filter: Doc) => docs.filter((d) => matches(d, filter)).map(clone);

  Object.assign(model.collection, {
    find: (filter: Doc) => ({ toArray: async () => find(filter) }),
    findOne: async (filter: Doc) => find(filter)[0] ?? null,
    insertOne: async (doc: Doc) => {
      docs.push(clone(doc));
      return { acknowledged: true, insertedId: doc._id };
    },
    updateOne: async (filter: Doc, update: Doc) => {
      const doc = docs.find((d) => matches(d, filter));
      if (doc) applyUpdate(doc, update);
      return { acknowledged: true, matchedCount: doc ? 1 : 0, modifiedCount: doc ? 1 : 0 };
    },
  });
}
