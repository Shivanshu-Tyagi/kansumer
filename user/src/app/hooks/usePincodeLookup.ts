import { useEffect, useRef, useState } from 'react';
import api from '../services/api';

export interface PincodeInfo { city: string; state: string; areas: string[] }
export type PincodeStatus = 'idle' | 'checking' | 'valid' | 'invalid' | 'unavailable';

/**
 * Checks a 6-digit pincode against the server's directory and hands the city/state
 * to `onFound` so the address can fill itself in. If the directory can't be reached
 * the status is 'unavailable' and nothing is blocked — the person types the rest.
 */
export function usePincodeLookup(pin: string, onFound: (info: PincodeInfo) => void) {
  const [status, setStatus] = useState<PincodeStatus>('idle');
  const [message, setMessage] = useState('');
  const [areas, setAreas] = useState<string[]>([]);
  const found = useRef(onFound);
  found.current = onFound;

  useEffect(() => {
    if (!/^\d{6}$/.test(pin)) {
      setStatus('idle');
      setMessage(pin.length > 0 && pin.length < 6 ? '' : pin.length > 6 ? 'Enter a valid 6-digit pincode' : '');
      setAreas([]);
      return;
    }
    let live = true;
    setStatus('checking');
    setMessage('');
    api
      .get(`/pincode/${pin}`)
      .then((r: any) => {
        if (!live) return;
        const d = r.data.data;
        if (d.valid) {
          setStatus('valid');
          setAreas(d.areas || []);
          found.current({ city: d.city, state: d.state, areas: d.areas || [] });
        } else {
          setStatus('unavailable');
        }
      })
      .catch((e: any) => {
        if (!live) return;
        if (e?.response?.status === 404) {
          setStatus('invalid');
          setMessage('This pincode does not exist');
        } else {
          setStatus('unavailable');
        }
      });
    return () => { live = false; };
  }, [pin]);

  return { status, message, areas, blocking: status === 'invalid' || status === 'checking' };
}
