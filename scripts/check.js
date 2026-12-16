// Generated from the Dropback core by tools/book-publisher/build.mjs. Do not edit: rebuild.

// packages/core/src/dates.ts
function isISODate(v) {
  if (typeof v !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(v)) return false;
  const ms = Date.parse(`${v}T00:00:00Z`);
  return !Number.isNaN(ms) && new Date(ms).toISOString().slice(0, 10) === v;
}

// packages/core/src/offers/validate.ts
var isItemNumber = (v) => typeof v === "string" && /^\d{3,8}$/.test(v);
var isObj = (v) => typeof v === "object" && v !== null && !Array.isArray(v);
var isText = (v) => typeof v === "string" && v.trim() !== "";
var isPositive = (v) => typeof v === "number" && Number.isFinite(v) && v > 0;
function run(input, check) {
  const errors = [];
  const fail = (path, message) => errors.push({ path, message });
  if (isObj(input)) check(input, fail);
  else fail("", "must be an object");
  return errors.length ? { ok: false, errors } : { ok: true, value: input };
}
function checkDates(o, prefix, fail) {
  if (!isISODate(o.valid_from)) fail(`${prefix}valid_from`, "must be a YYYY-MM-DD date");
  if (!isISODate(o.valid_to)) fail(`${prefix}valid_to`, "must be a YYYY-MM-DD date");
  if (isISODate(o.valid_from) && isISODate(o.valid_to) && o.valid_from >= o.valid_to) {
    fail(`${prefix}valid_to`, "must be after valid_from");
  }
}
function validateBook(input) {
  return run(input, (b, fail) => {
    if (b.schema !== 1) fail("schema", "must be 1");
    for (const k of ["id", "title", "region"]) if (!isText(b[k])) fail(k, "must be a non-empty string");
    if (b.channel !== "warehouse" && b.channel !== "online") fail("channel", "must be 'warehouse' or 'online'");
    checkDates(b, "", fail);
    if (!Array.isArray(b.offers) || b.offers.length === 0) return fail("offers", "must be a non-empty array");
    const ids = /* @__PURE__ */ new Set();
    b.offers.forEach((o, i) => {
      const p = `offers[${i}]`;
      if (!isObj(o)) return fail(p, "must be an object");
      if (!isText(o.id)) fail(`${p}.id`, "must be a non-empty string");
      for (const k of ["name", "category"]) if (typeof o[k] !== "string") fail(`${p}.${k}`, "must be a string");
      if (ids.has(o.id)) fail(`${p}.id`, "is used by another offer");
      ids.add(o.id);
      if (!Array.isArray(o.items) || o.items.length === 0) fail(`${p}.items`, "must have at least one item number");
      else o.items.forEach((n, j) => isItemNumber(n) || fail(`${p}.items[${j}]`, "must be 3 to 8 digits"));
      if (o.off !== null && !isPositive(o.off)) fail(`${p}.off`, "must be null or more than 0");
      if (o.sale_price !== null && !isPositive(o.sale_price)) fail(`${p}.sale_price`, "must be null or more than 0");
      if (o.off === null && o.sale_price === null) fail(p, "needs off or sale_price");
      if (o.limit !== null && !(Number.isInteger(o.limit) && isPositive(o.limit))) fail(`${p}.limit`, "must be null or a whole number above 0");
      if (typeof o.online_only !== "boolean") fail(`${p}.online_only`, "must be true or false");
    });
  });
}
function validateManifest(input) {
  return run(input, (m, fail) => {
    if (m.schema !== 1) fail("schema", "must be 1");
    if (!Number.isInteger(m.version) || !isPositive(m.version)) fail("version", "must be a whole number above 0");
    if (!Array.isArray(m.books)) return fail("books", "must be an array");
    m.books.forEach((b, i) => {
      const p = `books[${i}]`;
      if (!isObj(b)) return fail(p, "must be an object");
      if (!isText(b.id)) fail(`${p}.id`, "must be a non-empty string");
      if (typeof b.url !== "string" || !/^books\/[\w-]+\.json$/.test(b.url)) fail(`${p}.url`, "must look like books/<id>.json");
      if (typeof b.sha256 !== "string" || !/^[0-9a-f]{64}$/.test(b.sha256)) fail(`${p}.sha256`, "must be 64 lowercase hex characters");
      if (b.count !== void 0 && !(Number.isInteger(b.count) && isPositive(b.count))) fail(`${p}.count`, "must be a whole number above 0");
      checkDates(b, `${p}.`, fail);
    });
  });
}

