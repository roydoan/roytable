export type TokenType =
  | 'NUMBER'
  | 'STRING'
  | 'FIELD'
  | 'IDENT'
  | 'OP'
  | 'LPAREN'
  | 'RPAREN'
  | 'COMMA'
  | 'DOT'
  | 'EOF';

export interface Token {
  type: TokenType;
  value: string;
  pos: number;
}

const TWO_CHAR_OPS = new Set(['==', '!=', '<>', '<=', '>=', '&&', '||']);
const ONE_CHAR_OPS = new Set(['+', '-', '*', '/', '%', '^', '&', '=', '<', '>', '!']);

export function tokenize(input: string): Token[] {
  const tokens: Token[] = [];
  let i = 0;

  while (i < input.length) {
    const ch = input[i];

    // Whitespace
    if (/\s/.test(ch)) {
      i++;
      continue;
    }

    // Number literal (integer or float)
    if (/[0-9]/.test(ch) || (ch === '.' && i + 1 < input.length && /[0-9]/.test(input[i + 1]))) {
      const start = i;
      let hasDot = ch === '.';
      i++;
      while (i < input.length) {
        const c = input[i];
        if (/[0-9]/.test(c)) {
          i++;
        } else if (c === '.' && !hasDot) {
          hasDot = true;
          i++;
        } else {
          break;
        }
      }
      tokens.push({ type: 'NUMBER', value: input.slice(start, i), pos: start });
      continue;
    }

    // String literal ('...' or "...")
    if (ch === '"' || ch === "'") {
      const quote = ch;
      const start = i;
      i++;
      let out = '';
      let closed = false;
      while (i < input.length) {
        const c = input[i];
        if (c === '\\' && i + 1 < input.length) {
          const next = input[i + 1];
          if (next === 'n') out += '\n';
          else if (next === 't') out += '\t';
          else if (next === 'r') out += '\r';
          else if (next === '\\' || next === '"' || next === "'") out += next;
          else out += '\\' + next;
          i += 2;
        } else if (c === quote) {
          i++;
          closed = true;
          break;
        } else {
          out += c;
          i++;
        }
      }
      if (!closed) {
        throw new SyntaxError(`Unterminated string literal at position ${start}`);
      }
      tokens.push({ type: 'STRING', value: out, pos: start });
      continue;
    }

    // Field reference {Field Name}
    if (ch === '{') {
      const start = i;
      i++;
      let name = '';
      let closed = false;
      while (i < input.length) {
        if (input[i] === '}') {
          i++;
          closed = true;
          break;
        }
        name += input[i];
        i++;
      }
      if (!closed) {
        throw new SyntaxError(`Unterminated field reference at position ${start}`);
      }
      const trimmed = name.trim();
      if (!trimmed) {
        throw new SyntaxError(`Empty field reference at position ${start}`);
      }
      tokens.push({ type: 'FIELD', value: trimmed, pos: start });
      continue;
    }

    // Punctuation
    if (ch === '(') {
      tokens.push({ type: 'LPAREN', value: '(', pos: i++ });
      continue;
    }
    if (ch === ')') {
      tokens.push({ type: 'RPAREN', value: ')', pos: i++ });
      continue;
    }
    if (ch === ',') {
      tokens.push({ type: 'COMMA', value: ',', pos: i++ });
      continue;
    }
    if (ch === '.') {
      tokens.push({ type: 'DOT', value: '.', pos: i++ });
      continue;
    }

    // Operators (2-char before 1-char)
    const two = input.slice(i, i + 2);
    if (TWO_CHAR_OPS.has(two)) {
      tokens.push({ type: 'OP', value: two, pos: i });
      i += 2;
      continue;
    }
    if (ONE_CHAR_OPS.has(ch)) {
      tokens.push({ type: 'OP', value: ch, pos: i++ });
      continue;
    }

    // Identifiers (function names, TRUE/FALSE/NULL, keyword AND/OR/NOT)
    if (/[A-Za-z_]/.test(ch)) {
      const start = i;
      i++;
      while (i < input.length && /[A-Za-z0-9_]/.test(input[i])) {
        i++;
      }
      tokens.push({ type: 'IDENT', value: input.slice(start, i), pos: start });
      continue;
    }

    throw new SyntaxError(`Unexpected character '${ch}' at position ${i}`);
  }

  tokens.push({ type: 'EOF', value: '', pos: i });
  return tokens;
}
