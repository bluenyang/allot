// Writes as operations (spec 009 S-1): one place for the rules of every write to a user's data.
// The screen's routes (server/routes.ts) apply one operation per request, an AI proposal applies a
// list of them in one transaction (server/proposals.ts): same validation, same locks, same overlap
// and kind rules, same change-set records. An operation is { resource, action, id?, data? };
// `data` is the resource's request body. Call everything here inside asUser(uid, …). Grouped in ./ops/.
export * from './ops/errors'
export * from './ops/helpers'
export * from './ops/amounts'
export * from './ops/outgo'
export * from './ops/checks'
export * from './ops/living'
export * from './ops/spending'
export * from './ops/resource-types'
export * from './ops/resources'
export * from './ops/singles'
export * from './ops/apply'
export * from './ops/batch'
