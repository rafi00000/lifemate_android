export type AppLanguage = 'en' | 'bn';

const EN = {
  // Tabs
  tabToday: 'Today',
  tabTasks: 'Tasks',
  tabMoney: 'Money',
  tabBills: 'Bills',
  tabLists: 'Lists',

  // Greetings
  greetNight: 'Good night',
  greetMorning: 'Good morning',
  greetAfternoon: 'Good afternoon',
  greetEvening: 'Good evening',

  // Today screen
  quickTask: 'Task',
  quickExpense: 'Expense',
  quickBill: 'Bill',
  quickGrocery: 'Grocery',
  clearDay: 'A clear day',
  allDoneToday: 'All done for today',
  clearDaySupport: 'Nothing is due. Add something, or simply enjoy it.',
  allDoneSupport: 'Lovely work. Everything due today is complete.',
  todaysTasks: 'Today’s tasks',
  seeAll: 'See all',
  nothingDueToday: 'Nothing due today. Tap to plan something.',
  dailyHabits: 'Daily habits',
  streaks: 'Streaks',
  explore: 'Explore',
  habitsEmptyPrompt: 'Build daily streaks — water, walking, reading.',
  upcomingEvents: 'Coming up',
  calendar: 'Calendar',
  spending: 'Spending',
  details: 'Details',
  setMonthlyBudget: 'Set a monthly budget',
  upcomingBills: 'Upcoming bills',
  toBuy: 'To buy',
  setupDay: 'Let’s set up your day',

  // Money screen
  moneyTitle: 'Money',
  moneySubtitle: 'Spending, wallets and budgets',
  spentSoFar: 'Spent so far',
  totalSpent: 'Total spent',
  budgets: 'Budgets',
  setBudget: 'Set budget',
  toolWallets: 'Wallets',
  toolGoals: 'Goals',
  toolIous: 'Lend / Borrow',
  toolCategories: 'Categories',
  quickSpendTitle: '1-Tap Quick Spend',
  whereItWent: 'Where it went',
  dayByDay: 'Day by day',
  recentExpenses: 'Recent expenses',
  viewAndFilter: 'View & filter',
  smartDigest: 'Smart Digest',
  addExpense: 'Add expense',

  // Other main tabs
  tasksTitle: 'Tasks',
  habitsBtn: 'Habits',
  billsTitle: 'Bills',
  billsSubtitle: 'Recurring bills & due dates',
  listsTitle: 'Lists',
  listsSubtitle: 'Groceries and notes',

  // Settings
  settingsTitle: 'Settings',
  storedLocally: 'Stored locally on this device · Offline ready',
  groupPersonal: 'Personal',
  groupLanguage: 'Language',
  groupReminders: 'Reminders',
  groupPrivacy: 'Privacy',
  groupBackup: 'Data & Backup',
  groupAppearance: 'Appearance',
  groupHelp: 'Help',
  groupAbout: 'About',
  rowName: 'Name',
  rowMorningReminder: 'Morning reminder time',
  rowManageCategories: 'Manage categories',
  rowWallets: 'Wallets & Income',
  rowCalendar: 'Calendar & Important dates',
  rowNotifications: 'Notifications',
  rowAppLock: 'Biometric / PIN app lock',
  rowBackupStatus: 'Backup status',
  rowExportJson: 'Export backup (JSON)',
  rowExportDb: 'Export SQLite snapshot (.db)',
  rowRestore: 'Restore from backup',
  rowExportCsv: 'Export expenses (CSV)',
  rowVerifyDb: 'Verify database integrity',
  rowHelpGuide: 'Help & guide',
  rowReplayTour: 'Replay welcome tour',
  rowVersion: 'Version',
  rowStorageEngine: 'Storage engine',
  resetAllData: 'Reset all local data',
  themeSystem: 'System',
  themeLight: 'Light',
  themeDark: 'Dark',
} as const;

export type TranslationKey = keyof typeof EN;

