import { FORMULA_FUNCTIONS, type FormulaContext } from './functions';
import { parseFormula, type AstNode } from './parser';

function lookupKeyCaseInsensitive(obj: Record<string, any>, key: string): any {
  if (key in obj) return obj[key];
  const lower = key.toLowerCase();
  for (const k of Object.keys(obj)) {
    if (k.toLowerCase() === lower) return obj[k];
  }
  return undefined;
}

/**
 * Resolves 1-hop to N-hop (including 4-hop) cross-link field chains:
 * e.g., {Project}.{Client}.{Region}.{Country} or {Tasks}.{Hours}
 */
function resolveFieldChain(record: Record<string, any>, path: string[]): any {
  let current: any = record;

  for (let i = 0; i < path.length; i++) {
    const key = path[i];
    if (current === null || current === undefined) return null;

    if (Array.isArray(current)) {
      const mapped = current.flatMap((item) => {
        if (item && typeof item === 'object') {
          const v = lookupKeyCaseInsensitive(item, key);
          return Array.isArray(v) ? v : [v];
        }
        return [null];
      });
      current = mapped;
    } else if (typeof current === 'object') {
      current = lookupKeyCaseInsensitive(current, key);
    } else {
      return null;
    }
  }

  return current === undefined ? null : current;
}

function evalNode(node: AstNode, ctx: FormulaContext): any {
  switch (node.type) {
    case 'NumberLiteral':
      return node.value;
    case 'StringLiteral':
      return node.value;
    case 'BooleanLiteral':
      return node.value;
    case 'NullLiteral':
      return null;

    case 'FieldChain':
      return resolveFieldChain(ctx.record || {}, node.path);

    case 'UnaryExpr': {
      const val = evalNode(node.operand, ctx);
      if (node.op === '-') return -Number(val ?? 0);
      if (node.op === '+') return +Number(val ?? 0);
      if (node.op === '!') return !val;
      return val;
    }

    case 'BinaryExpr': {
      const op = node.op;
      if (op === '&&') return Boolean(evalNode(node.left, ctx)) && Boolean(evalNode(node.right, ctx));
      if (op === '||') return Boolean(evalNode(node.left, ctx)) || Boolean(evalNode(node.right, ctx));

      const l = evalNode(node.left, ctx);
      const r = evalNode(node.right, ctx);

      switch (op) {
        case '+':
          if (typeof l === 'string' || typeof r === 'string') {
            return `${l ?? ''}${r ?? ''}`;
          }
          return Number(l ?? 0) + Number(r ?? 0);
        case '-':
          return Number(l ?? 0) - Number(r ?? 0);
        case '*':
          return Number(l ?? 0) * Number(r ?? 0);
        case '/': {
          const denom = Number(r ?? 0);
          return denom === 0 ? null : Number(l ?? 0) / denom;
        }
        case '%': {
          const denom = Number(r ?? 0);
          return denom === 0 ? null : Number(l ?? 0) % denom;
        }
        case '^':
          return Math.pow(Number(l ?? 0), Number(r ?? 0));
        case '&':
          return `${l ?? ''}${r ?? ''}`;
        case '=':
        case '==':
          return l == r;
        case '!=':
        case '<>':
          return l != r;
        case '<':
          return Number(l) < Number(r);
        case '<=':
          return Number(l) <= Number(r);
        case '>':
          return Number(l) > Number(r);
        case '>=':
          return Number(l) >= Number(r);
        default:
          return null;
      }
    }

    case 'MethodCall': {
      // e.g. {Tasks}.{Hours}.SUM() or {Tasks}.{Name}.ARRAYJOIN(", ")
      const targetVal = evalNode(node.target, ctx);
      const extraArgs = node.args.map((a) => evalNode(a, ctx));
      const fn = FORMULA_FUNCTIONS[node.method];
      if (!fn) {
        throw new Error(`Unknown method .${node.method}()`);
      }
      return fn([targetVal, ...extraArgs], ctx);
    }

    case 'FunctionCall': {
      const fn = FORMULA_FUNCTIONS[node.name];
      if (!fn) {
        throw new Error(`Unknown formula function: ${node.name}`);
      }
      // Short-circuit IF
      if (node.name === 'IF') {
        const cond = evalNode(node.args[0], ctx);
        if (cond) return node.args[1] ? evalNode(node.args[1], ctx) : null;
        return node.args[2] ? evalNode(node.args[2], ctx) : null;
      }
      const evaluatedArgs = node.args.map((arg) => evalNode(arg, ctx));
      return fn(evaluatedArgs, ctx);
    }
  }
}

export function evaluateFormula(expression: string, ctx: FormulaContext): any {
  const ast = parseFormula(expression);
  return evalNode(ast, ctx);
}

export function evaluateAst(ast: AstNode, ctx: FormulaContext): any {
  return evalNode(ast, ctx);
}
