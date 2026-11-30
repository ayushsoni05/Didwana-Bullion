export const TRANSLATIONS = {
  en: {
    tabRates: 'Liverate',
    tabCharts: 'Charts',
    tabNews: 'News',
    tabMenu: 'Menu',
    tabAdmin: 'Admin',
    termHB: 'JODHPUR',
    termMOSUN: 'SUJANGARH',
    termIBJA: 'IBJA',
    termCOMPARE: 'COMPARE',
    catBullion: 'BULLION',
    catJewellery: 'JEWELLERY HUID',
    catCoins: 'COINS',
    pinnedRates: '★ Pinned Watchlist',
    cachedWarn: 'Cached Rate • Syncing',
    goldCurrent: 'GOLD CURRENT',
    silverCurrent: 'SILVER CURRENT',
    products: 'PRODUCTS',
    buy: 'BUY',
    sell: 'SELL',
    compare: 'COMPARE',
    bookingDesk: 'DIRECT BOOKING DESK',
    bookDeal: 'Book Deal',
    jewelleryCalc: 'Jewellery & Tunch',
    myVault: 'My Bullion Vault',
    sharePoster: 'Rate Poster',
    bankDetails: 'Bank & UPI QR',
    parityTitle: 'COMEX Import Parity & Mandi Spread',
  },
  hi: {
    tabRates: 'ताज़ा भाव',
    tabCharts: 'चार्ट',
    tabNews: 'समाचार',
    tabMenu: 'मेनू',
    tabAdmin: 'एडमिन',
    termHB: 'जोधपुर',
    termMOSUN: 'सुजानगढ़',
    termIBJA: 'IBJA',
    termCOMPARE: 'तुलना',
    catBullion: 'बुलियन',
    catJewellery: 'ज्वैलरी HUID',
    catCoins: 'सिक्के',
    pinnedRates: '★ पसंदीदा भाव',
    cachedWarn: 'पुराना भाव • सिंक जारी',
    goldCurrent: 'सोना चालू भाव',
    silverCurrent: 'चांदी चालू भाव',
    products: 'उत्पाद',
    buy: 'खरीद (BUY)',
    sell: 'बिक्री (SELL)',
    compare: 'तुलना',
    bookingDesk: 'सीधा बुकिंग डेस्क',
    bookDeal: 'सौदा बुक करें',
    jewelleryCalc: 'ज्वैलरी व टंच',
    myVault: 'मेरा स्टॉक (Vault)',
    sharePoster: 'रेट कार्ड शेयर',
    bankDetails: 'बैंक व UPI QR',
    parityTitle: 'COMEX इम्पोर्ट पैरिटी व मंडी अंतर',
  },
};

export const MARKET_TRIGGERS = [
  { id: 'fomc', title: 'US FOMC Rate Decision', tag: 'COMEX Volatility' },
  { id: 'cpi', title: 'US CPI Inflation Print', tag: 'USD / Gold Mover' },
  { id: 'rbi', title: 'RBI MPC Policy Meet', tag: 'USD-INR & MCX' },
  { id: 'pushya', title: 'Pushya Nakshatra', tag: 'Showroom Demand' },
  { id: 'akshaya', title: 'Akshaya / Dhanteras', tag: 'Peak Gold Muhurat' },
];

export function t(lang, key) {
  const dict = TRANSLATIONS[lang === 'hi' ? 'hi' : 'en'] || TRANSLATIONS.en;
  return dict[key] || TRANSLATIONS.en[key] || key;
}

/**
 * Deterministic IST (UTC+05:30) market session & RTGS settlement cutoff timers.
 */
export function getMarketTimers(nowMs = Date.now()) {
  const ist = new Date(nowMs + 330 * 60 * 1000);
  const day = ist.getUTCDay(); // 0=Sun..6=Sat
  const mins = ist.getUTCHours() * 60 + ist.getUTCMinutes();

  const fmtRemain = (totalMins) => {
    const m = Math.max(0, Math.round(totalMins));
    const h = Math.floor(m / 60);
    const rem = m % 60;
    return h > 0 ? `${h}h ${rem}m` : `${rem}m`;
  };

  // RTGS Desk: Mon-Sat 09:30 - 16:30 IST
  const isRtgsDay = day >= 1 && day <= 6;
  const rtgsOpenMin = 9 * 60 + 30;
  const rtgsCloseMin = 16 * 60 + 30;
  const rtgsOpen = isRtgsDay && mins >= rtgsOpenMin && mins < rtgsCloseMin;
  const rtgsText = rtgsOpen
    ? `Closes in ${fmtRemain(rtgsCloseMin - mins)}`
    : isRtgsDay && mins < rtgsOpenMin
    ? `Opens in ${fmtRemain(rtgsOpenMin - mins)}`
    : 'Next Day 09:30 AM';

  // MCX Bullion: Mon-Fri 09:00 - 23:30 IST
  const isMcxDay = day >= 1 && day <= 5;
  const mcxOpenMin = 9 * 60;
  const mcxCloseMin = 23 * 60 + 30;
  const mcxOpen = isMcxDay && mins >= mcxOpenMin && mins < mcxCloseMin;
  const mcxText = mcxOpen
    ? `Closes in ${fmtRemain(mcxCloseMin - mins)}`
    : isMcxDay && mins < mcxOpenMin
    ? `Opens in ${fmtRemain(mcxOpenMin - mins)}`
    : 'Mon 09:00 AM IST';

  return {
    rtgsOpen,
    rtgsText,
    mcxOpen,
    mcxText,
  };
}
