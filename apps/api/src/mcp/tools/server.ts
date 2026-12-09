import { McpServer } from '@modelcontextprotocol/server'

import { type KeyInfo } from '../../proposals'
import { SERVER_INFO } from '../info'
import { instructionsFor } from '../instructions'
import { registerListTools } from './read-lists'
import { registerOverviewTools } from './read-overview'
import { registerWrite } from './write'

export function buildMcpServer(uid: string, key: KeyInfo | null = null): McpServer {
  const server = new McpServer(SERVER_INFO, { instructions: instructionsFor(key) })
  registerOverviewTools(server, uid)
  registerListTools(server, uid)
  if (key) registerWrite(server, uid, key)
  return server
}
