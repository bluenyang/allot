// 설정 › AI·연동의 '앱 연결' 카드와 앱별 창의 문구 (spec 017 S-1~S-4). 단계는 src/lib/connect-guide.ts.
export const connectKo = {
  connect: {
    title: '앱 연결',
    sub: '앱을 고르면 연결 방법이 나와요',
    asOf: '2026년 11월 기준이에요. 각 앱의 화면과 요금제는 바뀔 수 있어요.',
    open: '{name} 연결 방법',
    oauthOff: '관리자가 외부 앱 연결(OAuth)을 켜야 해요. 서버 주소가 https여야 해요.',
    oauthOffShort: '외부 앱 연결이 꺼져 있어요',
    oauthOnly: 'OAuth로만 연결돼요',
    keyOnly: 'API 키로 연결해요',
    either: 'OAuth 또는 API 키',
    stepOauthOff: '이 단계는 외부 앱 연결(OAuth)이 켜져 있어야 돼요. 아래 API 키 방법을 쓰세요.',
    or: '또는 API 키로',
    help: '공식 도움말',
    copy: '복사',
    copied: '복사했어요',
    copyFailed: '복사하지 못했어요. 직접 선택해서 복사하세요.',
    close: '닫기',
    moved: "앱별 연결 방법은 위 '앱 연결'에 있어요.",
    skills: {
      title: '스킬 받기',
      desc: '스킬마다 ZIP 하나예요. claude.ai에서는 Customize › Skills에 하나씩 올려요.',
      download: '받기',
      none: '이 서버에는 스킬이 없어요(서버 폴더에 skills/가 없어요).',
      failed: '스킬 목록을 불러오지 못했어요.',
      names: {
        'allot-month-start': '월초 점검',
        'allot-payday': '급여 정산',
        'allot-month-end': '월말 정산',
        'allot-subscriptions': '구독 최적화 제안',
        'allot-receipt': '영수증 분석',
        'allot-spending-plan': '소비·지출 계획',
        'allot-assets': '자산관리',
      },
    },
    app: {
      claudeCode: 'Claude Code · 플러그인(OAuth)',
      claudeCodeKey: 'Claude Code · 플러그인(API 키)',
      claudeAi: 'claude.ai · 데스크톱 · 휴대폰',
      chatgpt: 'ChatGPT',
      codex: 'Codex',
      geminiCli: 'Gemini CLI',
      antigravity: 'Antigravity CLI',
      apiKey: 'API 키로 직접(Claude Code)',
      manual: '그 밖의 에이전트(수동)',
    },
    step: {
      marketplace: 'Claude Code에서 이 저장소를 플러그인 마켓플레이스로 더해요.',
      installAllot: '플러그인 allot을 설치해요.',
      installAllotKey: '플러그인 allot-key를 설치해요.',
      address: '주소를 물으면 이 서버의 MCP 주소를 넣어요.',
      consent:
        '처음 쓸 때 브라우저에 Allot 로그인과 동의 화면이 열려요. 줄 권한 하나를 골라 허락해요.',
      keyAsked: "API 키를 물으면 위 'API 키'에서 만든 키를 넣어요. 키는 비밀값으로 저장돼요.",
      claudeAiOpen:
        'claude.ai에서 Customize › Connectors › Add custom connector를 열어요. Team·Enterprise는 조직 소유자가 더해요.',
      claudeAiPhone: '데스크톱 앱과 휴대폰 앱은 웹에서 더한 커넥터를 그대로 써요.',
      claudeAiSkills: '스킬은 아래 ZIP을 받아 Customize › Skills에 하나씩 올려요.',
      chatgptOpen:
        'chatgpt.com(웹)에서 Plugins › + › Add custom MCP server를 열어요. 만들기는 웹에서만 돼요.',
      codexMarketplace: '이 저장소를 Codex 플러그인 마켓플레이스로 더해요.',
      codexPlugin: '플러그인을 더하면 스킬 7개가 들어와요.',
      codexOauth: 'MCP 서버를 더해요(OAuth).',
      codexLogin: '로그인하면 브라우저에 Allot 로그인과 동의 화면이 열려요.',
      codexKey: 'API 키로 붙이려면, 키를 환경변수 ALLOT_API_KEY에 넣어 두고 이렇게 더해요.',
      geminiExtension: 'Gemini CLI 확장을 설치해요(스킬과 안내).',
      geminiOauth: 'MCP 서버를 더해요(OAuth).',
      geminiKey: 'API 키로 붙이려면 이렇게 더해요.',
      agyClone: '이 저장소를 받아요.',
      agyPlugin: '받은 저장소의 allot 플러그인 폴더를 설치해요(스킬 7개).',
      agyOauth: 'MCP 서버를 더해요(OAuth는 확인하지 않았어요).',
      agyKey: 'API 키로 붙이려면 이렇게 더해요.',
      keyCommand: '터미널에서 이 명령으로 더해요. {key} 자리에 위에서 만든 키를 넣어요.',
      manualTransport: '연결 방식은 Streamable HTTP예요(MCP 표준).',
      manualOauth: 'OAuth를 쓰는 에이전트는 이 주소에서 인증 서버를 찾아 로그인과 동의로 연결해요.',
      manualKey: 'OAuth가 없으면 요청마다 이 헤더를 보내요.',
      manualSkills:
        '스킬은 아래 ZIP을 받아 풀면 폴더마다 SKILL.md가 있어요. 그 폴더를 에이전트의 스킬 위치에 넣어요.',
    },
    note: {
      onePlugin:
        'allot과 allot-key 중 하나만 설치해요. 같은 주소의 서버가 둘이면 Claude Code는 하나만 남겨요.',
      makeKey: "API 키는 위 'API 키'에서 만들어요. 키 값은 만들 때 한 번만 보여요.",
      publicHttps:
        '이 앱은 그 회사의 서버가 내 서버에 접속해요. 인터넷에서 열리는 https 주소가 있어야 해요.',
      chatgptPlans:
        'OpenAI 안내로는 쓰기(제안)는 Business·Enterprise/Edu에서, Pro는 읽기만 돼요. ChatGPT는 API 키를 받지 않아요.',
      geminiMoved:
        '2026년 6월 18일부터 무료·Google One 사용자는 Gemini CLI 대신 Antigravity CLI를 써요. 유료 API 키나 Code Assist(Standard·Enterprise)는 그대로 돼요.',
      keyScope:
        '키는 이 주소에서만 통하고 다른 API에는 쓸 수 없어요. 폐기하면 바로 쓸 수 없게 돼요.',
    },
  },
}

export type ConnectMessages = typeof connectKo
