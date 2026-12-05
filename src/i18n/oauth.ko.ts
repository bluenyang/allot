// 외부 앱 연결(OAuth) 화면의 문구 (spec 015 S-5, S-10, S-11): 동의 화면, 연결된 앱, 관리 › 로그인 방식의 스위치.
export const oauthKo = {
  oauth: {
    consent: {
      title: '앱 연결',
      loading: '연결 요청을 확인하는 중…',
      asks: '{name} 앱이 내 Allot에 연결하려고 해요.',
      returnsTo: '허락하면 돌아갈 곳',
      localhostWarn:
        '이 앱은 이 컴퓨터(localhost)로만 돌아가요. 내가 지금 터미널이나 데스크톱 앱에서 직접 연결을 시작한 게 아니라면 거절하세요.',
      choose: '이 앱에 줄 권한',
      read: '읽기',
      readDesc: '내 데이터를 읽기만 하고 바꾸지 못해요.',
      propose: '쓰기 제안 · 화면에서 확인',
      proposeDesc: "변경을 제안해요. '대기 중인 변경'에서 내가 확인해야 적용돼요.",
      apply: '쓰기 제안 · 대화에서 확인',
      applyDesc:
        '제안을 보여 주고 대화에서 내 답을 받은 뒤 적용해요. 변경 내역에서 되돌릴 수 있어요.',
      notAsked: '앱이 요청하지 않은 권한이에요.',
      noneAsked: '이 앱은 Allot 권한을 하나도 요청하지 않았어요. 거절하고 앱의 설정을 확인하세요.',
      allow: '허락',
      deny: '거절',
      sending: '보내는 중…',
      failed: '처리하지 못했어요. 앱에서 다시 연결해 주세요.',
      account: '{email} 계정으로 연결해요.',
    },
    apps: {
      title: '연결된 앱',
      intro:
        'claude.ai·휴대폰 앱·ChatGPT·Codex·Gemini CLI 같은 AI 앱은 위 MCP 주소를 커넥터로 더하면 Allot 로그인과 동의 화면이 열려요. 키는 필요 없어요.',
      off: '외부 앱 연결(OAuth)이 꺼져 있어요. 관리자가 관리 › 로그인 방식에서 켜야 해요. 그동안은 API 키로 연결해요.',
      none: '아직 연결된 앱이 없어요.',
      colApp: '앱',
      colScope: '권한',
      colConnected: '연결한 날',
      colLastUsed: '마지막 사용',
      neverUsed: '아직 없음',
      disconnect: '끊기',
      disconnectLabel: '{name} 연결 끊기',
      confirmTitle: '{name} 연결을 끊을까요?',
      confirmBody:
        '이 앱은 바로 Allot을 쓸 수 없게 돼요. 다시 쓰려면 앱에서 다시 연결하고 동의해야 해요. 이 앱이 올린 대기 중인 제안은 적용할 수 없게 돼요.',
      disconnected: '{name} 연결을 끊었어요.',
      failed: '연결된 앱을 불러오지 못했어요.',
      read: '읽기',
      propose: '쓰기 제안 · 화면에서 확인',
      apply: '쓰기 제안 · 대화에서 확인',
      keyPath: 'API 키는 예전 주소 {old}에서도 그대로 돼요.',
    },
    admin: {
      title: '외부 앱 연결 (OAuth)',
      label: '외부 앱이 OAuth로 연결하게 허용',
      desc: 'AI 앱이 이 서버에 클라이언트를 등록하고, 사용자가 로그인해 동의하면 그 사용자의 MCP를 쓸 수 있어요. 끄면 이미 연결된 앱도 그 순간부터 거절돼요(연결 기록은 남아요).',
      impossible:
        '이 서버의 주소(BETTER_AUTH_URL)가 https가 아니어서 외부 앱 연결을 쓸 수 없어요. localhost의 http는 시험용으로만 돼요.',
      on: '외부 앱 연결을 켰어요.',
      offDone: '외부 앱 연결을 껐어요. 연결된 앱은 지금부터 거절돼요.',
      confirmOff: '외부 앱 연결을 끌까요? 연결된 모든 사용자의 앱이 바로 Allot을 쓸 수 없게 돼요.',
    },
  },
}

export type OAuthMessages = typeof oauthKo
