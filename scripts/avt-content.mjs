// Read one localized field or check cross-locale invariants. No writes or dependencies.
import { readFileSync, readdirSync } from "node:fs";

const root = new URL("../src/content/", import.meta.url);
const locales = ["en", "tr"];
const files = (dir) => readdirSync(new URL(dir + "/", root)).filter((f) => f.endsWith(".json")).sort();
const keys = (data) => Object.keys(data).sort();
const equal = (a, b) => JSON.stringify(a) === JSON.stringify(b);

function read(file) {
  const raw = readFileSync(new URL(file, root), "utf8");
  try {
    return JSON.parse(raw);
  } catch {
    throw new Error(`Invalid JSON: ${file}`);
  }
}

function get(path) {
  if (typeof path !== "string" || !/^[\w-]+(?:\.[\w-]+)+$/.test(path)) throw new Error("Expected section.field or section.items.slug.field");
  const [section, ...parts] = path.split(".");
  const result = {};
  for (const lang of section === "site" ? ["shared"] : locales) {
    let value = read(`${lang}/${section}.json`);
    for (const part of parts) {
      if (Array.isArray(value) && value.some((item) => item?.slug !== undefined)) {
        const matches = value.filter((item) => item?.slug === part);
        if (matches.length !== 1) throw new Error(`${lang}: missing or ambiguous slug ${part}`);
        value = matches[0];
      } else {
        if (!value || typeof value !== "object" || !Object.hasOwn(value, part)) {
          throw new Error(`${lang}: unknown field ${path}`);
        }
        value = value[part];
      }
    }
    if (value !== null && typeof value === "object") throw new Error("Select a single field, not a collection");
    result[lang] = value;
  }
  return JSON.stringify(result);
}

function check() {
  const tokens = read("shared/site.json").tokens;
  if (!tokens || Array.isArray(tokens) || typeof tokens !== "object") throw new Error("Missing site.tokens");
  const names = files("en");
  if (!names.length || !equal(names, files("tr"))) throw new Error("EN/TR file sets differ or are empty");
  const collections = new Map([["products.json", "items"], ["news.json", "posts"]]);
  for (const name of collections.keys()) {
    if (!names.includes(name)) throw new Error(`Missing ${name}`);
  }
  for (const name of names) {
    const [en, tr] = locales.map((lang) => {
      const file = `${lang}/${name}`;
      const data = read(file);
      if (!data || Array.isArray(data) || typeof data !== "object") throw new Error(`${file}: expected object`);
      for (const [, key] of JSON.stringify(data).matchAll(/\{\{(\w+)\}\}/g)) {
        if (!Object.hasOwn(tokens, key) || typeof tokens[key] !== "string") {
          throw new Error(`${file}: unknown token ${key}`);
        }
      }
      const field = collections.get(name);
      if (!field) return { keys: keys(data) };
      if (!Array.isArray(data[field])) throw new Error(`${file}: missing array ${field}`);
      const slugs = new Set();
      for (const record of data[field]) {
        const slug = record?.slug;
        if (typeof slug !== "string" || !slug.trim() || slug.trim() !== slug || slugs.has(slug)) {
          throw new Error(`${file}: invalid or duplicate slug ${JSON.stringify(slug)}`);
        }
        slugs.add(slug);
      }
      return { keys: keys(data), slugs: [...slugs].sort() };
    });
    if (!equal(en, tr)) throw new Error(`${name}: EN/TR top-level keys or slug sets differ`);
  }
  return `OK: ${names.length} EN/TR pairs, top-level keys, product/news slugs, known tokens`;
}

try {
  const [action, path, ...extra] = process.argv.slice(2);
  if (action === "check" && path === undefined) console.log(check());
  else if (action === "get" && path && !extra.length) console.log(get(path));
  else throw new Error("Usage: node scripts/avt-content.mjs check | get <field.path>");
} catch (err) {
  console.error(err.message);
  process.exitCode = 1;
}
