export const CONFIG = {
  members: (() => {
    const m1 = process.env.NEXT_PUBLIC_OWNER_1_NAME;
    const m2 = process.env.NEXT_PUBLIC_OWNER_2_NAME;
    if (!m1) throw new Error('NEXT_PUBLIC_OWNER_1_NAME is required');
    return m2
      ? [
          { name: m1, petNickname: process.env.NEXT_PUBLIC_OWNER_1_PET_NICKNAME ?? '' },
          { name: m2, petNickname: process.env.NEXT_PUBLIC_OWNER_2_PET_NICKNAME ?? '' },
        ]
      : [{ name: m1, petNickname: process.env.NEXT_PUBLIC_OWNER_1_PET_NICKNAME ?? '' }];
  })(),
  location: {
    city: process.env.NEXT_PUBLIC_LOCATION_CITY ?? '',
    lat: parseFloat(process.env.NEXT_PUBLIC_LOCATION_LAT ?? '0'),
    lon: parseFloat(process.env.NEXT_PUBLIC_LOCATION_LON ?? '0'),
  },
  features: {
    jerryLog:                process.env.NEXT_PUBLIC_FEATURE_JERRY_LOG       !== 'false',
    askJerry:                process.env.NEXT_PUBLIC_FEATURE_ASK_JERRY       !== 'false',
    weather:                 process.env.NEXT_PUBLIC_FEATURE_WEATHER          !== 'false',
    askJerryLocalSearch:     process.env.NEXT_PUBLIC_FEATURE_LOCAL_SEARCH    !== 'false',
    askJerryPersonalContext: process.env.NEXT_PUBLIC_FEATURE_PERSONAL_CONTEXT !== 'false',
  },
  streakFallbackDate: process.env.NEXT_PUBLIC_STREAK_FALLBACK_DATE
    ?? new Date().toISOString().split('T')[0],
};
