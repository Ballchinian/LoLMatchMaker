type Doc = Record<string, unknown>;

interface Update {
  $set?: Doc;
  $inc?: Record<string, number>;
  $setOnInsert?: Doc;
}

function isPlainObject(value: unknown): value is Doc {
  if (value === null || typeof value !== 'object') return false;
  return !Array.isArray(value) && !('_bsontype' in value) && !(value instanceof Date);
}

function cloneDoc(doc: Doc): Doc {
  return Object.fromEntries(Object.entries(doc).map(([k, v]) => [k, clone(v)]));
}

function clone(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(clone);
  return isPlainObject(value) ? cloneDoc(value) : value;
}

function matches(doc: Doc, filter: Doc): boolean {
  const same = (a: unknown, b: unknown) => String(a) === String(b);
  return Object.entries(filter).every(([key, wanted]) =>
    isPlainObject(wanted) && Array.isArray(wanted.$in)
      ? wanted.$in.some((v) => same(v, doc[key]))
      : same(wanted, doc[key]),
  );
}

function setPath(doc: Doc, path: string, value: unknown): void {
  const parents = path.split('.');
  const last = parents.pop() ?? path;
  parents.reduce((node, key) => node[key] as Doc, doc)[last] = clone(value);
}

function applyUpdate(doc: Doc, { $set = {}, $inc = {}, $setOnInsert, ...unsupported }: Update): void {
  if (Object.keys(unsupported).length > 0) throw new Error(`Unsupported update: ${Object.keys(unsupported)}`);
  for (const [path, value] of Object.entries($set)) setPath(doc, path, value);
  for (const [path, value] of Object.entries($inc)) doc[path] = Number(doc[path] ?? 0) + value;
}

export function useInMemoryCollection(model: { collection: object }): void {
  const docs: Doc[] = [];
  const find = (filter: Doc) => docs.filter((d) => matches(d, filter)).map(cloneDoc);

  Object.assign(model.collection, {
    find: (filter: Doc) => ({ toArray: async () => find(filter) }),
    findOne: async (filter: Doc) => find(filter)[0] ?? null,
    insertOne: async (doc: Doc) => {
      docs.push(cloneDoc(doc));
      return { acknowledged: true, insertedId: doc._id };
    },
    updateOne: async (filter: Doc, update: Update) => {
      const doc = docs.find((d) => matches(d, filter));
      if (doc) applyUpdate(doc, update);
      return { acknowledged: true, matchedCount: doc ? 1 : 0, modifiedCount: doc ? 1 : 0 };
    },
  });
}
