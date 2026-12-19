/**
 * A small arithmetic evaluator for the `calculate` tool. It parses numbers,
 * + - * / % ^, brackets, a few constants and named functions; it never runs
 * code (no eval, no property access).
 */

type Token =
  | { type: 'number'; value: number }
  | { type: 'name'; value: string }
  | { type: 'op'; value: string };

const FUNCTIONS: Record<string, (args: number[]) => number> = {
  abs: ([x]) => Math.abs(need(x)),
  sqrt: ([x]) => Math.sqrt(need(x)),
  cbrt: ([x]) => Math.cbrt(need(x)),
  exp: ([x]) => Math.exp(need(x)),
  ln: ([x]) => Math.log(need(x)),
  log: ([x, base]) =>
    base === undefined
      ? Math.log10(need(x))
      : Math.log(need(x)) / Math.log(base),
  log10: ([x]) => Math.log10(need(x)),
  floor: ([x]) => Math.floor(need(x)),
  ceil: ([x]) => Math.ceil(need(x)),
  round: ([x, digits = 0]) => {
    const factor = 10 ** digits;
    return Math.round(need(x) * factor) / factor;
  },
  pow: ([x, y]) => need(x) ** need(y),
  min: args => Math.min(...needAll(args)),
  max: args => Math.max(...needAll(args)),
  sum: args => needAll(args).reduce((total, value) => total + value, 0),
  avg: args =>
    needAll(args).reduce((total, value) => total + value, 0) / args.length,
  median: args => {
    const sorted = [...needAll(args)].sort((a, b) => a - b);
    const middle = Math.floor(sorted.length / 2);
    return sorted.length % 2
      ? sorted[middle]!
      : (sorted[middle - 1]! + sorted[middle]!) / 2;
  },
  /** Percent change from `from` to `to`. */
  pct_change: ([from, to]) => ((need(to) - need(from)) / need(from)) * 100,
  /** `part` as a percent of `total`. */
  percent: ([part, total]) => (need(part) / need(total)) * 100,
};

const CONSTANTS: Record<string, number> = { pi: Math.PI, e: Math.E };

function need(value: number | undefined): number {
  if (value === undefined)
    throw new Error('A function is missing an argument.');
  return value;
}

function needAll(values: number[]): number[] {
  if (!values.length)
    throw new Error('A function needs at least one argument.');
  return values;
}

const MAX_EXPRESSION_LENGTH = 2_000;

function tokenize(source: string): Token[] {
  if (source.length > MAX_EXPRESSION_LENGTH) {
    throw new Error(
      `Expressions are limited to ${MAX_EXPRESSION_LENGTH} characters.`
    );
  }
  const tokens: Token[] = [];
  let index = 0;
  while (index < source.length) {
    const char = source[index]!;
    if (/\s/.test(char)) {
      index += 1;
      continue;
    }
    const number = /^(\d[\d_]*(\.\d+)?|\.\d+)([eE][+-]?\d+)?/.exec(
      source.slice(index)
    );
    if (number) {
      tokens.push({
        type: 'number',
        value: Number(number[0].replace(/_/g, '')),
      });
      index += number[0].length;
      continue;
    }
    const name = /^[a-zA-Z_]\w*/.exec(source.slice(index));
    if (name) {
      tokens.push({ type: 'name', value: name[0].toLowerCase() });
      index += name[0].length;
      continue;
    }
    if (source.startsWith('**', index)) {
      tokens.push({ type: 'op', value: '^' });
      index += 2;
      continue;
    }
    const op = { '×': '*', '÷': '/', '−': '-' }[char] ?? char;
    if ('+-*/%^(),'.includes(op)) {
      tokens.push({ type: 'op', value: op });
      index += 1;
      continue;
    }
    throw new Error(`Unexpected "${char}" at position ${index + 1}.`);
  }
  return tokens;
}

class Parser {
  private position = 0;

  constructor(private readonly tokens: Token[]) {}

  parse(): number {
    const value = this.additive();
    if (this.position < this.tokens.length) {
      throw new Error('Unexpected input after the end of the expression.');
    }
    return value;
  }

  private peek(value: string) {
    const token = this.tokens[this.position];
    return token?.type === 'op' && token.value === value;
  }

  private expect(value: string) {
    if (!this.peek(value)) throw new Error(`Expected "${value}".`);
    this.position += 1;
  }

  private additive(): number {
    let value = this.multiplicative();
    while (this.peek('+') || this.peek('-')) {
      const op = (this.tokens[this.position++] as { value: string }).value;
      const right = this.multiplicative();
      value = op === '+' ? value + right : value - right;
    }
    return value;
  }

  private multiplicative(): number {
    let value = this.unary();
    while (this.peek('*') || this.peek('/') || this.peek('%')) {
      const op = (this.tokens[this.position++] as { value: string }).value;
      const right = this.unary();
      if (op === '*') value *= right;
      else if (right === 0) throw new Error('Division by zero.');
      else value = op === '/' ? value / right : value % right;
    }
    return value;
  }

  private unary(): number {
    if (this.peek('-')) {
      this.position += 1;
      return -this.unary();
    }
    if (this.peek('+')) {
      this.position += 1;
      return this.unary();
    }
    return this.power();
  }

  private power(): number {
    const base = this.primary();
    if (this.peek('^')) {
      this.position += 1;
      return base ** this.unary();
    }
    return base;
  }

  private primary(): number {
    const token = this.tokens[this.position];
    if (!token) throw new Error('The expression ended too early.');

    if (token.type === 'number') {
      this.position += 1;
      return token.value;
    }

    if (token.type === 'name') {
      this.position += 1;
      if (this.peek('(')) {
        const fn = FUNCTIONS[token.value];
        if (!fn) throw new Error(`Unknown function "${token.value}".`);
        this.position += 1;
        const args: number[] = [];
        if (!this.peek(')')) {
          args.push(this.additive());
          while (this.peek(',')) {
            this.position += 1;
            args.push(this.additive());
          }
        }
        this.expect(')');
        return fn(args);
      }
      const constant = CONSTANTS[token.value];
      if (constant === undefined)
        throw new Error(`Unknown name "${token.value}".`);
      return constant;
    }

    if (token.value === '(') {
      this.position += 1;
      const value = this.additive();
      this.expect(')');
      return value;
    }

    throw new Error(`Unexpected "${token.value}".`);
  }
}

/** Evaluates one expression; throws a readable error when it cannot. */
export function evaluateExpression(expression: string): number {
  const value = new Parser(tokenize(expression)).parse();
  if (!Number.isFinite(value))
    throw new Error('The result is not a finite number.');
  // Drop float noise such as 0.1 + 0.2 = 0.30000000000000004.
  return Number(value.toPrecision(15));
}

export interface CalculationResult {
  expression: string;
  result?: number;
  error?: string;
}

export function calculateAll(expressions: string[]): CalculationResult[] {
  return expressions.map(expression => {
    try {
      return { expression, result: evaluateExpression(expression) };
    } catch (error) {
      return {
        expression,
        error: error instanceof Error ? error.message : String(error),
      };
    }
  });
}

export const CALCULATE_FUNCTIONS = Object.keys(FUNCTIONS);
