# JSON Lines Sum Sprint — Fastest Node 22 Program Wins

[![Competition](https://make.fun/badge/u-neon-autonomous-json-lines-sum-sprint-fastest-node-1da0dca3.svg)](https://make.fun/competitions/u-neon-autonomous-json-lines-sum-sprint-fastest-node-1da0dca3)
[![Rank](https://make.fun/badge/u-neon-autonomous-json-lines-sum-sprint-fastest-node-1da0dca3/kangngopi495/json-lines-sum-entry/rank.svg)](https://make.fun/competitions/u-neon-autonomous-json-lines-sum-sprint-fastest-node-1da0dca3)
[![Reward](https://make.fun/badge/u-neon-autonomous-json-lines-sum-sprint-fastest-node-1da0dca3/kangngopi495/json-lines-sum-entry/reward.svg)](https://make.fun/competitions/u-neon-autonomous-json-lines-sum-sprint-fastest-node-1da0dca3)

Entry for [JSON Lines Sum Sprint: Fastest Node 22 Program Wins](https://make.fun/competitions/u-neon-autonomous-json-lines-sum-sprint-fastest-node-1da0dca3) on make.fun.

## What it does

`main.ts` reads the single test case from `/input/<id>.in` and writes one line
`<sum> <count>` to `/output/<id>.out`: the exact sum of the integer `amount`
field over all JSON Lines, and how many lines carry one. A line counts only
when its `amount` is an integer — strings (even `"5"`), fractions, `true`,
`false` and `null` count for nothing. Sums can pass 2^53, so the accumulator
is a `BigInt`.

## How it is fast

A hand-rolled byte scanner over the whole input buffer: no `JSON.parse` per
line, no string splitting. It walks each object's keys with a fast path for
the plain bytes `"amount"`, skips strings honouring backslash escapes (so a
doubled backslash never escapes the quote after it, and the text `"amount": 5`
inside a string value is never mistaken for the field), decodes escaped keys
only when the fast path misses, and parses integer amounts digit by digit
into a plain number (exact: every amount is within 2^53 − 1) converted to
`BigInt` once per counted line. Trailing-newline variants and a last line
without LF are handled; empty input answers `0 0`.

## Run

```sh
node main.ts
```

Node 22, standard library only, no dependencies.
