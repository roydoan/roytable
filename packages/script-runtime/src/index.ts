import { Worker } from 'node:worker_threads';
import type { ScriptOutputBlock } from '@nc/shared';

export interface ScriptTableMeta {
  id: string;
  name: string;
  fields: Array<{ id: string; name: string; type: string; options: Record<string, any> }>;
  views: Array<{ id: string; name: string; type: string }>;
}

export interface ScriptBaseContext {
  id: string;
  name: string;
  tables: ScriptTableMeta[];
  collaborators: Array<{ id: string; email: string; name: string }>;
}

export interface ScriptCursorContext {
  activeTableId?: string | null;
  activeViewId?: string | null;
  activeRecordId?: string | number | null;
}

export interface ScriptHostAdapter {
  selectRecords(tableId: string, viewId?: string): Promise<Array<Record<string, any>>>;
  selectRecord(tableId: string, rowId: string | number): Promise<Record<string, any> | null>;
  createRecord(tableId: string, fields: Record<string, any>): Promise<Record<string, any>>;
  updateRecord(
    tableId: string,
    rowId: string | number,
    fields: Record<string, any>,
  ): Promise<Record<string, any>>;
  deleteRecord(tableId: string, rowId: string | number): Promise<{ deleted: boolean }>;
  createTable?(name: string, fields?: any[]): Promise<ScriptTableMeta>;
  fetchProxy?(url: string, init?: { method?: string; headers?: Record<string, string>; body?: string }): Promise<{
    status: number;
    ok: boolean;
    headers: Record<string, string>;
    text: string;
  }>;
}

export interface ScriptExecutionOptions {
  code: string;
  base: ScriptBaseContext;
  adapter: ScriptHostAdapter;
  cursor?: ScriptCursorContext;
  inputs?: Record<string, any>;
  timeoutMs?: number;
}

export interface ScriptLogEntry {
  level: 'info' | 'warn' | 'error';
  message: string;
  timestamp: string;
}

export interface ScriptExecutionResult {
  ok: boolean;
  timedOut?: boolean;
  returnValue?: any;
  outputs: ScriptOutputBlock[];
  outputVars?: Record<string, any>;
  logs: ScriptLogEntry[];
  durationMs: number;
  error?: string;
}

