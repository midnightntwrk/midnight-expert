# Troubleshooting and Common Mistakes

Definitive reference for diagnosing Compact compiler errors, correcting wrong syntax patterns, and avoiding functions that do not exist. Organized by error category for fast lookup.

## Functions That Do Not Exist

These functions are commonly assumed to be built-in but are not part of Compact. Attempting to use them produces `unbound identifier` errors.

### public_key()

There is no built-in key derivation function. Derive public keys using `persistentHash` with a domain-separation tag:

```compact
// Wrong -- unbound identifier public_key
const pk = public_key(sk);

// Correct -- persistentHash pattern
circuit get_public_key(sk: Bytes<32>): Bytes<32> {
  return persistentHash<Vector<2, Bytes<32>>>([
    pad(32, "myapp:pk:"), sk
  ]);
}
```

### verify_signature()

Signature verification cannot run inside a ZK circuit. Verify signatures off-chain in the witness (TypeScript prover) and pass the boolean result into the circuit:

```compact
// Wrong -- unbound identifier verify_signature
const valid = verify_signature(msg, sig, pk);

// Correct -- verify off-chain, pass result as witness
witness signature_valid(msg: Bytes<32>, pk: Bytes<32>): Boolean;

export circuit submit(msg: Bytes<32>, pk: Bytes<32>): [] {
  assert(disclose(signature_valid(msg, pk)), "Invalid signature");
}
```

### random()

ZK circuits are deterministic. There is no source of randomness inside a circuit. Provide randomness from the prover via a witness:

```compact
// Wrong -- unbound identifier random
const r = random();

// Correct -- randomness comes from the prover
witness get_random_value(): Bytes<32>;

export ledger ledger_commitment: Bytes<32>;

export circuit commit(value: Field): [] {
  const rand = get_random_value();
  ledger_commitment = persistentCommit<Field>(value, rand);
}
```

## Compiler Error Reference

Table mapping error messages to their cause and fix. Errors are grouped by category.

### Parse Errors

