// The app connection card and dialogs of Settings › AI & integrations (spec 017 S-1–S-4). Steps: src/lib/connect-guide.ts.
import type { ConnectMessages } from '../ko/connect'

export const connectEn: ConnectMessages = {
  connect: {
    title: 'Connect an app',
    sub: 'Pick an app to see how to connect it',
    asOf: "As of November 2026. Each app's screens and plans can change.",
    open: 'How to connect {name}',
    oauthOff:
      'An admin has to turn on external app connections (OAuth), and the server address has to be https.',
    oauthOffShort: 'External app connections are off',
    oauthOnly: 'OAuth only',
    keyOnly: 'With an API key',
    either: 'OAuth or an API key',
    stepOauthOff: 'This step needs external app connections (OAuth) on. Use the API key way below.',
    or: 'Or with an API key',
    help: 'Official help',
    copy: 'Copy',
    copied: 'Copied',
    copyFailed: 'Could not copy. Select it and copy it yourself.',
    close: 'Close',
    moved: "How to connect each app is under 'Connect an app' above.",
    skills: {
      title: 'Download the skills',
      desc: 'One ZIP per skill. On claude.ai, upload them one by one under Customize › Skills.',
      download: 'Download',
      none: 'This server has no skills (its folder has no skills/).',
      failed: 'Could not load the skills.',
      names: {
        'allot-month-start': 'Month start',
        'allot-payday': 'Payday',
        'allot-month-end': 'Month end',
        'allot-subscriptions': 'Subscription review',
        'allot-receipt': 'Receipts',
        'allot-spending-plan': 'Spending plan',
        'allot-assets': 'Assets',
      },
    },
    app: {
      claudeCode: 'Claude Code · plugin (OAuth)',
      claudeCodeKey: 'Claude Code · plugin (API key)',
      claudeAi: 'claude.ai · desktop · phone',
      chatgpt: 'ChatGPT',
      codex: 'Codex',
      geminiCli: 'Gemini CLI',
      antigravity: 'Antigravity CLI',
      apiKey: 'API key, directly (Claude Code)',
      manual: 'Other agents (manual)',
    },
    step: {
      marketplace: 'In Claude Code, add this repository as a plugin marketplace.',
      installAllot: 'Install the allot plugin.',
      installAllotKey: 'Install the allot-key plugin.',
      address: "When it asks for the address, enter this server's MCP address.",
      consent:
        "The first time, the browser opens Allot's sign-in and consent screen. Pick one permission and allow it.",
      keyAsked:
        "When it asks for the API key, enter a key made under 'API keys' above. It is kept as a secret.",
      claudeAiOpen:
        'On claude.ai, open Customize › Connectors › Add custom connector. On Team and Enterprise, an organization owner adds it.',
      claudeAiPhone: 'The desktop and phone apps use the connector added on the web.',
      claudeAiSkills:
        'For the skills, download the ZIPs below and upload them one by one under Customize › Skills.',
      chatgptOpen:
        'On chatgpt.com (web), open Plugins › + › Add custom MCP server. It can only be made on the web.',
      codexMarketplace: 'Add this repository as a Codex plugin marketplace.',
      codexPlugin: 'Adding the plugin brings the seven skills.',
      codexOauth: 'Add the MCP server (OAuth).',
      codexLogin: "Signing in opens Allot's sign-in and consent screen in the browser.",
      codexKey:
        'To connect with an API key, put the key in the ALLOT_API_KEY environment variable and add it like this.',
      geminiExtension: 'Install the Gemini CLI extension (the skills and instructions).',
      geminiOauth: 'Add the MCP server (OAuth).',
      geminiKey: 'To connect with an API key, add it like this.',
      agyClone: 'Get this repository.',
      agyPlugin: 'Install the allot plugin folder of the repository (seven skills).',
      agyOauth: 'Add the MCP server (OAuth not checked).',
      agyKey: 'To connect with an API key, add it like this.',
      keyCommand: 'Add it with this command in a terminal. Put a key made above in place of {key}.',
      manualTransport: 'The transport is Streamable HTTP (the MCP standard).',
      manualOauth:
        'An agent that uses OAuth finds the authorization server at this address and connects with sign-in and consent.',
      manualKey: 'Without OAuth, send this header with every request.',
      manualSkills:
        'For the skills, download the ZIPs below; each folder in them holds a SKILL.md. Put the folders where the agent keeps its skills.',
    },
    note: {
      onePlugin:
        'Install only one of allot and allot-key. With two servers at the same address, Claude Code keeps only one.',
      makeKey:
        "Make an API key under 'API keys' above. The key is shown only once, when it is made.",
      publicHttps:
        "This app's company server connects to your server, so it needs an https address reachable from the internet.",
      chatgptPlans:
        'Per OpenAI, writing (proposals) works on Business and Enterprise/Edu; Pro can only read. ChatGPT does not take API keys.',
      geminiMoved:
        'Since June 18, 2026, free and Google One users use Antigravity CLI instead of Gemini CLI. A paid API key or Code Assist (Standard, Enterprise) still works.',
      keyScope:
        'The key works only at this address and for no other API. Once revoked, it stops working at once.',
    },
  },
}
