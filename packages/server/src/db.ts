import postgres from "postgres";

export type Role = "anon" | "portal_importer" | "portal_studio";
/** Values are always sent apart from the text. Objects go in as JSON text and are cast in the statement. */
export type Query = <T = Record<string, unknown>>(text: string, values?: unknown[]) => Promise<T[]>;

export interface Db {
  /** One transaction in one role. The database, not this code, decides what the role may do. */
  as<T>(role: Role, work: (q: Query) => Promise<T>): Promise<T>;
  /** Several statements as the owner of the tables. Only migrations use it. */
  own(text: string): Promise<void>;
  close(): Promise<void>;
}

export function connect(url: string): Db {
  // A pooler in front of the database, such as Supabase's, cannot keep prepared statements.
  const sql = postgres(url, { max: 5, prepare: false, onnotice: () => {} });
  return {
    as: (role, work) =>
      sql.begin(async (tx) => {
        await tx.unsafe(`set local role ${role}`);
        return work(async (text, values) => (await tx.unsafe(text, values as never[])) as never);
      }) as never,
    own: async (text) => void (await sql.begin((tx) => tx.unsafe(text).simple())),
    close: () => sql.end({ timeout: 5 }),
  };
}
