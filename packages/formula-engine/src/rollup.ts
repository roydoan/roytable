import type { ConditionFilterRule, RollupAggregate } from '@nc/shared';
import { evaluateFormula } from './evaluator';

function isBlank(v: any): boolean {
  if (v === null || v === undefined) return true;
  if (typeof v === 'string' && v.trim() === '') return true;
  if (Array.isArray(v) && v.length === 0) return true;
  return false;
}

export function matchesConditionRule(row: Record<string, any>, rule: ConditionFilterRule): boolean {
  const raw = row?.[rule.field];
  const target = rule.value;

  switch (rule.op) {
    case 'eq':
      return raw == target;
    case 'neq':
      return raw != target;
    case 'gt':
      return Number(raw) > Number(target);
    case 'gte':
      return Number(raw) >= Number(target);
    case 'lt':
      return Number(raw) < Number(target);
    case 'lte':
      return Number(raw) <= Number(target);
    case 'like':
      return String(raw ?? '').toLowerCase().includes(String(target ?? '').toLowerCase());
    case 'notLike':
      return !String(raw ?? '').toLowerCase().includes(String(target ?? '').toLowerCase());
    case 'isBlank':
      return isBlank(raw);
    case 'isNotBlank':
      return !isBlank(raw);
    case 'in': {
      const list = Array.isArray(target) ? target : [target];
      return list.some((t) => t == raw);
    }
    case 'notIn': {
      const list = Array.isArray(target) ? target : [target];
      return !list.some((t) => t == raw);
    }
    default:
      return true;
  }
}

export function filterLinkedRows(
  rows: Record<string, any>[],
  conditions?: ConditionFilterRule[],
  logicalOp: 'and' | 'or' = 'and',
): Record<string, any>[] {
  if (!conditions || conditions.length === 0) return rows;
  return rows.filter((row) =>
    logicalOp === 'or'
      ? conditions.some((c) => matchesConditionRule(row, c))
      : conditions.every((c) => matchesConditionRule(row, c)),
  );
}

export interface LookupEvalOptions {
  conditions?: ConditionFilterRule[];
  logicalOp?: 'and' | 'or';
  sortField?: string;
  sortDirection?: 'asc' | 'desc';
  limit?: number;
}

export function evaluateLookup(
  linkedRows: Record<string, any>[],
  lookupField: string,
  options?: LookupEvalOptions,
): any[] {
  let rows = filterLinkedRows(linkedRows, options?.conditions, options?.logicalOp);

  if (options?.sortField) {
    const sf = options.sortField;
    const desc = options.sortDirection === 'desc';
    rows = [...rows].sort((a, b) => {
      const va = a?.[sf];
      const vb = b?.[sf];
      if (typeof va === 'number' && typeof vb === 'number') return desc ? vb - va : va - vb;
      return desc
        ? String(vb ?? '').localeCompare(String(va ?? ''))
        : String(va ?? '').localeCompare(String(vb ?? ''));
    });
  }

  if (options?.limit && options.limit > 0) {
    rows = rows.slice(0, options.limit);
  }

  return rows.map((r) => r?.[lookupField] ?? null);
}

export interface RollupEvalOptions {
  conditions?: ConditionFilterRule[];
  logicalOp?: 'and' | 'or';
  formulaExpression?: string;
}

/**
 * Evaluates all 10 RoyTable Rollup aggregates:
 * count, countAll, min, max, avg, sum, countDistinct, sumDistinct, avgDistinct, formula
 */
export function evaluateRollup(
  linkedRows: Record<string, any>[],
  rollupField: string,
  aggregate: RollupAggregate,
  options?: RollupEvalOptions,
): any {
  const filtered = filterLinkedRows(linkedRows, options?.conditions, options?.logicalOp);
  const rawValues = filtered.map((r) => r?.[rollupField]);
  const nonEmptyValues = rawValues.filter((v) => !isBlank(v));
  const numericValues = nonEmptyValues
    .map((v) => Number(v))
    .filter((n) => !Number.isNaN(n));

  switch (aggregate) {
    case 'countAll':
      return filtered.length;

    case 'count':
      return nonEmptyValues.length;

    case 'sum':
      return numericValues.reduce((acc, n) => acc + n, 0);

    case 'avg':
      return numericValues.length
        ? numericValues.reduce((acc, n) => acc + n, 0) / numericValues.length
        : 0;

    case 'min':
      return numericValues.length ? Math.min(...numericValues) : null;

    case 'max':
      return numericValues.length ? Math.max(...numericValues) : null;

    case 'countDistinct': {
      const distinct = new Set(nonEmptyValues.map((v) => JSON.stringify(v)));
      return distinct.size;
    }

    case 'sumDistinct': {
      const distinctNums = Array.from(new Set(numericValues));
      return distinctNums.reduce((acc, n) => acc + n, 0);
    }

    case 'avgDistinct': {
      const distinctNums = Array.from(new Set(numericValues));
      return distinctNums.length
        ? distinctNums.reduce((acc, n) => acc + n, 0) / distinctNums.length
        : 0;
    }

    case 'formula': {
      const expr = options?.formulaExpression?.trim();
      if (!expr) return null;
      return evaluateFormula(expr, {
        record: {
          values: nonEmptyValues,
          [rollupField]: nonEmptyValues,
        },
      });
    }

    default:
      return null;
  }
}
