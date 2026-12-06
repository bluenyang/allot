// Proposals from an AI key (spec 009 S-3, S-4, S-7, S-8). An AI never writes directly: it proposes a
// list of operations (or the revert of a change set); the proposal is stored with a preview that is
// computed by really applying the operations and rolling the transaction back, so the preview and
// the later apply are the same code. Applying re-checks everything: status, expiry, the key, the
// fingerprint of the data, and every rule again. Grouped in ./proposals/.
export * from './proposals/types'
export * from './proposals/keys'
export * from './proposals/run'
export * from './proposals/propose'
export * from './proposals/read'
export * from './proposals/decide'
