import test from 'node:test';
import assert from 'node:assert/strict';
import {
  evaluateFormula,
  evaluateLookup,
  evaluateRollup,
  FORMULA_CATALOG_COUNT,
  FORMULA_FUNCTION_CATALOG,
  FORMULA_FUNCTIONS,
  validateFormula,
} from '../index';

const fixedNow = new Date('2026-12-20T12:00:00.000Z');
const baseCtx = {
  record: {
    id: 42,
    Hours: 5,
    Rate: 100,
    Name: 'NocoDB ERP',
    created_at: '2026-12-01T08:00:00.000Z',
    updated_at: '2026-12-19T15:30:00.000Z',
    Meta: JSON.stringify({ client: { tier: 'enterprise', seats: 25 } }),
    Project: {
      Title: 'ERP Core',
      Client: {
        Name: 'Acme Corp',
        Region: {
          Code: 'APAC',
          Country: 'Vietnam',
        },
      },
    },
    Tasks: [
      { Title: 'Schema', Hours: 4, Status: 'Done' },
      { Title: 'API', Hours: 6, Status: 'Done' },
      { Title: 'UI', Hours: 6, Status: 'In Progress' },
    ],
  },
  recordId: 42,
  createdTime: '2026-12-01T08:00:00.000Z',
  lastModifiedTime: '2026-12-19T15:30:00.000Z',
  now: fixedNow,
};

test('Catalog contains exactly 92 functions and every catalog item is implemented', () => {
  assert.equal(FORMULA_CATALOG_COUNT, 92);
  assert.equal(FORMULA_FUNCTION_CATALOG.length, 92);
  assert.equal(Object.keys(FORMULA_FUNCTIONS).length, 92);
  for (const meta of FORMULA_FUNCTION_CATALOG) {
    assert.equal(typeof FORMULA_FUNCTIONS[meta.name], 'function', `Missing implementation for ${meta.name}`);
  }
});

test('Math / Numeric functions (all 20)', () => {
  assert.equal(evaluateFormula('ADD(2, 3, 4)', baseCtx), 9);
  assert.equal(evaluateFormula('SUM(10, 20, 30)', baseCtx), 60);
  assert.equal(evaluateFormula('AVG(10, 20, 30)', baseCtx), 20);
  assert.equal(evaluateFormula('MIN(10, 5, 30)', baseCtx), 5);
  assert.equal(evaluateFormula('MAX(10, 5, 30)', baseCtx), 30);
  assert.equal(evaluateFormula('ROUND(3.14159, 2)', baseCtx), 3.14);
  assert.equal(evaluateFormula('ROUNDDOWN(3.149, 2)', baseCtx), 3.14);
  assert.equal(evaluateFormula('ROUNDUP(3.141, 2)', baseCtx), 3.15);
  assert.equal(evaluateFormula('CEILING(7, 5)', baseCtx), 10);
  assert.equal(evaluateFormula('FLOOR(7, 5)', baseCtx), 5);
  assert.equal(evaluateFormula('INT(7.9)', baseCtx), 7);
  assert.equal(evaluateFormula('MOD(17, 5)', baseCtx), 2);
  assert.equal(evaluateFormula('ABS(-42)', baseCtx), 42);
  assert.equal(evaluateFormula('POWER(2, 8)', baseCtx), 256);
  assert.equal(evaluateFormula('SQRT(81)', baseCtx), 9);
  assert.equal(evaluateFormula('LOG(100, 10)', baseCtx), 2);
  assert.ok(Math.abs(evaluateFormula('EXP(1)', baseCtx) - Math.E) < 1e-9);
  assert.equal(evaluateFormula('EVEN(3)', baseCtx), 4);
  assert.equal(evaluateFormula('ODD(4)', baseCtx), 5);
  assert.equal(evaluateFormula('VALUE("$1,250.50")', baseCtx), 1250.5);
});

