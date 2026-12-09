// What the MCP tools say about a user's data (spec 008 S-6, S-7): pure functions over the rows that
// readState() returns, computed with the same code the screens use (src/lib/calc.ts, holidays.ts),
// so the AI and the screen see the same numbers. No database here: the unit tests run without one.
// Output is plain JSON: enum values as stored, ISO dates, amounts in KRW as whole numbers. Grouped in ./views/.
export * from './views/common'
export * from './views/charges'
export * from './views/overview'
export * from './views/spending'
export * from './views/allocation'
export * from './views/budget'
export * from './views/accounts'
export * from './views/notices'