// packages/core/src/offers/utf8.ts
function utf8Encode(s) {
  const out = [];
  for (const ch of s) {
    const c = ch.codePointAt(0);
    if (c < 128) out.push(c);
    else if (c < 2048) out.push(192 | c >> 6, 128 | c & 63);
    else if (c < 65536) out.push(224 | c >> 12, 128 | c >> 6 & 63, 128 | c & 63);
    else out.push(240 | c >> 18, 128 | c >> 12 & 63, 128 | c >> 6 & 63, 128 | c & 63);
  }
  return Uint8Array.from(out);
}
function utf8Decode(b) {
  let s = "";
  for (let i = 0; i < b.length; ) {
    const x = b[i];
    const n = x < 128 ? 0 : x >= 194 && x < 224 ? 1 : x >= 224 && x < 240 ? 2 : x >= 240 && x < 245 ? 3 : -1;
    if (n < 0 || i + n >= b.length + (n ? 0 : 1)) return null;
    let c = n ? x & 63 >> n : x;
    for (let k = 1; k <= n; k++) {
      const y = b[i + k];
      if ((y & 192) !== 128) return null;
      c = c << 6 | y & 63;
    }
    if (n === 2 && (c < 2048 || c >= 55296 && c < 57344) || n === 3 && (c < 65536 || c > 1114111)) return null;
    s += String.fromCodePoint(c);
    i += n + 1;
  }
  return s;
}

// packages/core/src/offers/repo.ts
var bookFileText = (book) => JSON.stringify(book, null, 2) + "\n";
var manifestFileText = (manifest) => JSON.stringify(manifest, null, 2) + "\n";
function nextManifest(previous, entry) {
  const books = [entry, ...(previous?.books ?? []).filter((b) => b.id !== entry.id)];
  books.sort((a, b) => b.id.localeCompare(a.id));
  return { schema: 1, version: (previous?.version ?? 0) + 1, books };
}
async function manifestEntry(book, sha256) {
  return {
    id: book.id,
    url: `books/${book.id}.json`,
    sha256: await sha256(utf8Encode(bookFileText(book))),
    valid_from: book.valid_from,
    valid_to: book.valid_to,
    count: book.offers.length
  };
}
var SHRINK = 0.6;
async function checkOffersRepo(input) {
  const problems = [];
  const add = (file, errors, warning = false) => errors.forEach((e) => problems.push({ file, ...e, ...warning ? { warning } : {} }));
  const json = (file, bytes) => {
    try {
      const text = utf8Decode(bytes);
      if (text === null) throw new Error("not UTF-8");
      return JSON.parse(text);
    } catch {
      add(file, [{ path: "", message: "is not valid UTF-8 JSON" }]);
      return void 0;
    }
  };
  const raw = json("manifest.json", input.manifest);
  if (raw === void 0) return problems;
  const manifest = validateManifest(raw);
  if (!manifest.ok) {
    add("manifest.json", manifest.errors);
    return problems;
  }
  const { books, version } = manifest.value;
  const seen = /* @__PURE__ */ new Set();
  for (const [i, entry] of books.entries()) {
    const at = `books[${i}]`;
    if (seen.has(entry.id)) add("manifest.json", [{ path: `${at}.id`, message: "is listed twice" }]);
    seen.add(entry.id);
    if (entry.url !== `books/${entry.id}.json`) add("manifest.json", [{ path: `${at}.url`, message: `must be books/${entry.id}.json` }]);
    if (i > 0 && books[i - 1].id < entry.id) add("manifest.json", [{ path: at, message: "books must be listed newest first" }]);
    const bytes = input.books[entry.url];
    if (!bytes) {
      add("manifest.json", [{ path: `${at}.url`, message: `${entry.url} does not exist` }]);
      continue;
    }
    if (await input.sha256(bytes) !== entry.sha256) {
      add(entry.url, [{ path: "", message: "does not match the sha256 in manifest.json: the phone would drop it" }]);
    }
    const parsed = json(entry.url, bytes);
    if (parsed === void 0) continue;
    const book = validateBook(parsed);
    if (!book.ok) {
      add(entry.url, book.errors);
      continue;
    }
    for (const k of ["id", "valid_from", "valid_to"]) {
      if (book.value[k] !== entry[k]) add("manifest.json", [{ path: `${at}.${k}`, message: `says ${entry[k]}, the book says ${book.value[k]}` }]);
    }
    if (entry.count !== void 0 && entry.count !== book.value.offers.length) {
      add("manifest.json", [{ path: `${at}.count`, message: `says ${entry.count}, the book has ${book.value.offers.length} offers` }]);
    }
    const before = input.previous?.books.find((b) => b.id === entry.id);
    if (before?.count && before.sha256 !== entry.sha256 && book.value.offers.length < before.count * SHRINK) {
      add(entry.url, [{ path: "offers", message: `has ${book.value.offers.length} offers, the version before had ${before.count}` }], true);
    }
  }
  for (const path of Object.keys(input.books)) {
    if (!books.some((b) => b.url === path)) add(path, [{ path: "", message: "is not in manifest.json, so no phone will download it" }], true);
  }
  const previous = input.previous;
  if (previous && JSON.stringify(previous.books) !== JSON.stringify(books) && version <= previous.version) {
    add("manifest.json", [{ path: "version", message: `must go above ${previous.version}, or phones that have it will not look again` }]);
  }
  return problems;
}

