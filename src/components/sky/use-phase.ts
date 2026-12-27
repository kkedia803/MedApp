import { useEffect, useState } from 'react';

import { toTime } from '@/features/medicines/date-time';
import { skyPhase } from '@/theme/sky';

/** The time of day on the phone, looked at again every minute. */
export function useScreenTime() {
  const [phase, setPhase] = useState(() => skyPhase(toTime(new Date())));

  useEffect(() => {
    const timer = setInterval(() => setPhase(skyPhase(toTime(new Date()))), 60_000);
    return () => clearInterval(timer);
  }, []);

  return phase;
}
