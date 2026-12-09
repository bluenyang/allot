// Request bodies, one schema per resource, grouped by domain in ./validation/. The same rules as the UI editors.
// Messages are keys of server/messages.ts (server/body.ts picks the language per request).
export * from './validation/common'
export * from './validation/settings'
export * from './validation/plan'
export * from './validation/accounts'
export * from './validation/income'
export * from './validation/allocation'
export * from './validation/spending'
export * from './validation/admin'