const WORKER_BOOTSTRAP_CODE = `
const { parentPort, workerData } = require('node:worker_threads');
const vm = require('node:vm');

let rpcSeq = 0;
const pending = new Map();

parentPort.on('message', (msg) => {
  if (msg && msg.type === 'rpc_res' && pending.has(msg.id)) {
    const { resolve, reject } = pending.get(msg.id);
    pending.delete(msg.id);
    if (msg.error) reject(new Error(msg.error));
    else resolve(msg.result);
  }
});

function callHost(method, args) {
  return new Promise((resolve, reject) => {
    const id = ++rpcSeq;
    pending.set(id, { resolve, reject });
    parentPort.postMessage({ type: 'rpc_req', id, method, args });
  });
}

const outputs = [];
const outputVars = {};
const logs = [];
const nowIso = () => new Date().toISOString();

function safeClone(val) {
  try {
    return JSON.parse(JSON.stringify(val));
  } catch {
    return String(val);
  }
}

function wrapRecord(raw, primaryFieldName) {
  const fields = { ...raw };
  const id = raw.id;
  const name = primaryFieldName && raw[primaryFieldName] !== undefined
    ? String(raw[primaryFieldName] ?? '')
    : String(raw.Title ?? raw.Name ?? ('#' + id));
  return {
    id,
    name,
    fields,
    getCellValue(fieldName) {
      return fields[fieldName] ?? null;
    },
    getCellValueAsString(fieldName) {
      const v = fields[fieldName];
      if (v === null || v === undefined) return '';
      if (Array.isArray(v)) return v.map((x) => (typeof x === 'object' && x ? (x.title || x.id) : String(x))).join(', ');
      if (typeof v === 'object') return JSON.stringify(v);
      return String(v);
    },
  };
}

function wrapView(tableMeta, viewMeta) {
  const primaryField = tableMeta.fields[0]?.name;
  return {
    id: viewMeta.id,
    name: viewMeta.name,
    type: viewMeta.type,
    async selectRecordsAsync() {
      const rows = await callHost('selectRecords', [tableMeta.id, viewMeta.id]);
      const wrapped = (rows || []).map((r) => wrapRecord(r, primaryField));
      return {
        records: wrapped,
        recordIds: wrapped.map((r) => r.id),
        getRecord(id) {
          return wrapped.find((r) => String(r.id) === String(id)) || null;
        },
      };
    },
  };
}

function wrapTable(tableMeta) {
  const primaryField = tableMeta.fields[0]?.name;
  const wrappedFields = tableMeta.fields.map((f) => ({
    id: f.id,
    name: f.name,
    type: f.type,
    options: f.options || {},
  }));
  const wrappedViews = tableMeta.views.map((v) => wrapView(tableMeta, v));

  return {
    id: tableMeta.id,
    name: tableMeta.name,
    fields: wrappedFields,
    views: wrappedViews,
    getField(idOrName) {
      const f = wrappedFields.find((x) => x.id === idOrName || x.name === idOrName);
      if (!f) throw new Error('Field not found: ' + idOrName);
      return f;
    },
    getView(idOrName) {
      const v = wrappedViews.find((x) => x.id === idOrName || x.name === idOrName);
      if (!v) throw new Error('View not found: ' + idOrName);
      return v;
    },
    async selectRecordsAsync() {
      const rows = await callHost('selectRecords', [tableMeta.id]);
      const wrapped = (rows || []).map((r) => wrapRecord(r, primaryField));
      return {
        records: wrapped,
        recordIds: wrapped.map((r) => r.id),
        getRecord(id) {
          return wrapped.find((r) => String(r.id) === String(id)) || null;
        },
      };
    },
    async selectRecordAsync(rowId) {
      const row = await callHost('selectRecord', [tableMeta.id, rowId]);
      return row ? wrapRecord(row, primaryField) : null;
    },
    async createRecordAsync(fields) {
      const created = await callHost('createRecord', [tableMeta.id, fields || {}]);
      return created?.id ?? created;
    },
    async createRecordsAsync(list) {
      const ids = [];
      for (const item of list || []) {
        const f = item && item.fields ? item.fields : item;
        const created = await callHost('createRecord', [tableMeta.id, f || {}]);
        ids.push(created?.id ?? created);
      }
      return ids;
    },
    async updateRecordAsync(rowId, fields) {
      const id = typeof rowId === 'object' && rowId !== null ? rowId.id : rowId;
      return callHost('updateRecord', [tableMeta.id, id, fields || {}]);
    },
    async updateRecordsAsync(list) {
      for (const item of list || []) {
        await callHost('updateRecord', [tableMeta.id, item.id, item.fields || {}]);
      }
    },
    async deleteRecordAsync(rowId) {
      const id = typeof rowId === 'object' && rowId !== null ? rowId.id : rowId;
      return callHost('deleteRecord', [tableMeta.id, id]);
    },
  };
}

const baseData = workerData.base;
const wrappedTables = (baseData.tables || []).map(wrapTable);
const inputBag = workerData.inputs || {};
const cursorData = workerData.cursor || {};

const baseApi = {
  id: baseData.id,
  name: baseData.name,
  tables: wrappedTables,
  activeCollaborators: baseData.collaborators || [],
  getTable(idOrName) {
    const t = wrappedTables.find((x) => x.id === idOrName || x.name === idOrName);
    if (!t) throw new Error('Table not found: ' + idOrName);
    return t;
  },
  getCollaborator(idOrEmail) {
    return (baseData.collaborators || []).find(
      (c) => c.id === idOrEmail || c.email === idOrEmail || c.name === idOrEmail,
    ) || null;
  },
  async createTableAsync(name, fields) {
    const created = await callHost('createTable', [name, fields || []]);
    const wrapped = wrapTable(created);
    wrappedTables.push(wrapped);
    return wrapped;
  },
};

const outputApi = {
  text(msg) {
    outputs.push({ type: 'text', content: String(msg ?? ''), timestamp: nowIso() });
  },
  markdown(md) {
    outputs.push({ type: 'markdown', content: String(md ?? ''), timestamp: nowIso() });
  },
  table(rows) {
    outputs.push({ type: 'table', content: safeClone(Array.isArray(rows) ? rows : [rows]), timestamp: nowIso() });
  },
  inspect(obj) {
    outputs.push({ type: 'inspect', content: safeClone(obj), timestamp: nowIso() });
  },
  set(key, val) {
    const k = String(key || '').trim();
    if (!k) return;
    outputVars[k] = safeClone(val);
    outputs.push({ type: 'inspect', content: { [k]: safeClone(val) }, timestamp: nowIso() });
  },
  clear() {
    outputs.length = 0;
  },
};

const scriptApi = {
  step(title, opts) {
    outputs.push({
      type: 'step',
      title: String(title || 'Step'),
      content: opts?.description || '',
      color: opts?.color || 'blue',
      timestamp: nowIso(),
    });
  },
  set(key, val) {
    const k = String(key || '').trim();
    if (!k) return;
    outputVars[k] = safeClone(val);
    outputs.push({ type: 'inspect', content: { [k]: safeClone(val) }, timestamp: nowIso() });
  },
  clear() {
    outputs.length = 0;
  },
  colors: { blue: 'blue', purple: 'purple', green: 'green', amber: 'amber', red: 'red' },
  icons: { check: '✓', info: 'ℹ', warn: '⚠', bolt: '⚡' },
  email: baseData.collaborators?.[0]?.email || '',
};

const inputApi = {
  config() {
    return safeClone(inputBag);
  },
  async textAsync(label, defaultVal) {
    if (inputBag[label] !== undefined) return String(inputBag[label]);
    return defaultVal !== undefined ? String(defaultVal) : '';
  },
  async tableAsync(label) {
    const key = label && inputBag[label] ? inputBag[label] : (inputBag.table || cursorData.activeTableId);
    if (key) return baseApi.getTable(key);
    if (wrappedTables[0]) return wrappedTables[0];
    throw new Error('No tables available in base');
  },
  async viewAsync(label, tbl) {
    const tableObj = tbl || await inputApi.tableAsync();
    const key = (label && inputBag[label]) || inputBag.view || cursorData.activeViewId;
    if (key) return tableObj.getView(key);
    if (tableObj.views[0]) return tableObj.views[0];
    throw new Error('No views available on table');
  },
  async fieldAsync(label, tbl) {
    const tableObj = tbl || await inputApi.tableAsync();
    const key = (label && inputBag[label]) || inputBag.field;
    if (key) return tableObj.getField(key);
    if (tableObj.fields[0]) return tableObj.fields[0];
    throw new Error('No fields available on table');
  },
  async recordAsync(label, tbl) {
    const tableObj = tbl || await inputApi.tableAsync();
    const key = (label && inputBag[label]) || inputBag.recordId || cursorData.activeRecordId;
    if (key) return tableObj.selectRecordAsync(key);
    const res = await tableObj.selectRecordsAsync();
    return res.records[0] || null;
  },
  async selectAsync(label, options) {
    if (inputBag[label] !== undefined) return inputBag[label];
    return Array.isArray(options) ? options[0] : null;
  },
  async buttonsAsync(label, buttons) {
    if (inputBag[label] !== undefined) return inputBag[label];
    const first = Array.isArray(buttons) ? buttons[0] : null;
    return first && typeof first === 'object' ? (first.value ?? first.label) : first;
  },
  async fileAsync() { return null; },
  async uploadFileAsync() { return null; },
};

const cursorApi = {
  activeTableId: cursorData.activeTableId || null,
  activeViewId: cursorData.activeViewId || null,
  activeRecordId: cursorData.activeRecordId || null,
};

async function sandboxFetch(url, init) {
  const res = await callHost('fetchProxy', [
    String(url),
    init ? { method: init.method, headers: init.headers, body: init.body !== undefined ? String(init.body) : undefined } : undefined,
  ]);
  return {
    status: res.status,
    ok: res.ok,
    headers: res.headers || {},
    async text() { return res.text; },
    async json() { return JSON.parse(res.text); },
  };
}

const sandboxConsole = {
  log: (...a) => logs.push({ level: 'info', message: a.map((x) => (typeof x === 'object' ? JSON.stringify(x) : String(x))).join(' '), timestamp: nowIso() }),
  info: (...a) => logs.push({ level: 'info', message: a.map((x) => (typeof x === 'object' ? JSON.stringify(x) : String(x))).join(' '), timestamp: nowIso() }),
  warn: (...a) => logs.push({ level: 'warn', message: a.map((x) => (typeof x === 'object' ? JSON.stringify(x) : String(x))).join(' '), timestamp: nowIso() }),
  error: (...a) => logs.push({ level: 'error', message: a.map((x) => (typeof x === 'object' ? JSON.stringify(x) : String(x))).join(' '), timestamp: nowIso() }),
};

// Optional pre-bound convenience globals (table, view, field, record)
let activeTable = cursorApi.activeTableId
  ? wrappedTables.find((t) => t.id === cursorApi.activeTableId) || wrappedTables[0] || null
  : wrappedTables[0] || null;
let activeView = activeTable && cursorApi.activeViewId
  ? activeTable.views.find((v) => v.id === cursorApi.activeViewId) || activeTable.views[0] || null
  : (activeTable?.views?.[0] || null);
let activeField = activeTable?.fields?.[0] || null;

(async () => {
  try {
    let activeRecord = null;
    if (activeTable && cursorApi.activeRecordId !== null && cursorApi.activeRecordId !== undefined) {
      activeRecord = await activeTable.selectRecordAsync(cursorApi.activeRecordId);
    }

    const sandbox = {
      base: baseApi,
      table: activeTable,
      view: activeView,
      field: activeField,
      record: activeRecord,
      input: inputApi,
      output: outputApi,
      script: scriptApi,
      cursor: cursorApi,
      fetch: sandboxFetch,
      console: sandboxConsole,
      Math,
      Date,
      JSON,
      Array,
      Object,
      String,
      Number,
      Boolean,
      Map,
      Set,
      RegExp,
      Promise,
      Error,
      parseInt,
      parseFloat,
      isNaN,
      encodeURIComponent,
      decodeURIComponent,
      setTimeout,
      clearTimeout,
    };

    const wrappedSource = '(async () => {\\n' + workerData.code + '\\n})()';
    const ctx = vm.createContext(sandbox);
    const scriptObj = new vm.Script(wrappedSource, { filename: 'roytable-script.js' });
    const ret = await scriptObj.runInContext(ctx, { timeout: workerData.timeoutMs });

    parentPort.postMessage({
      type: 'done',
      ok: true,
      returnValue: safeClone(ret),
      outputs,
      outputVars,
      logs,
    });
  } catch (err) {
    parentPort.postMessage({
      type: 'done',
      ok: false,
      error: err && err.message ? String(err.message) : String(err),
      outputs,
      outputVars,
      logs,
    });
  }
})();
`;

