import {
  FORMULA_FUNCTION_CATALOG,
  FORMULA_FUNCTIONS,
  type FormulaReturnType,
} from './functions';
import { parseFormula, type AstNode } from './parser';

export interface FormulaValidationResult {
  valid: boolean;
  returnType?: FormulaReturnType;
  referencedFields?: string[];
  referencedPaths?: string[][];
  error?: string;
}

const CATALOG_BY_NAME = new Map(FORMULA_FUNCTION_CATALOG.map((f) => [f.name, f]));

function inferReturnType(node: AstNode): FormulaReturnType {
  switch (node.type) {
    case 'NumberLiteral':
      return 'number';
    case 'StringLiteral':
      return 'string';
    case 'BooleanLiteral':
      return 'boolean';
    case 'NullLiteral':
      return 'unknown';
    case 'FieldChain':
      return 'unknown';
    case 'UnaryExpr':
      return node.op === '!' ? 'boolean' : 'number';
    case 'BinaryExpr':
      if (['=', '==', '!=', '<>', '<', '<=', '>', '>=', '&&', '||'].includes(node.op)) {
        return 'boolean';
      }
      if (node.op === '&') return 'string';
      if (node.op === '+') {
        const lt = inferReturnType(node.left);
        const rt = inferReturnType(node.right);
        return lt === 'string' || rt === 'string' ? 'string' : 'number';
      }
      return 'number';
    case 'MethodCall':
      return CATALOG_BY_NAME.get(node.method)?.returnType ?? 'unknown';
    case 'FunctionCall':
      if (node.name === 'IF' && node.args[1]) {
        return inferReturnType(node.args[1]);
      }
      return CATALOG_BY_NAME.get(node.name)?.returnType ?? 'unknown';
  }
}

function collectAstReferences(
  node: AstNode,
  paths: string[][],
  unknownFunctions: string[],
): void {
  switch (node.type) {
    case 'FieldChain':
      paths.push(node.path);
      break;
    case 'UnaryExpr':
      collectAstReferences(node.operand, paths, unknownFunctions);
      break;
    case 'BinaryExpr':
      collectAstReferences(node.left, paths, unknownFunctions);
      collectAstReferences(node.right, paths, unknownFunctions);
      break;
    case 'MethodCall':
      if (!FORMULA_FUNCTIONS[node.method]) unknownFunctions.push(node.method);
      collectAstReferences(node.target, paths, unknownFunctions);
      node.args.forEach((a) => collectAstReferences(a, paths, unknownFunctions));
      break;
    case 'FunctionCall':
      if (!FORMULA_FUNCTIONS[node.name]) unknownFunctions.push(node.name);
      node.args.forEach((a) => collectAstReferences(a, paths, unknownFunctions));
      break;
    default:
      break;
  }
}

export function validateFormula(
  expression: string,
  availableFieldNames?: string[],
): FormulaValidationResult {
  try {
    const ast = parseFormula(expression);
    const paths: string[][] = [];
    const unknownFunctions: string[] = [];
    collectAstReferences(ast, paths, unknownFunctions);

    if (unknownFunctions.length > 0) {
      return {
        valid: false,
        error: `Unknown function: ${unknownFunctions[0]}`,
      };
    }

    const rootFields = Array.from(new Set(paths.map((p) => p[0])));
    if (availableFieldNames && availableFieldNames.length > 0) {
      const lowerSet = new Set(availableFieldNames.map((f) => f.toLowerCase()));
      for (const field of rootFields) {
        if (!lowerSet.has(field.toLowerCase())) {
          return {
            valid: false,
            error: `Field ${field} is not available`,
          };
        }
      }
    }

    return {
      valid: true,
      returnType: inferReturnType(ast),
      referencedFields: rootFields,
      referencedPaths: paths,
    };
  } catch (err: any) {
    return {
      valid: false,
      error: err?.message || 'Invalid formula syntax',
    };
  }
}

export function validateFormulaSyntax(expression: string): FormulaValidationResult {
  return validateFormula(expression);
}
