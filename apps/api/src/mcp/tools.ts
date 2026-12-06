// The MCP server of one request: built per request and bound to the user the key belongs to
// (stateless; spec 008 S-5, S-6). The read tools and the write tools are in ./tools/; descriptions and
// errors are in English (spec 008 S-10); the data is as the user entered it.
export { buildMcpServer } from './tools/server'
