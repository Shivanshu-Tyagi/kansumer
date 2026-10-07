import { useEffect, useState } from 'react';
import { InputOTP, InputOTPGroup, InputOTPSlot } from './ui/input-otp';

interface OtpCodeInputProps {
  value: string;
  onChange: (value: string) => void;
  disabled?: boolean;
  autoFocus?: boolean;
}

/** Six-digit one-time code input. */
export function OtpCodeInput({ value, onChange, disabled, autoFocus = true }: OtpCodeInputProps) {
  return (
    <div className="flex justify-center">
      <InputOTP
        maxLength={6}
        value={value}
        onChange={(v) => onChange(v.replace(/\D/g, ''))}
        disabled={disabled}
        autoFocus={autoFocus}
        inputMode="numeric"
        pattern="[0-9]*"
        containerClassName="gap-2"
      >
        <InputOTPGroup className="gap-2">
          {[0, 1, 2, 3, 4, 5].map((i) => (
            <InputOTPSlot
              key={i}
              index={i}
              className="h-12 w-10 rounded-md border border-border bg-white text-xl font-semibold data-[active=true]:border-[var(--info)] data-[active=true]:ring-2 data-[active=true]:ring-[var(--info)]/25 first:rounded-l-md last:rounded-r-md"
            />
          ))}
        </InputOTPGroup>
      </InputOTP>
    </div>
  );
}

/** Countdown helper for "Resend code". */
export function useResendCountdown(initialSeconds = 60) {
  const [seconds, setSeconds] = useState(initialSeconds);

  useEffect(() => {
    if (seconds <= 0) return;
    const id = setInterval(() => setSeconds((s) => (s > 0 ? s - 1 : 0)), 1000);
    return () => clearInterval(id);
  }, [seconds]);

  return { seconds, restart: (s = 60) => setSeconds(s) };
}

/** Reads a retry-after hint from an API error, falling back to 60 s. */
export const retryAfterFrom = (error: any, fallback = 60): number => {
  const v = error?.response?.data?.data?.retryAfter;
  return typeof v === 'number' && v > 0 ? v : fallback;
};
