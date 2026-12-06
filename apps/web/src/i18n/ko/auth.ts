// Korean messages: Sign-in and account access.
export const authKo = {
  login: {
    tagline: '개인 재무 원장',
    title: '로그인',
    returnNote: '로그인하면 앱으로 돌아가요.',
    email: '이메일',
    password: '비밀번호',
    submit: '로그인',
    submitting: '로그인 중…',
    or: '또는',
    with: '{name}(으)로 로그인',
    noMethods: '사용할 수 있는 로그인 방식이 없어요. 관리자에게 문의해 주세요.',
    tooMany: '로그인 시도가 너무 많아요. 1분 뒤에 다시 해 주세요.',
    wrong: '이메일 또는 비밀번호가 맞지 않아요.',
    banned: '정지된 계정이에요. 관리자에게 문의해 주세요.',
    pending: '관리자 승인을 기다리고 있어요.',
    failed: '로그인하지 못했어요. 잠시 뒤에 다시 해 주세요.',
  },
  auth: {
    password: '비밀번호',
    SIGNUP_CLOSED:
      '이 로그인 방식으로는 새 계정을 만들 수 없어요. 관리자에게 계정을 요청해 주세요.',
    NOT_ALLOWED: '허용된 사용자가 아니에요. 관리자에게 문의해 주세요.',
    PENDING_APPROVAL: '관리자 승인을 기다리고 있어요. 승인되면 다시 로그인해 주세요.',
    BANNED_USER: '정지된 계정이에요. 관리자에게 문의해 주세요.',
    account_not_linked:
      '같은 이메일의 계정이 이미 있어요. 그 계정으로 로그인한 뒤 계정 화면에서 연결해 주세요.',
    METHOD_DISABLED: '지금은 쓸 수 없는 로그인 방식이에요.',
    EMAIL_DOES_NOT_MATCH: '이메일이 달라 연결하지 못했어요.',
    ALREADY_LINKED: '그 계정은 이미 다른 사용자에게 연결되어 있어요.',
    state_mismatch: '로그인이 중간에 끊겼어요. 다시 해 주세요.',
    other: '로그인하지 못했어요. 잠시 뒤에 다시 해 주세요.',
  },
} as const
