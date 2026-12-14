// Every word the player sees, in English and Arabic.
// Add a key to `en` first; TypeScript will then insist on the Arabic version.

export const en = {
  appName: 'Dhafra Guardians',
  tagline: 'Clean the desert. Rescue its animals.',

  // Sign in
  signIn: 'Sign in',
  createAccount: 'Create account',
  email: 'Email',
  password: 'Password',
  displayName: 'Guardian name',
  displayNameHint: 'What other players will see',
  signInButton: 'Start guarding',
  createButton: 'Join the guardians',
  needAccount: 'New here? Create an account',
  haveAccount: 'Already a guardian? Sign in',
  checkEmail: 'Almost there. Open the link we emailed to {email}, then sign in.',
  errEmailPassword: 'Enter your email and a password of at least 6 characters.',
  errName: 'Choose a guardian name.',
  errNotConfigured: 'The game server is not connected yet. Ask the team to finish setup.',
  errAccountExists: 'This email already has an account. Sign in instead.',
  errInvalidLogin: 'Email or password is wrong. Check both and try again.',
  errNotConfirmed: 'Confirm your email first: open the link we sent you.',
  errRateLimit: 'Too many tries. Wait a minute, then try again.',

  // Home
  hello: 'Welcome, {name}',
  mapComing: 'Your map of litter spots appears here next.',
  settings: 'Settings',

  // Settings
  language: 'Language',
  testModeTitle: 'TEST MODE',
  testModeBody: 'Skips the 200 m distance check so you can try a cleanup from home. Remove before finals.',
  testModeOn: 'Test mode is on',
  signOut: 'Sign out',
  back: 'Back',
  account: 'Account',
} as const;

export type StringKey = keyof typeof en;

export const ar: Record<StringKey, string> = {
  appName: 'حُرّاس الظفرة',
  tagline: 'نظّف الصحراء. أنقذ حيواناتها.',

  signIn: 'تسجيل الدخول',
  createAccount: 'حساب جديد',
  email: 'البريد الإلكتروني',
  password: 'كلمة المرور',
  displayName: 'اسم الحارس',
  displayNameHint: 'الاسم الذي يراه اللاعبون',
  signInButton: 'ابدأ الحراسة',
  createButton: 'انضم إلى الحُرّاس',
  needAccount: 'جديد هنا؟ أنشئ حساباً',
  haveAccount: 'أنت حارس؟ سجّل الدخول',
  checkEmail: 'اقتربت! افتح الرابط الذي أرسلناه إلى {email} ثم سجّل الدخول.',
  errEmailPassword: 'أدخل بريدك وكلمة مرور من ٦ أحرف على الأقل.',
  errName: 'اختر اسماً للحارس.',
  errNotConfigured: 'خادم اللعبة غير متصل بعد. اطلب من الفريق إكمال الإعداد.',
  errAccountExists: 'هذا البريد لديه حساب بالفعل. سجّل الدخول بدلاً من ذلك.',
  errInvalidLogin: 'البريد أو كلمة المرور غير صحيحة. تحقق منهما وحاول مجدداً.',
  errNotConfirmed: 'أكّد بريدك أولاً: افتح الرابط الذي أرسلناه لك.',
  errRateLimit: 'محاولات كثيرة. انتظر دقيقة ثم حاول مجدداً.',

  hello: 'أهلاً، {name}',
  mapComing: 'ستظهر هنا خريطة مواقع النفايات قريباً.',
  settings: 'الإعدادات',

  language: 'اللغة',
  testModeTitle: 'وضع الاختبار',
  testModeBody: 'يتخطى شرط المسافة ٢٠٠ م لتجربة التنظيف من المنزل. يُحذف قبل النهائيات.',
  testModeOn: 'وضع الاختبار مُفعّل',
  signOut: 'تسجيل الخروج',
  back: 'رجوع',
  account: 'الحساب',
};
