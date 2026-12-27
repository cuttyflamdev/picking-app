import { mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import EmbeddedPostgres from "embedded-postgres";
import { Client } from "pg";

// A temporary Postgres for the tests. It runs only on this computer, starts
// empty every time, and is never connected to the real Supabase database.
const settings = { port: 55432, user: "postgres", password: "test-only" };

const server = new EmbeddedPostgres({
  ...settings,
  databaseDir: mkdtempSync(join(tmpdir(), "picking-test-")),
  persistent: false, // delete the data when the server stops
  onLog: () => {}, // keep the test output short
});

const clients: Client[] = [];

export async function connect(): Promise<Client> {
  const client = new Client({
    ...settings,
    host: "127.0.0.1",
    database: "postgres",
  });
  await client.connect();
  clients.push(client);
  return client;
}

// Supabase has these built in, but a plain Postgres doesn't.
const supabaseParts = `
  create role anon;
  create role authenticated;
  create schema auth;
  grant usage on schema auth to anon, authenticated;

  -- Returns the signed-in user. Here, that is the user set by signInAs.
  create function auth.uid() returns uuid language sql stable as
    $$ select nullif(current_setting('test.user_id', true), '')::uuid $$;
`;

// Starts the server and builds the tables and functions from schema.sql.
export async function startDatabase(): Promise<Client> {
  await server.initialise();
  await server.start();

  const admin = await connect();
  await admin.query(supabaseParts);
  await admin.query(readFileSync("supabase/schema.sql", "utf8"));
  return admin;
}

export async function stopDatabase(): Promise<void> {
  for (const client of clients) await client.end();
  await server.stop();
}

// A connection with the same permissions as a signed-in user of the app.
export async function signInAs(userId: string): Promise<Client> {
  const client = await connect();
  await client.query("select set_config('test.user_id', $1, false)", [userId]);
  await client.query("set role authenticated");
  return client;
}
