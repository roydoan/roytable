import { tokenize, type Token } from './lexer';

export type AstNode =
  | { type: 'NumberLiteral'; value: number }
  | { type: 'StringLiteral'; value: string }
  | { type: 'BooleanLiteral'; value: boolean }
  | { type: 'NullLiteral' }
  | { type: 'FieldChain'; path: string[] }
  | { type: 'MethodCall'; target: AstNode; method: string; args: AstNode[] }
  | { type: 'FunctionCall'; name: string; args: AstNode[] }
  | { type: 'UnaryExpr'; op: string; operand: AstNode }
  | { type: 'BinaryExpr'; op: string; left: AstNode; right: AstNode };

class Parser {
  private pos = 0;

  constructor(private readonly tokens: Token[]) {}

  private peek(): Token {
    return this.tokens[this.pos];
  }

  private next(): Token {
    return this.tokens[this.pos++];
  }

  private expect(type: Token['type'], msg?: string): Token {
    const tok = this.peek();
    if (tok.type !== type) {
      throw new SyntaxError(msg || `Expected ${type} but got ${tok.type} ('${tok.value}') at pos ${tok.pos}`);
    }
    return this.next();
  }

  parse(): AstNode {
    const expr = this.parseOr();
    if (this.peek().type !== 'EOF') {
      throw new SyntaxError(`Unexpected token '${this.peek().value}' at position ${this.peek().pos}`);
    }
    return expr;
  }

  private parseOr(): AstNode {
    let left = this.parseAnd();
    while (this.peek().type === 'OP' && this.peek().value === '||') {
      const op = this.next().value;
      const right = this.parseAnd();
      left = { type: 'BinaryExpr', op, left, right };
    }
    return left;
  }

  private parseAnd(): AstNode {
    let left = this.parseComparison();
    while (this.peek().type === 'OP' && this.peek().value === '&&') {
      const op = this.next().value;
      const right = this.parseComparison();
      left = { type: 'BinaryExpr', op, left, right };
    }
    return left;
  }

  private parseComparison(): AstNode {
    let left = this.parseConcat();
    while (
      this.peek().type === 'OP' &&
      ['=', '==', '!=', '<>', '<', '<=', '>', '>='].includes(this.peek().value)
    ) {
      const op = this.next().value;
      const right = this.parseConcat();
      left = { type: 'BinaryExpr', op, left, right };
    }
    return left;
  }

  private parseConcat(): AstNode {
    let left = this.parseAdditive();
    while (this.peek().type === 'OP' && this.peek().value === '&') {
      const op = this.next().value;
      const right = this.parseAdditive();
      left = { type: 'BinaryExpr', op, left, right };
    }
    return left;
  }

  private parseAdditive(): AstNode {
    let left = this.parseMultiplicative();
    while (this.peek().type === 'OP' && (this.peek().value === '+' || this.peek().value === '-')) {
      const op = this.next().value;
      const right = this.parseMultiplicative();
      left = { type: 'BinaryExpr', op, left, right };
    }
    return left;
  }

  private parseMultiplicative(): AstNode {
    let left = this.parsePower();
    while (
      this.peek().type === 'OP' &&
      (this.peek().value === '*' || this.peek().value === '/' || this.peek().value === '%')
    ) {
      const op = this.next().value;
      const right = this.parsePower();
      left = { type: 'BinaryExpr', op, left, right };
    }
    return left;
  }

  private parsePower(): AstNode {
    let left = this.parseUnary();
    while (this.peek().type === 'OP' && this.peek().value === '^') {
      const op = this.next().value;
      const right = this.parseUnary();
      left = { type: 'BinaryExpr', op, left, right };
    }
    return left;
  }

  private parseUnary(): AstNode {
    if (this.peek().type === 'OP' && ['-', '+', '!'].includes(this.peek().value)) {
      const op = this.next().value;
      const operand = this.parseUnary();
      return { type: 'UnaryExpr', op, operand };
    }
    return this.parsePostfix();
  }

  private parsePostfix(): AstNode {
    let node = this.parsePrimary();

    // Support chained .{Field} hops (up to 4+ hops) and .METHOD(args)
    while (this.peek().type === 'DOT') {
      this.next(); // consume '.'
      const nextTok = this.peek();

      if (nextTok.type === 'FIELD') {
        const fieldName = this.next().value;
        if (node.type === 'FieldChain') {
          node = { type: 'FieldChain', path: [...node.path, fieldName] };
        } else {
          throw new SyntaxError(`Cannot access field {${fieldName}} on non-field expression`);
        }
      } else if (nextTok.type === 'IDENT') {
        const methodName = this.next().value.toUpperCase();
        this.expect('LPAREN', `Expected '(' after method .${methodName}`);
        const args = this.parseArgList();
        node = { type: 'MethodCall', target: node, method: methodName, args };
      } else {
        throw new SyntaxError(`Expected {Field} or method name after '.' at position ${nextTok.pos}`);
      }
    }

    return node;
  }

  private parseArgList(): AstNode[] {
    const args: AstNode[] = [];
    if (this.peek().type !== 'RPAREN') {
      args.push(this.parseOr());
      while (this.peek().type === 'COMMA') {
        this.next();
        args.push(this.parseOr());
      }
    }
    this.expect('RPAREN', `Expected ')' to close argument list`);
    return args;
  }

  private parsePrimary(): AstNode {
    const tok = this.peek();

    if (tok.type === 'NUMBER') {
      this.next();
      return { type: 'NumberLiteral', value: Number(tok.value) };
    }

    if (tok.type === 'STRING') {
      this.next();
      return { type: 'StringLiteral', value: tok.value };
    }

    if (tok.type === 'FIELD') {
      this.next();
      return { type: 'FieldChain', path: [tok.value] };
    }

    if (tok.type === 'LPAREN') {
      this.next();
      const expr = this.parseOr();
      this.expect('RPAREN', `Expected ')' at position ${this.peek().pos}`);
      return expr;
    }

    if (tok.type === 'IDENT') {
      const ident = this.next().value;
      const upper = ident.toUpperCase();

      if (this.peek().type === 'LPAREN') {
        this.next(); // consume '('
        const args = this.parseArgList();
        return { type: 'FunctionCall', name: upper, args };
      }

      if (upper === 'TRUE') return { type: 'BooleanLiteral', value: true };
      if (upper === 'FALSE') return { type: 'BooleanLiteral', value: false };
      if (upper === 'NULL' || upper === 'BLANK') return { type: 'NullLiteral' };

      // Bare identifier treated as single field name
      return { type: 'FieldChain', path: [ident] };
    }

    throw new SyntaxError(`Unexpected token '${tok.value || tok.type}' at position ${tok.pos}`);
  }
}

export function parseFormula(expression: string): AstNode {
  const trimmed = expression.trim();
  if (!trimmed) {
    throw new SyntaxError('Formula expression cannot be empty');
  }
  const tokens = tokenize(trimmed);
  return new Parser(tokens).parse();
}