| Error Message | Cause | Fix |
|---|---|---|
| `parse error: found "{" looking for an identifier` | Using deprecated `ledger { }` block syntax | Use individual `export ledger` declarations |
| `parse error: found ":" looking for ")", …` (or `looking for ";", …`) | Using Rust-style `Enum::variant` double-colon syntax | Use dot notation: `Enum.variant` |
| `parse error: found "{" looking for ";"` | Adding an implementation body to a witness (`witness w(): T { ... }`) | Witnesses are declarations only -- end with `;` and implement in TypeScript |
| `parse error: found keyword "function" (which is reserved for future use) looking for "circuit"` | Writing `pure function` instead of `pure circuit` | Compact uses `pure circuit` for helper functions |
| `parse error: found keyword "from" looking for a const binding` (or `"as"`, `"of"`, `"map"`, …) | Using a Compact keyword as a variable name, e.g. `const from = …` in a transfer circuit | Rename it (`sender`, `src`). See [Reserved Words](#reserved-words) |
| `parse error: found ">=" looking for an identifier` | Pragma without the `language_version` keyword (`pragma >= 0.22;`) | Use `pragma language_version 0.28;`. The version must be the compiler's language version: on compiler 0.36.0, `0.28` and `0.28.0` compile, and `0.23` fails with `language version 0.28.0 mismatch`. Check it with `compact compile --language-version`. |

### Unbound Identifier Errors

| Error Message | Cause | Fix |
|---|---|---|
| `unbound identifier public_key` | Assuming `public_key()` is a built-in | Use the `persistentHash` derivation pattern (see above) |
| `unbound identifier Cell` | Using deprecated `Cell<T>` wrapper removed in v0.15 | Use the type directly: `export ledger x: Field;` |
| `unbound identifier Void` | Using `Void` as a return type | Use empty tuple `[]` for circuits that return nothing |
| `unbound identifier hash` | Using a generic `hash()` | Use `persistentHash<T>()` or `transientHash<T>()` |

### Type Errors

| Error Message | Cause | Fix |
|---|---|---|
| `incompatible combination of types Field and Field for relational operator` | Using `<`, `<=`, `>` or `>=` on `Field` values | Cast both operands to `Uint<N>` first. |
| `incompatible types Field and Uint<64> for equality operator` | `Field == Uint` on compiler 0.35.0 and later, including 0.36.0 (0.31.1 accepts it) | Cast the `Uint` operand: `f == (u as Field)`, which compiles on both |
| `expected second argument of insert to have type Uint<64> but received Uint<0..N>` | Arithmetic result has expanded bounded type | Cast result back: `(a + b) as Uint<64>` |
| `cannot cast from type Uint<64> to type Bytes<32>` | Using an older compiler version that does not support direct `Uint` to `Bytes` cast | Upgrade compiler, or go through `Field`: `(amount as Field) as Bytes<32>` |
| `expected structure type, received <type>` | Accessing a field on a non-struct type | Verify the base value is a struct. `Map.lookup()` and `Set.member()` are separate operations, not field accesses. |

### Disclosure Errors

| Error Message | Cause | Fix |
|---|---|---|
| `potential witness-value disclosure must be declared but is not: …` | A witness-derived value or circuit parameter is used in a branch condition, written to the ledger, or returned from an exported circuit without `disclose()`. This is the compiler's only disclosure message. | Disclose at the point of use: `if (disclose(witness_val == expected))`, or `const d = disclose(param); ledger.insert(d, v);` |

### Runtime / Proof Errors

| Error Message | Cause | Fix |
|---|---|---|
| `cannot prove assertion` | An `assert` condition evaluates to false during proof generation | Check witness return values, ensure range checks pass, and verify circuit logic. Common causes: (1) witness returns unexpected value, (2) bounded integer overflows range, (3) logic error in conditional chain |
| `operation value undefined for ledger field type Counter` | Calling `.value()` on a `Counter` instead of `.read()` | Use `counter.read()` which returns `Uint<64>` |

## Disclosure Errors in Detail

Disclosure errors are the most common semantic errors in Compact. They occur because values derived from witnesses are private by default, and the compiler requires explicit acknowledgment before they appear on-chain.

### Conditional Disclosure

Any branch condition that depends on a witness value must be wrapped in `disclose()`:

```compact
witness get_secret(): Field;

// Wrong -- potential witness-value disclosure must be declared but is not: …
export circuit check(guess: Field): Boolean {
  const secret = get_secret();
  if (guess == secret) {
    return true;
  }
  return false;
}

// Correct -- wrap comparison in disclose()
export circuit check(guess: Field): Boolean {
  const secret = get_secret();
  if (disclose(guess == secret)) {
    return true;
  }
  return false;
}
```

### Ledger Write Disclosure

Circuit parameters are tagged as witness data by the compiler — their taint propagates like witness function returns. The parameters themselves are PLONK private inputs to the proof and are not in the public transcript. Writing one to the ledger, however, crosses a public boundary, which is why the compiler requires `disclose()` at the write site (not at the parameter site):

```compact
// Wrong -- potential witness-value disclosure must be declared
export circuit store(key: Bytes<32>, value: Uint<64>): [] {
  balances.insert(key, value);
}

// Correct -- disclose parameters before ledger write
export circuit store(key: Bytes<32>, value: Uint<64>): [] {
  const d_key = disclose(key);
  const d_value = disclose(value);
  balances.insert(d_key, d_value);
}
```

## Type Cast Errors in Detail

### Passing a `Uint` Where a `Field` Is Expected

Since compiler 0.34.0 (the ledger 9 toolchains), a `Uint` argument is not accepted for a `Field` parameter, and a number literal is a `Uint` (`0` is `Uint<0..1>`). Compiler 0.31.1 accepted it. On 0.36.0:

```text
no compatible function named publicKey is in scope at this call
  one function is incompatible with the supplied argument types
    supplied argument types:
      (Uint<0..1>, Bytes<32>)
    declared argument types for function at line 10 char 1:
      (Field, Bytes<32>)
```

Cast the argument explicitly:

```compact
circuit publicKey(currentRound: Field, sk: Bytes<32>): Bytes<32> { ... }

authority = disclose(publicKey(0 as Field, sk));   // not publicKey(0, sk)
```

### Uint to Bytes Casting

Direct `Uint<N> as Bytes<M>` compiles and works. The two-step route through `Field` is also valid:

```compact
// Direct cast -- compiles and works
const b: Bytes<32> = amount as Bytes<32>;

// Alternative -- two-step cast through Field
const b2: Bytes<32> = (amount as Field) as Bytes<32>;
```

Both routes produce the same result.

### Boolean to Field Cast

Direct `Boolean as Field` is valid (false → 0, true → 1). The two-step route `(flag as Uint<0..1>) as Field` also works but is not required.

### Arithmetic Results Must Be Cast Back

Arithmetic on `Uint` values produces an expanded bounded type. The result must be cast to the target type before assignment or use in a typed context:

```compact
// Wrong -- expected second argument of insert to have type Uint<64> but received Uint<0..N>
balances.insert(key, a + b);

// Correct -- cast arithmetic result (and disclose parameters written to the ledger)
balances.insert(disclose(key), disclose((a + b) as Uint<64>));
```

This applies to all arithmetic operators. Subtraction can also fail at runtime if the result would be negative.

## Reserved Words

These words can't be used as names for constants, parameters, circuits, fields or types. Using one gives `parse error: found keyword "<word>" …`. Words marked † are reserved for future use, and their error adds `(which is reserved for future use)`.

- **Declarations and modules:** `circuit`, `const`, `constructor`, `contract`, `enum`, `export`, `from`, `implements`, `import`, `include`, `ledger`, `module`, `pragma`, `pure`, `sealed`, `struct`, `type`, `witness`
- **Expressions and control flow:** `as`, `assert`, `default`, `disclose`, `else`, `emit`, `false`, `fold`, `for`, `if`, `map`, `new`, `of`, `pad`, `prefix`, `return`, `slice`, `true`
- **Built-in types:** `Boolean`, `Bytes`, `Field`, `Opaque`, `Uint`, `Vector`
- **Reserved for future use (†):** `arguments`, `await`, `break`, `case`, `catch`, `class`, `continue`, `debugger`, `delete`, `do`, `eval`, `event`, `extends`, `finally`, `function`, `in`, `instanceof`, `interface`, `let`, `null`, `package`, `private`, `protected`, `public`, `static`, `super`, `switch`, `this`, `throw`, `try`, `typeof`, `var`, `void`, `while`, `with`, `yield`

Common traps for agents and TypeScript developers: `from`/`to` in transfers (`to` is allowed, `from` isn't), `type` for a kind field, `map` or `slice` as a local name, and `default` or `new` in setters. Ledger type names (`Counter`, `Map`, `Set`, `MerkleTree`) and `async`/`undefined` are not keywords.

> Verified 2026-11-05 with Compact compiler 0.36.0 (language 0.28.0) by compiling `const <word> = 1;` for each word. A reviewer confirmed it matches the keyword table in `compiler/parser.ss` (same list in 0.37.0), and that on 0.31.1 `emit`, `event`, `eval` and `arguments` are not keywords and `implements` is reserved for future use.

## Wrong-to-Correct Syntax Quick Reference

Complete table of common syntax mistakes with the error each one produces.

| Wrong | Correct | Error |
|---|---|---|
| `ledger { field: Type; }` | `export ledger field: Type;` | `parse error: found "{" looking for an identifier` |
| `circuit fn(): Void` | `circuit fn(): []` | `unbound identifier Void` |
| `pragma >= 0.22;` | `pragma language_version 0.28;` | `parse error: found ">=" looking for an identifier` |
| `enum State { a, b }` | `export enum State { a, b }` | enum not accessible from TypeScript |
| `ledger total: Counter;` (when the DApp or tests read it) | `export ledger total: Counter;` | Compiles, but the field is missing from the generated TypeScript `Ledger` type. Its state is still public on-chain. |
| `const from = …;` | `const sender = …;` | `parse error: found keyword "from" looking for a const binding` |
| `if (witness_val == x)` | `if (disclose(witness_val == x))` | `potential witness-value disclosure must be declared but is not: …` |
| `Cell<Field>` | `Field` | `unbound identifier Cell` |
| `public_key(sk)` | `persistentHash<Vector<2, Bytes<32>>>([pad(32, "myapp:pk:"), sk])` | `unbound identifier public_key` |
| `counter.value()` | `counter.read()` | `operation value undefined for ledger field type Counter` |
| `Choice::rock` | `Choice.rock` | `parse error: found ":" looking for ")", …` |
| `witness fn(): T { ... }` | `witness fn(): T;` | `parse error: found "{" looking for ";"` |
| `pure function helper(): T` | `pure circuit helper(): T` | `parse error: found keyword "function" (which is reserved for future use) looking for "circuit"` |
| `(amount as Field) as Bytes<32>` | `amount as Bytes<32>` (direct cast also works) | Both routes are valid |
| `ledger.insert(key, a + b)` | `ledger.insert(key, (a + b) as Uint<64>)` | `expected second argument of insert to have type Uint<64> but received Uint<0..N>` |
| `export circuit fn(p: T): [] { ledger.insert(p, v); }` | `export circuit fn(p: T): [] { const d = disclose(p); ledger.insert(d, v); }` | `potential witness-value disclosure must be declared but is not: …` |

> Messages verified 2026-10-09 by compiling each pattern with Compact compiler 0.31.1 (language 0.23.0), and re-checked on 0.35.0.

## Debugging Strategies

### "cannot prove assertion" at Runtime

This error occurs during proof generation, not compilation. The prover cannot satisfy the circuit constraints. Checklist:

1. **Witness values** -- Print or log what the witness functions return. A witness returning an unexpected value is the most common cause.
2. **Range checks** -- If a cast like `value as Uint<64>` appears before the failing assert, the value may exceed the target range. Use bounded parameters (`Uint<0..N>`) to constrain inputs.
3. **Arithmetic underflow** -- Subtraction on unsigned integers fails if the result would be negative. Guard with a comparison first: `assert(a >= b, "underflow");`
4. **Ledger state assumptions** -- The ledger may not be in the state your circuit expects. Verify preconditions with explicit asserts early in the circuit.

### Identifying Disclosure Errors

When the compiler reports a disclosure error, trace the data flow from witness to usage:

1. Identify which value originates from a witness call or circuit parameter.
2. Follow that value through any intermediate computations -- all derived values inherit witness status.
3. At the point where the value touches the ledger or controls a branch, wrap it (or the relevant comparison) in `disclose()`.

A single `disclose()` at the point of use is sufficient. You do not need to disclose every intermediate variable, only the expression that directly interacts with the ledger or conditional.
