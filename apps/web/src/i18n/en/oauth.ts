// English messages of the external app connection screens (spec 015), typed against the Korean list (oauth.ko.ts).
import type { OAuthMessages } from '../ko/oauth'

export const oauthEn: OAuthMessages = {
  oauth: {
    consent: {
      title: 'Connect an app',
      loading: 'Checking the connection request…',
      asks: '{name} wants to connect to your Allot.',
      returnsTo: 'If you allow it, you go back to',
      localhostWarn:
        'This app only goes back to this computer (localhost). Unless you just started the connection yourself in a terminal or a desktop app, deny it.',
      choose: 'Permission for this app',
      read: 'Read',
      readDesc: 'Reads your data and cannot change it.',
      propose: 'Propose changes · confirm on the screen',
      proposeDesc: 'Proposes changes. They apply only after you confirm them in Pending changes.',
      apply: 'Propose changes · confirm in the chat',
      applyDesc:
        'Shows a proposal, takes your answer in the chat, then applies it. You can revert it in the history.',
      notAsked: 'The app did not ask for this permission.',
      noneAsked: "This app asked for no Allot permission. Deny it and check the app's settings.",
      allow: 'Allow',
      deny: 'Deny',
      sending: 'Sending…',
      failed: 'Could not finish. Connect again from the app.',
      account: 'Connecting with the account {email}.',
    },
    apps: {
      title: 'Connected apps',
      intro:
        'AI apps such as claude.ai, the phone apps, ChatGPT, Codex and Gemini CLI: add the MCP address above as a connector and the Allot sign-in and consent screens open. No key needed.',
      off: 'External app connections (OAuth) are off. An admin turns them on in Admin › Login methods. Until then, connect with an API key.',
      none: 'No connected apps yet.',
      colApp: 'App',
      colScope: 'Permission',
      colConnected: 'Connected',
      colLastUsed: 'Last used',
      neverUsed: 'Not yet',
      disconnect: 'Disconnect',
      disconnectLabel: 'Disconnect {name}',
      confirmTitle: 'Disconnect {name}?',
      confirmBody:
        'The app can no longer use Allot, starting now. To use it again, connect again from the app and consent. Pending proposals it made can no longer be applied.',
      disconnected: 'Disconnected {name}.',
      failed: 'Could not load the connected apps.',
      read: 'Read',
      propose: 'Propose changes · confirm on the screen',
      apply: 'Propose changes · confirm in the chat',
      keyPath: 'API keys still work at the earlier address {old}.',
    },
    admin: {
      title: 'External app connections (OAuth)',
      label: 'Let external apps connect with OAuth',
      desc: "An AI app registers itself with this server, and once a user signs in and consents it can use that user's MCP. Turning it off refuses connected apps at once (the connections are kept).",
      impossible:
        "This server's address (BETTER_AUTH_URL) is not https, so external app connections cannot be used. http on localhost works for testing only.",
      on: 'External app connections are on.',
      offDone: 'External app connections are off. Connected apps are refused from now on.',
      confirmOff:
        "Turn external app connections off? Every user's connected apps can no longer use Allot, starting now.",
    },
  },
}
