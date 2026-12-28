import postgres from "postgres";

/** `portal_studio` and `portal_person` are always a certain person as well. */
export type Role = "anon" | "portal_importer" | "portal_studio" | "portal_person" | "portal_door" | "portal_sender";
/** Values are always sent apart from the text. Objects go in as JSON text and are cast in the statement. */
export type Query = <T = Record<string, unknown>>(text: string, values?: unknown[]) => Promise<T[]>;

export interface Db {
  /** One transaction in one role, for one person. The database, not this code, decides what that lets through. */
  as<T>(role: Role, work: (q: Query) => Promise<T>, person?: string): Promise<T>;
  /** One transaction as the owner of the tables, who sees everything as it was at one moment. Only backups use it. */
  owner<T>(work: (q: Query) => Promise<T>): Promise<T>;
  /** Several statements as the owner of the tables. Only migrations use it. */
  own(text: string): Promise<void>;
  close(): Promise<void>;
}

export function connect(url: string): Db {
  // A pooler in front of the database, such as Supabase's, cannot keep prepared statements.
  const sql = postgres(url, { max: 5, prepare: false, onnotice: () => {} });
  return {
    as: (role, work, person) =>
      sql.begin(async (tx) => {
        await tx.unsafe("select set_config('portal.person_id', $1, true)", [person ?? ""]);
        await tx.unsafe(`set local role ${role}`);
        return work(async (text, values) => (await tx.unsafe(text, values as never[])) as never);
      }) as never,
    owner: (work) => sql.begin("isolation level repeatable read", (tx) => work(async (text, values) => (await tx.unsafe(text, values as never[])) as never)) as never,
    own: async (text) => void (await sql.begin((tx) => tx.unsafe(text).simple())),
    close: () => sql.end({ timeout: 5 }),
  };
}
