// Rewrites docs/schemas/schema.md (read by AI agents) and the diagram in docs/architecture/database-erd.md
// (read by people) from the migrations.
//   pnpm schema
// It migrates a throwaway schema inside the database named by TEST_DATABASE_URL (never DATABASE_URL), reads its
// tables, keys and foreign keys, and writes both files.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { buildMermaid, buildSchemaText, readSchema, writeDiagramBlock } from "../src/db/erd.js";
import { testDb } from "../tests/helpers/db.js";

const docs = path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "docs");
const file = path.join(docs, "architecture", "database-erd.md");
const textFile = path.join(docs, "schemas", "schema.md");
const db = testDb("schemagenerate");

try {
    await db.reset();
    const schema = await readSchema(db.pool);
    const diagram = buildMermaid(schema);
    const updated = writeDiagramBlock(fs.readFileSync(file, "utf8"), diagram);

    if (updated === null) {
        throw new Error(`${file} has no erd:start and erd:end markers.`);
    }

    fs.writeFileSync(file, updated);
    fs.mkdirSync(path.dirname(textFile), { recursive: true });
    fs.writeFileSync(textFile, buildSchemaText(schema));
    console.log(`Updated ${path.relative(process.cwd(), textFile)} and ${path.relative(process.cwd(), file)}.`);
} catch (error) {
    console.error(error.message);
    process.exitCode = 1;
} finally {
    await db.close();
}
