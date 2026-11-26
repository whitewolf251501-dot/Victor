'use client';

import { useState, useEffect, useCallback, useRef } from 'react';
import type { VictorAnimState } from '@/components/victor/Wolf3DScene';

export function useVictorState() {
  const [victorState, setVictorStateRaw] = useState<VictorAnimState>('idle');
  const autonomousTimer = useRef<NodeJS.Timeout | null>(null);
  const stateRef = useRef<VictorAnimState>('idle');

  useEffect(() => {
    stateRef.current = victorState;
  }, [victorState]);

  const setVictorState = useCallback((nextState: VictorAnimState) => {
    setVictorStateRaw(nextState);
  }, []);

  // 6B: Autonomous idle behavior - Victor breaks idle occasionally to feel alive
  useEffect(() => {
    const scheduleAutonomousAction = () => {
      // Random delay between 2 and 5 minutes (120,000 to 300,000 ms)
      // For responsiveness during initial session, test lower bound:
      const delay = Math.floor(Math.random() * (180000 - 90000) + 90000);

      autonomousTimer.current = setTimeout(() => {
        if (stateRef.current === 'idle') {
          const rand = Math.random();
          let transientAnim: VictorAnimState | null = null;
          let duration = 3000;

          if (rand < 0.2) {
            transientAnim = 'dance';
            duration = 3500;
          } else if (rand < 0.4) {
            transientAnim = 'nod';
            duration = 2000;
          } else if (rand < 0.55) {
            transientAnim = 'excited';
            duration = 2500;
          } else if (rand < 0.65) {
            transientAnim = 'greeting';
            duration = 2500;
          }

          if (transientAnim) {
            setVictorStateRaw(transientAnim);
            setTimeout(() => {
              if (stateRef.current === transientAnim) {
                setVictorStateRaw('idle');
              }
            }, duration);
          }
        }
        scheduleAutonomousAction();
      }, delay);
    };

    scheduleAutonomousAction();

    return () => {
      if (autonomousTimer.current) clearTimeout(autonomousTimer.current);
    };
  }, []);

  return {
    victorState,
    setVictorState,
  };
}