test('Date & Time functions (all 24)', () => {
  assert.equal(evaluateFormula('NOW()', baseCtx), '2026-12-20T12:00:00.000Z');
  assert.equal(evaluateFormula('TODAY()', baseCtx), '2026-12-20');
  assert.equal(
    evaluateFormula('DATESTR(DATEADD("2026-12-10", 5, "days"))', baseCtx),
    '2026-12-15',
  );
  assert.equal(evaluateFormula('DATETIME_DIFF("2026-12-20", "2026-12-10", "days")', baseCtx), 10);
  assert.equal(
    evaluateFormula('DATETIME_FORMAT("2026-12-20T09:05:07Z", "YYYY/MM/DD HH:mm:ss")', baseCtx),
    '2026/12/20 09:05:07',
  );
  assert.equal(
    evaluateFormula('DATETIME_PARSE("2026-12-20T00:00:00Z")', baseCtx),
    '2026-12-20T00:00:00.000Z',
  );
  assert.equal(evaluateFormula('DATESTR("2026-12-20T15:30:00Z")', baseCtx), '2026-12-20');
  assert.equal(evaluateFormula('DAY("2026-12-20T09:05:07Z")', baseCtx), 20);
  assert.equal(evaluateFormula('MONTH("2026-12-20T09:05:07Z")', baseCtx), 12);
  assert.equal(evaluateFormula('YEAR("2026-12-20T09:05:07Z")', baseCtx), 2026);
  assert.equal(evaluateFormula('HOUR("2026-12-20T09:05:07Z")', baseCtx), 9);
  assert.equal(evaluateFormula('MINUTE("2026-12-20T09:05:07Z")', baseCtx), 5);
  assert.equal(evaluateFormula('SECOND("2026-12-20T09:05:07Z")', baseCtx), 7);
  assert.equal(evaluateFormula('WEEKDAY("2026-12-20")', baseCtx), 0); // Sunday
  assert.equal(evaluateFormula('WEEKNUM("2026-01-08")', baseCtx), 2);
  assert.equal(evaluateFormula('WORKDAY("2026-12-18", 2)', baseCtx), '2026-12-22'); // skips Sat/Sun
  assert.equal(evaluateFormula('WORKDAY_DIFF("2026-12-18", "2026-12-22")', baseCtx), 3); // Fri, Mon, Tue
  assert.equal(evaluateFormula('IS_SAME("2026-12-20T01:00:00Z", "2026-12-20T22:00:00Z", "days")', baseCtx), true);
  assert.equal(evaluateFormula('IS_AFTER("2026-12-21", "2026-12-20")', baseCtx), true);
  assert.equal(evaluateFormula('IS_BEFORE("2026-12-19", "2026-12-20")', baseCtx), true);
  assert.ok(String(evaluateFormula('FROMNOW("2026-12-18T12:00:00Z")', baseCtx)).includes('2 days ago'));
  assert.ok(String(evaluateFormula('TONOW("2026-12-18T12:00:00Z")', baseCtx)).includes('2 days'));
  assert.equal(evaluateFormula('CREATED_TIME()', baseCtx), '2026-12-01T08:00:00.000Z');
  assert.equal(evaluateFormula('LAST_MODIFIED_TIME()', baseCtx), '2026-12-19T15:30:00.000Z');
});

