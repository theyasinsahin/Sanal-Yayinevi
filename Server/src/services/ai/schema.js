// The part of JSON Schema the prompts use. Providers understand less of it than we check:
// lengths, ranges and list sizes are left out of the request and enforced here.
const LOCAL_ONLY = new Set(['minLength', 'maxLength', 'minimum', 'maximum', 'minItems', 'maxItems']);
const KNOWN = new Set([...LOCAL_ONLY, 'type', 'enum', 'properties', 'items', 'description']);

const typeOf = value => (value === null ? 'null' : Array.isArray(value) ? 'array' : Number.isInteger(value) ? 'integer' : typeof value);
const allows = (type, actual) => [type].flat().some(item => item === actual || (item === 'number' && actual === 'integer'));

/** The schema as it is sent: every property is required and nothing else is accepted. */
export function providerSchema(schema) {
  const unknown = Object.keys(schema).find(key => !KNOWN.has(key));
  if (unknown) throw new Error(`Unsupported schema keyword: ${unknown}`);
  const sent = Object.fromEntries(Object.entries(schema).filter(([key]) => !LOCAL_ONLY.has(key)));
  if (schema.items) sent.items = providerSchema(schema.items);
  if (schema.properties) {
    sent.properties = Object.fromEntries(Object.entries(schema.properties).map(([key, value]) => [key, providerSchema(value)]));
    sent.required = Object.keys(schema.properties);
    sent.additionalProperties = false;
  }
  return sent;
}

export function matchesSchema(schema, value) {
  const actual = typeOf(value);
  if (schema.type && !allows(schema.type, actual)) return false;
  if (schema.enum && !schema.enum.includes(value)) return false;
  if (actual === 'string') return within(value.length, schema.minLength, schema.maxLength);
  if (actual === 'integer' || actual === 'number') return Number.isFinite(value) && within(value, schema.minimum, schema.maximum);
  if (actual === 'array') return within(value.length, schema.minItems, schema.maxItems) && value.every(item => !schema.items || matchesSchema(schema.items, item));
  if (actual === 'object' && schema.properties) {
    const keys = Object.keys(schema.properties);
    return Object.keys(value).length === keys.length && keys.every(key => Object.hasOwn(value, key) && matchesSchema(schema.properties[key], value[key]));
  }
  return true;
}
const within = (size, min = -Infinity, max = Infinity) => size >= min && size <= max;