export async function executeSandboxedScript(
  options: ScriptExecutionOptions,
): Promise<ScriptExecutionResult> {
  const start = Date.now();
  const timeoutMs = Math.min(Math.max(Number(options.timeoutMs || 5000), 100), 30000);

  return new Promise<ScriptExecutionResult>((resolve) => {
    let settled = false;
    const worker = new Worker(WORKER_BOOTSTRAP_CODE, {
      eval: true,
      workerData: {
        code: options.code,
        base: options.base,
        cursor: options.cursor || {},
        inputs: options.inputs || {},
        timeoutMs,
      },
      resourceLimits: {
        maxOldGenerationSizeMb: 128,
        maxYoungGenerationSizeMb: 32,
      },
    });

    const finish = (res: ScriptExecutionResult) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      worker.terminate().catch(() => undefined);
      resolve(res);
    };

    const timer = setTimeout(() => {
      finish({
        ok: false,
        timedOut: true,
        outputs: [],
        logs: [
          {
            level: 'error',
            message: `Script execution timed out after ${timeoutMs}ms and was terminated`,
            timestamp: new Date().toISOString(),
          },
        ],
        durationMs: Date.now() - start,
        error: `Script execution timed out after ${timeoutMs}ms`,
      });
    }, timeoutMs);

    worker.on('message', async (msg: any) => {
      if (!msg) return;
      if (msg.type === 'rpc_req') {
        try {
          let result: any;
          const args = msg.args || [];
          switch (msg.method) {
            case 'selectRecords':
              result = await options.adapter.selectRecords(args[0], args[1]);
              break;
            case 'selectRecord':
              result = await options.adapter.selectRecord(args[0], args[1]);
              break;
            case 'createRecord':
              result = await options.adapter.createRecord(args[0], args[1]);
              break;
            case 'updateRecord':
              result = await options.adapter.updateRecord(args[0], args[1], args[2]);
              break;
            case 'deleteRecord':
              result = await options.adapter.deleteRecord(args[0], args[1]);
              break;
            case 'createTable':
              if (!options.adapter.createTable) throw new Error('createTableAsync not supported');
              result = await options.adapter.createTable(args[0], args[1]);
              break;
            case 'fetchProxy': {
              if (options.adapter.fetchProxy) {
                result = await options.adapter.fetchProxy(args[0], args[1]);
              } else {
                const resp = await fetch(args[0], args[1]);
                const text = await resp.text();
                const headersObj: Record<string, string> = {};
                resp.headers.forEach((v, k) => {
                  headersObj[k] = v;
                });
                result = { status: resp.status, ok: resp.ok, headers: headersObj, text };
              }
              break;
            }
            default:
              throw new Error(`Unknown host RPC method: ${msg.method}`);
          }
          worker.postMessage({ type: 'rpc_res', id: msg.id, result });
        } catch (err: any) {
          worker.postMessage({
            type: 'rpc_res',
            id: msg.id,
            error: err?.message || String(err),
          });
        }
      } else if (msg.type === 'done') {
        finish({
          ok: Boolean(msg.ok),
          returnValue: msg.returnValue,
          outputs: msg.outputs || [],
          outputVars: msg.outputVars || {},
          logs: msg.logs || [],
          durationMs: Date.now() - start,
          error: msg.error,
        });
      }
    });

    worker.on('error', (err) => {
      finish({
        ok: false,
        outputs: [],
        logs: [{ level: 'error', message: err.message, timestamp: new Date().toISOString() }],
        durationMs: Date.now() - start,
        error: err.message,
      });
    });

    worker.on('exit', (code) => {
      if (!settled && code !== 0) {
        finish({
          ok: false,
          outputs: [],
          logs: [],
          durationMs: Date.now() - start,
          error: `Worker exited unexpectedly with code ${code}`,
        });
      }
    });
  });
}

// Keep backwards-compatible export
export async function executeScriptStub(options: {
  code: string;
  baseId: string;
  timeoutMs?: number;
}): Promise<ScriptExecutionResult> {
  return executeSandboxedScript({
    code: options.code,
    base: { id: options.baseId, name: options.baseId, tables: [], collaborators: [] },
    adapter: {
      selectRecords: async () => [],
      selectRecord: async () => null,
      createRecord: async () => ({ id: 1 }),
      updateRecord: async () => ({ id: 1 }),
      deleteRecord: async () => ({ deleted: true }),
    },
    timeoutMs: options.timeoutMs,
  });
}