test('Text / Regex / Crypto functions (all 25)', () => {
  assert.equal(evaluateFormula('CONCAT("Hello", " ", "ERP")', baseCtx), 'Hello ERP');
  assert.equal(evaluateFormula('TRIM("  hi  ")', baseCtx), 'hi');
  assert.equal(evaluateFormula('UPPER("abc")', baseCtx), 'ABC');
  assert.equal(evaluateFormula('LOWER("ABC")', baseCtx), 'abc');
  assert.equal(evaluateFormula('LEN("NocoDB")', baseCtx), 6);
  assert.equal(evaluateFormula('LEFT("NocoDB", 4)', baseCtx), 'Noco');
  assert.equal(evaluateFormula('RIGHT("NocoDB", 2)', baseCtx), 'DB');
  assert.equal(evaluateFormula('MID("NocoDB", 3, 2)', baseCtx), 'co');
  assert.equal(evaluateFormula('SUBSTR("NocoDB", 2, 3)', baseCtx), 'oco');
  assert.equal(evaluateFormula('REPLACE("abcdef", 2, 3, "XYZ")', baseCtx), 'aXYZef');
  assert.equal(evaluateFormula('SUBSTITUTE("a-b-c", "-", "_")', baseCtx), 'a_b_c');
  assert.equal(evaluateFormula('SEARCH("db", "NocoDB")', baseCtx), 5);
  assert.equal(evaluateFormula('FIND("DB", "NocoDB")', baseCtx), 5);
  assert.equal(evaluateFormula('REPEAT("ab", 3)', baseCtx), 'ababab');
  assert.equal(evaluateFormula('TEXTBEFORE("user@local.erp", "@")', baseCtx), 'user');
  assert.equal(evaluateFormula('TEXTAFTER("user@local.erp", "@")', baseCtx), 'local.erp');
  assert.deepEqual(evaluateFormula('TEXTSPLIT("a,b,c", ",")', baseCtx), ['a', 'b', 'c']);
  assert.equal(evaluateFormula('REGEX_MATCH("INV-2026", "^INV-\\d{4}$")', baseCtx), true);
  assert.equal(evaluateFormula('REGEX_EXTRACT("Order #4091", "\\d+")', baseCtx), '4091');
  assert.equal(evaluateFormula('REGEX_REPLACE("foo 123 bar 456", "\\d+", "X")', baseCtx), 'foo X bar X');
  assert.equal(evaluateFormula('URL("https://local.erp", "Home")', baseCtx), '[Home](https://local.erp)');
  assert.equal(evaluateFormula('URLENCODE("a b&c")', baseCtx), 'a%20b%26c');
  assert.equal(evaluateFormula('MD5("abc")', baseCtx), '900150983cd24fb0d6963f7d28e17f72');
  assert.equal(
    evaluateFormula('SHA256("abc")', baseCtx),
    'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad',
  );
  assert.equal(
    evaluateFormula('SHA512("abc")', baseCtx),
    'ddaf35a193617abacc417349ae20413112e6fa4e89a97ea20a9eeee64b55d39a2192992a274fc1a836ba3c23a3feebbd454d4423643ce80e2a9ac94fa54ca49f',
  );
});

test('Logic & Conditional functions (all 11)', () => {
  assert.equal(evaluateFormula('IF({Hours} > 3, "High", "Low")', baseCtx), 'High');
  assert.equal(evaluateFormula('SWITCH("B", "A", 1, "B", 2, 99)', baseCtx), 2);
  assert.equal(evaluateFormula('AND(TRUE(), 1, "ok")', baseCtx), true);
  assert.equal(evaluateFormula('OR(FALSE(), 0, TRUE())', baseCtx), true);
  assert.equal(evaluateFormula('NOT(FALSE())', baseCtx), true);
  assert.equal(evaluateFormula('XOR(TRUE(), FALSE())', baseCtx), true);
  assert.equal(evaluateFormula('TRUE()', baseCtx), true);
  assert.equal(evaluateFormula('FALSE()', baseCtx), false);
  assert.equal(evaluateFormula('ISBLANK("")', baseCtx), true);
  assert.equal(evaluateFormula('ISNOTBLANK("x")', baseCtx), true);
  assert.equal(evaluateFormula('BLANK()', baseCtx), null);
});

test('Array, Count & Record/JSON functions (all 12)', () => {
  assert.deepEqual(evaluateFormula('ARRAYUNIQUE(TEXTSPLIT("a,b,a,c", ","))', baseCtx), ['a', 'b', 'c']);
  assert.deepEqual(evaluateFormula('ARRAYSORT(TEXTSPLIT("c,a,b", ","), "asc")', baseCtx), ['a', 'b', 'c']);
  assert.deepEqual(evaluateFormula('ARRAYCOMPACT(TEXTSPLIT("a,,b", ","))', baseCtx), ['a', 'b']);
  assert.deepEqual(evaluateFormula('ARRAYSLICE(TEXTSPLIT("a,b,c,d", ","), 2, 3)', baseCtx), ['b', 'c']);
  assert.equal(evaluateFormula('ARRAYCOUNT(TEXTSPLIT("a,b,c", ","))', baseCtx), 3);
  assert.equal(evaluateFormula('ARRAYJOIN(TEXTSPLIT("a,b,c", ","), " | ")', baseCtx), 'a | b | c');
  assert.deepEqual(evaluateFormula('ARRAYFLATTEN(TEXTSPLIT("a,b", ","), "c")', baseCtx), ['a', 'b', 'c']);
  assert.equal(evaluateFormula('COUNT(1, "x", 2, 3)', baseCtx), 3);
  assert.equal(evaluateFormula('COUNTA(1, "", "ok", BLANK())', baseCtx), 2);
  assert.equal(evaluateFormula('COUNTALL(1, "", BLANK(), 4)', baseCtx), 4);
  assert.equal(evaluateFormula('RECORD_ID()', baseCtx), 42);
  assert.equal(evaluateFormula('JSON_EXTRACT({Meta}, "$.client.tier")', baseCtx), 'enterprise');
});

