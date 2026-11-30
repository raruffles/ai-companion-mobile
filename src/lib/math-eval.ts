/**
 * Safe recursive-descent math evaluator & unit converter (zero eval / zero Function).
 */

type Token =
  | { type: "num"; value: number }
  | { type: "op"; value: "+" | "-" | "*" | "/" | "^" | "%" }
  | { type: "lparen" }
  | { type: "rparen" };

function tokenize(expr: string): Token[] {
  const clean = expr
    .replace(/,/g, ".")
    .replace(/[×x]/gi, "*")
    .replace(/÷/g, "/")
    .replace(/\s+/g, "");
  const tokens: Token[] = [];
  let i = 0;

  while (i < clean.length) {
    const ch = clean[i];
    if ((ch >= "0" && ch <= "9") || ch === ".") {
      let numStr = "";
      let dotCount = 0;
      while (i < clean.length && ((clean[i] >= "0" && clean[i] <= "9") || clean[i] === ".")) {
        if (clean[i] === ".") dotCount++;
        if (dotCount > 1) throw new Error("Invalid number format");
        numStr += clean[i++];
      }
      const value = Number(numStr);
      if (!Number.isFinite(value)) throw new Error("Invalid number");
      tokens.push({ type: "num", value });
      continue;
    }
    if (ch === "+" || ch === "-" || ch === "*" || ch === "/" || ch === "^" || ch === "%") {
      tokens.push({ type: "op", value: ch });
      i++;
      continue;
    }
    if (ch === "(") {
      tokens.push({ type: "lparen" });
      i++;
      continue;
    }
    if (ch === ")") {
      tokens.push({ type: "rparen" });
      i++;
      continue;
    }
    throw new Error(`Unsupported character: ${ch}`);
  }
  return tokens;
}

export function evaluateSafeMath(expression: string): number {
  const tokens = tokenize(expression);
  if (tokens.length === 0) throw new Error("Empty expression");
  let pos = 0;

  const peek = () => tokens[pos];
  const consume = () => tokens[pos++];

  const parseAddSub = (): number => {
    let left = parseMulDiv();
    while (peek()?.type === "op" && (peek() as { value: string }).value.match(/^[+-]$/)) {
      const op = (consume() as { type: "op"; value: "+" | "-" }).value;
      const right = parseMulDiv();
      left = op === "+" ? left + right : left - right;
    }
    return left;
  };

  const parseMulDiv = (): number => {
    let left = parsePower();
    while (peek()?.type === "op" && (peek() as { value: string }).value.match(/^[*/%]$/)) {
      const op = (consume() as { type: "op"; value: "*" | "/" | "%" }).value;
      const right = parsePower();
      if (op === "*") left *= right;
      else if (op === "/") {
        if (right === 0) throw new Error("Division by zero");
        left /= right;
      } else {
        if (right === 0) throw new Error("Modulo by zero");
        left %= right;
      }
    }
    return left;
  };

  const parsePower = (): number => {
    const base = parseUnary();
    if (peek()?.type === "op" && (peek() as { value: string }).value === "^") {
      consume();
      const exp = parsePower();
      return Math.pow(base, exp);
    }
    return base;
  };

  const parseUnary = (): number => {
    const t = peek();
    if (t?.type === "op" && t.value === "+") {
      consume();
      return parseUnary();
    }
    if (t?.type === "op" && t.value === "-") {
      consume();
      return -parseUnary();
    }
    return parsePrimary();
  };

  const parsePrimary = (): number => {
    const t = peek();
    if (!t) throw new Error("Unexpected end of expression");
    if (t.type === "num") {
      consume();
      return t.value;
    }
    if (t.type === "lparen") {
      consume();
      const val = parseAddSub();
      if (peek()?.type !== "rparen") throw new Error("Missing closing parenthesis");
      consume();
      return val;
    }
    throw new Error("Unexpected token in expression");
  };

  const result = parseAddSub();
  if (pos < tokens.length) throw new Error("Trailing tokens in expression");
  if (!Number.isFinite(result)) throw new Error("Result out of range");
  return Number(result.toFixed(6));
}

export function convertUnit(
  value: number,
  fromUnit: string,
  toUnit: string,
): { ok: true; result: number; unit: string } | { ok: false } {
  const from = fromUnit.toLowerCase().trim();
  const to = toUnit.toLowerCase().trim();

  if (from === to) return { ok: true, result: value, unit: to };

  // Temperature
  if ((from === "c" || from === "celsius") && (to === "f" || to === "fahrenheit")) {
    return { ok: true, result: Number(((value * 9) / 5 + 32).toFixed(2)), unit: "°F" };
  }
  if ((from === "f" || from === "fahrenheit") && (to === "c" || to === "celsius")) {
    return { ok: true, result: Number((((value - 32) * 5) / 9).toFixed(2)), unit: "°C" };
  }

  // Distance to meters
  const lengthToMeters: Record<string, number> = {
    mm: 0.001,
    cm: 0.01,
    m: 1,
    km: 1000,
    in: 0.0254,
    ft: 0.3048,
    mi: 1609.344,
    miles: 1609.344,
    milhas: 1609.344,
  };
  if (from in lengthToMeters && to in lengthToMeters) {
    const result = (value * lengthToMeters[from]) / lengthToMeters[to];
    return { ok: true, result: Number(result.toFixed(4)), unit: to };
  }

  // Mass to kg
  const massToKg: Record<string, number> = {
    g: 0.001,
    kg: 1,
    lb: 0.45359237,
    lbs: 0.45359237,
    oz: 0.0283495,
  };
  if (from in massToKg && to in massToKg) {
    const result = (value * massToKg[from]) / massToKg[to];
    return { ok: true, result: Number(result.toFixed(4)), unit: to };
  }

  return { ok: false };
}
