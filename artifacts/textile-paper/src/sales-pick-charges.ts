import { useEffect, useRef, useState } from 'react';
import { accountStorage as localStorage } from './account-storage';

export type SalesPickCharges = Record<string, string>;
export function validPickCharge(value: unknown): value is string {
  return typeof value === 'string' && /^(?:\d+(?:\.\d{0,6})?|\.\d{1,6})?$/.test(value)
    && (value === '' || (Number.isFinite(Number(value)) && Number(value) <= 1_000_000_000));
}
export function calculateWeavingCharge(rate: string | undefined, averagePick: number | null) {
  if (!rate || !validPickCharge(rate)) return { value: null, reason: 'Enter a Pick Rate.' };
  if (averagePick === null || !Number.isFinite(averagePick) || averagePick < 0) {
    return { value: null, reason: 'Enter valid Card and Design Height values to calculate Average Pick.' };
  }
  const value = Number(rate) * averagePick;
  if (!Number.isFinite(value)) return { value: null, reason: 'Check the Pick Rate and Average Pick values.' };
  return { value, reason: `${rate} × ${averagePick} Average Pick = ₹${value.toFixed(2)} per metre in weaving charges` };
}
export function parsePickCharges(raw: string | null): SalesPickCharges {
  if (raw === null) return {};
  const value: unknown = JSON.parse(raw);
  if (!value || typeof value !== 'object' || Array.isArray(value)
    || Object.values(value).some(charge => !validPickCharge(charge))) throw new Error('Invalid pick charges');
  return value as SalesPickCharges;
}

export function useSalesPickCharges(key: string) {
  const [state, setState] = useState(() => {
    try { return { values: parsePickCharges(localStorage.getItem(key)), error: '', blocked: false }; }
    catch { return { values: {} as SalesPickCharges, error: 'Could not open saved Pick Rates. Existing data was not changed.', blocked: true }; }
  });
  const pending = useRef<SalesPickCharges>({});
  useEffect(() => {
    const refresh = (event: StorageEvent) => {
      if ((event.key !== key && event.key !== null) || Object.keys(pending.current).length) return;
      try { setState({ values: parsePickCharges(localStorage.getItem(key)), error: '', blocked: false }); }
      catch { setState(current => ({ ...current, error: 'Could not open the updated Pick Rates. Existing data is safe.', blocked: true })); }
    };
    window.addEventListener('storage', refresh);
    return () => window.removeEventListener('storage', refresh);
  }, [key]);
  const onChange = (id: string, value: string) => {
    if (state.blocked) return;
    if (!validPickCharge(value)) {
      setState(current => ({ ...current, error: 'Enter a Pick Rate of zero or more, with up to 6 decimal places.' }));
      return;
    }
    pending.current[id] = value;
    const values = { ...state.values, ...pending.current };
    try {
      const merged = { ...parsePickCharges(localStorage.getItem(key)), ...pending.current };
      localStorage.setItem(key, JSON.stringify(merged));
      pending.current = {};
      setState({ values: merged, error: '', blocked: false });
    } catch {
      setState({ values, error: 'Could not save the Pick Rate in this browser. Keep this tab open; the entry is still here.', blocked: false });
    }
  };
  return { values: state.values, error: state.error, onChange, blocked: state.blocked };
}