test('4-hop cross-link references & cross-link aggregate method calls', () => {
  assert.equal(evaluateFormula('{Project}.{Client}.{Region}.{Country}', baseCtx), 'Vietnam');
  assert.equal(evaluateFormula('{Project}.{Client}.{Region}.{Code}', baseCtx), 'APAC');
  assert.equal(evaluateFormula('{Tasks}.{Hours}.SUM()', baseCtx), 16);
  assert.equal(evaluateFormula('{Tasks}.{Hours}.MAX()', baseCtx), 6);
  assert.equal(evaluateFormula('{Tasks}.{Title}.ARRAYJOIN(", ")', baseCtx), 'Schema, API, UI');
  assert.equal(evaluateFormula('{Hours} * {Rate}', baseCtx), 500);
});

test('All 10 Rollup aggregates + conditional Lookup filter/sort/limit', () => {
  const rows = [
    { Title: 'T1', Hours: 4, Status: 'Done' },
    { Title: 'T2', Hours: 6, Status: 'Done' },
    { Title: 'T3', Hours: 6, Status: 'Done' },
    { Title: 'T4', Hours: null, Status: 'Done' },
    { Title: 'T5', Hours: 10, Status: 'Todo' },
  ];
  const doneFilter = [{ field: 'Status', op: 'eq' as const, value: 'Done' }];

  assert.equal(evaluateRollup(rows, 'Hours', 'countAll', { conditions: doneFilter }), 4);
  assert.equal(evaluateRollup(rows, 'Hours', 'count', { conditions: doneFilter }), 3);
  assert.equal(evaluateRollup(rows, 'Hours', 'sum', { conditions: doneFilter }), 16);
  assert.ok(Math.abs(evaluateRollup(rows, 'Hours', 'avg', { conditions: doneFilter }) - 16 / 3) < 1e-9);
  assert.equal(evaluateRollup(rows, 'Hours', 'min', { conditions: doneFilter }), 4);
  assert.equal(evaluateRollup(rows, 'Hours', 'max', { conditions: doneFilter }), 6);
  assert.equal(evaluateRollup(rows, 'Hours', 'countDistinct', { conditions: doneFilter }), 2);
  assert.equal(evaluateRollup(rows, 'Hours', 'sumDistinct', { conditions: doneFilter }), 10);
  assert.equal(evaluateRollup(rows, 'Hours', 'avgDistinct', { conditions: doneFilter }), 5);
  assert.equal(
    evaluateRollup(rows, 'Hours', 'formula', {
      conditions: doneFilter,
      formulaExpression: 'SUM({values}) * 10',
    }),
    160,
  );

  // Conditional Lookup with filter + sort + limit
  const topDone = evaluateLookup(rows, 'Title', {
    conditions: doneFilter,
    sortField: 'Hours',
    sortDirection: 'desc',
    limit: 2,
  });
  assert.deepEqual(topDone, ['T2', 'T3']);
});

test('Live formula validation detects unknown fields and unknown functions', () => {
  const ok = validateFormula('{Hours} * 100', ['Hours', 'Status']);
  assert.equal(ok.valid, true);
  assert.equal(ok.returnType, 'number');

  const badField = validateFormula('{MissingField} + 1', ['Hours', 'Status']);
  assert.equal(badField.valid, false);
  assert.match(badField.error || '', /MissingField/);

  const badFn = validateFormula('NO_SUCH_FN(1)', ['Hours']);
  assert.equal(badFn.valid, false);
  assert.match(badFn.error || '', /NO_SUCH_FN/);
});
