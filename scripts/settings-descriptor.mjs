/**
 * A plain-data description of a zod schema, for the admin settings form. The
 * form walks this tree instead of the schema, so the admin bundle does not
 * carry zod. Only the facts the form needs are kept: the kind of each setting,
 * whether it may be left out, its default, enum options and nested shapes.
 *
 * It reads zod 4's `_zod.def` and tests whether the schema accepts undefined,
 * so it needs no zod import. `pnpm gen:settings` writes the result to
 * src/admin/settings-descriptor.json and test/settings-descriptor.test.ts fails
 * when that file is stale.
 */
export function describeSchema(schema) {
  const def = (s) => s._zod.def;
  const hasDefault = (s) => def(s).type === "default" || def(s).type === "prefault";
  function inner(s) {
    switch (def(s).type) {
      case "pipe": return inner(def(s).in);
      case "default": case "prefault": case "optional": case "nullable": return inner(def(s).innerType);
      default: return s;
    }
  }
  function walk(s) {
    const t = inner(s);
    const node = {};
    switch (def(t).type) {
      case "object": node.k = "object"; node.shape = Object.fromEntries(Object.entries(def(t).shape).map(([key, value]) => [key, walk(value)])); break;
      case "array": node.k = "array"; node.el = walk(def(t).element); break;
      case "record": node.k = "record"; node.val = walk(def(t).valueType); break;
      case "enum": node.k = "enum"; node.options = Object.values(def(t).entries); break;
      case "literal": node.k = "literal"; node.value = def(t).values[0]; break;
      case "boolean": node.k = "boolean"; break;
      case "number": node.k = "number"; break;
      case "union": node.k = "union"; node.options = def(t).options.map(walk); break;
      default: node.k = "string";
    }
    if (s.safeParse(undefined).success) node.opt = true;
    // The form seeds a default only when the outermost wrapper declares it.
    if (hasDefault(s)) node.def = s.parse(undefined);
    return node;
  }
  return walk(schema);
}