const BN: Record<TranslationKey, string> = {
  // Tabs
  tabToday: 'আজ',
  tabTasks: 'কাজ',
  tabMoney: 'টাকা',
  tabBills: 'বিল',
  tabLists: 'তালিকা',

  // Greetings
  greetNight: 'শুভ রাত্রি',
  greetMorning: 'শুভ সকাল',
  greetAfternoon: 'শুভ দুপুর',
  greetEvening: 'শুভ সন্ধ্যা',

  // Today screen
  quickTask: 'কাজ',
  quickExpense: 'খরচ',
  quickBill: 'বিল',
  quickGrocery: 'বাজার',
  clearDay: 'আজকের দিন ফ্রি',
  allDoneToday: 'আজকের সব কাজ শেষ',
  clearDaySupport: 'আজ কোনো কাজ বাকি নেই। চাইলে নতুন কিছু যোগ করুন।',
  allDoneSupport: 'চমৎকার! আজকের সব নির্ধারিত কাজ সম্পন্ন হয়েছে।',
  todaysTasks: 'আজকের কাজ',
  seeAll: 'সব দেখুন',
  nothingDueToday: 'আজ কোনো কাজ নেই। নতুন কাজ যোগ করতে ট্যাপ করুন।',
  dailyHabits: 'দৈনিক অভ্যাস',
  streaks: 'স্ট্রিক',
  explore: 'শুরু করুন',
  habitsEmptyPrompt: 'প্রতিদিনের অভ্যাস গড়ুন — পানি পান, হাঁটা, বই পড়া।',
  upcomingEvents: 'আসন্ন দিন',
  calendar: 'ক্যালেন্ডার',
  spending: 'খরচ',
  details: 'বিস্তারিত',
  setMonthlyBudget: 'মাসিক বাজেট সেট করুন',
  upcomingBills: 'আসন্ন বিল',
  toBuy: 'কেনাকাটা',
  setupDay: 'আপনার দিন সাজিয়ে নিন',

  // Money screen
  moneyTitle: 'টাকা ও খরচ',
  moneySubtitle: 'খরচ, ওয়ালেট এবং বাজেট',
  spentSoFar: 'এখন পর্যন্ত খরচ',
  totalSpent: 'মোট খরচ',
  budgets: 'বাজেট',
  setBudget: 'বাজেট সেট করুন',
  toolWallets: 'ওয়ালেট',
  toolGoals: 'লক্ষ্য',
  toolIous: 'ধার-দেনা',
  toolCategories: 'ক্যাটাগরি',
  quickSpendTitle: '১-ট্যাপ খরচ',
  whereItWent: 'কোথায় খরচ হলো',
  dayByDay: 'প্রতিদিনের খরচ',
  recentExpenses: 'সাম্প্রতিক খরচ',
  viewAndFilter: 'সব দেখুন',
  smartDigest: 'স্মার্ট ডাইজেস্ট',
  addExpense: 'খরচ যোগ করুন',

  // Other main tabs
  tasksTitle: 'কাজসমূহ',
  habitsBtn: 'অভ্যাস',
  billsTitle: 'বিলসমূহ',
  billsSubtitle: 'নিয়মিত বিল ও তারিখ',
  listsTitle: 'তালিকা ও নোট',
  listsSubtitle: 'বাজারের তালিকা এবং নোট',

  // Settings
  settingsTitle: 'সেটিংস',
  storedLocally: 'সম্পূর্ণ অফলাইন · আপনার ফোনেই সংরক্ষিত',
  groupPersonal: 'ব্যক্তিগত',
  groupLanguage: 'ভাষা (Language)',
  groupReminders: 'রিমাইন্ডার',
  groupPrivacy: 'গোপনীয়তা',
  groupBackup: 'ডেটা ও ব্যাকআপ',
  groupAppearance: 'থিম',
  groupHelp: 'সহায়তা',
  groupAbout: 'সম্পর্কে',
  rowName: 'নাম',
  rowMorningReminder: 'সকালের রিমাইন্ডার সময়',
  rowManageCategories: 'ক্যাটাগরি পরিচালনা',
  rowWallets: 'ওয়ালেট ও আয়',
  rowCalendar: 'ক্যালেন্ডার ও গুরুত্বপূর্ণ দিন',
  rowNotifications: 'নোটিফিকেশন',
  rowAppLock: 'ফিঙ্গারপ্রিন্ট / পিন লক',
  rowBackupStatus: 'ব্যাকআপ অবস্থা',
  rowExportJson: 'ব্যাকআপ এক্সপোর্ট (JSON)',
  rowExportDb: 'SQLite স্ন্যাপশট (.db)',
  rowRestore: 'ব্যাকআপ রিস্টোর করুন',
  rowExportCsv: 'খরচ এক্সপোর্ট (CSV)',
  rowVerifyDb: 'ডেটাবেস যাচাই করুন',
  rowHelpGuide: 'সাহায্য ও গাইড',
  rowReplayTour: 'ওয়েলকাম ট্যুর দেখুন',
  rowVersion: 'ভার্সন',
  rowStorageEngine: 'স্টোরেজ ইঞ্জিন',
  resetAllData: 'সব লোকাল ডেটা মুছে ফেলুন',
  themeSystem: 'সিস্টেম',
  themeLight: 'লাইট',
  themeDark: 'ডার্ক',
};

const DICT: Record<AppLanguage, Record<TranslationKey, string>> = { en: EN, bn: BN };

const BN_DIGITS = ['০', '১', '২', '৩', '৪', '৫', '৬', '৭', '৮', '৯'] as const;

export function localizeDigits(text: string, lang: AppLanguage): string {
  if (lang !== 'bn') return text;
  return text.replace(/[0-9]/g, (d) => BN_DIGITS[Number(d)]!);
}

export function translate(lang: AppLanguage, key: TranslationKey): string {
  return DICT[lang][key];
}

export function localizedGreeting(lang: AppLanguage, now = new Date()): string {
  const h = now.getHours();
  if (h < 5) return translate(lang, 'greetNight');
  if (h < 12) return translate(lang, 'greetMorning');
  if (h < 17) return translate(lang, 'greetAfternoon');
  return translate(lang, 'greetEvening');
}