// packages/core/src/offers/sha256.ts
var K = Uint32Array.from([
  1116352408,
  1899447441,
  3049323471,
  3921009573,
  961987163,
  1508970993,
  2453635748,
  2870763221,
  3624381080,
  310598401,
  607225278,
  1426881987,
  1925078388,
  2162078206,
  2614888103,
  3248222580,
  3835390401,
  4022224774,
  264347078,
  604807628,
  770255983,
  1249150122,
  1555081692,
  1996064986,
  2554220882,
  2821834349,
  2952996808,
  3210313671,
  3336571891,
  3584528711,
  113926993,
  338241895,
  666307205,
  773529912,
  1294757372,
  1396182291,
  1695183700,
  1986661051,
  2177026350,
  2456956037,
  2730485921,
  2820302411,
  3259730800,
  3345764771,
  3516065817,
  3600352804,
  4094571909,
  275423344,
  430227734,
  506948616,
  659060556,
  883997877,
  958139571,
  1322822218,
  1537002063,
  1747873779,
  1955562222,
  2024104815,
  2227730452,
  2361852424,
  2428436474,
  2756734187,
  3204031479,
  3329325298
]);
function sha256Hex(data) {
  const bits = data.length * 8;
  const padded = new Uint8Array(data.length + 9 + 63 >> 6 << 6);
  padded.set(data);
  padded[data.length] = 128;
  const view = new DataView(padded.buffer);
  view.setUint32(padded.length - 8, Math.floor(bits / 2 ** 32));
  view.setUint32(padded.length - 4, bits >>> 0);
  const h = Uint32Array.from([1779033703, 3144134277, 1013904242, 2773480762, 1359893119, 2600822924, 528734635, 1541459225]);
  const w = new Uint32Array(64);
  const rot = (x, n) => x >>> n | x << 32 - n;
  for (let off = 0; off < padded.length; off += 64) {
    for (let i = 0; i < 16; i++) w[i] = view.getUint32(off + i * 4);
    for (let i = 16; i < 64; i++) {
      const a2 = w[i - 15], b2 = w[i - 2];
      w[i] = w[i - 16] + (rot(a2, 7) ^ rot(a2, 18) ^ a2 >>> 3) + w[i - 7] + (rot(b2, 17) ^ rot(b2, 19) ^ b2 >>> 10) | 0;
    }
    let [a, b, c, d, e, f, g, hh] = h;
    for (let i = 0; i < 64; i++) {
      const t1 = hh + (rot(e, 6) ^ rot(e, 11) ^ rot(e, 25)) + (e & f ^ ~e & g) + K[i] + w[i] | 0;
      const t2 = (rot(a, 2) ^ rot(a, 13) ^ rot(a, 22)) + (a & b ^ a & c ^ b & c) | 0;
      hh = g;
      g = f;
      f = e;
      e = d + t1 | 0;
      d = c;
      c = b;
      b = a;
      a = t1 + t2 | 0;
    }
    [a, b, c, d, e, f, g, hh].forEach((v, i) => h[i] = h[i] + v | 0);
  }
  return Array.from(h, (x) => x.toString(16).padStart(8, "0")).join("");
}
export {
  bookFileText,
  checkOffersRepo,
  isItemNumber,
  manifestEntry,
  manifestFileText,
  nextManifest,
  sha256Hex,
  utf8Decode,
  utf8Encode,
  validateBook,
  validateManifest
};
