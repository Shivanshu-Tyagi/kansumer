import React, { useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router';
import { authAPI } from '../services/endpoints';
import { Button } from '../components/ui/button';
import { Input } from '../components/ui/input';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '../components/ui/card';
import { Label } from '../components/ui/label';
import { OtpCodeInput, useResendCountdown, retryAfterFrom } from '../components/OtpCodeInput';
import { Loader2, KeyRound, RefreshCw, CheckCircle2, Eye, EyeOff } from 'lucide-react';
import { toast } from 'sonner';

type Step = 'email' | 'otp' | 'password' | 'done';
const STEPS: { id: Step; label: string }[] = [
  { id: 'email', label: 'Email' },
  { id: 'otp', label: 'Code' },
  { id: 'password', label: 'New password' },
];

export function ForgotPassword() {
  const navigate = useNavigate();
  const [params] = useSearchParams();

  const [step, setStep] = useState<Step>('email');
  const [email, setEmail] = useState(params.get('email') || '');
  const [otp, setOtp] = useState('');
  const [resetToken, setResetToken] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const { seconds, restart } = useResendCountdown(0);
  const stepIndex = STEPS.findIndex((s) => s.id === step);

  const sendCode = async () => {
    setError('');
    if (!email) {
      setError('Enter your email address');
      return;
    }
    setLoading(true);
    try {
      const res = await authAPI.forgotPassword(email);
      toast.success(res.data?.message || 'If an account exists, a code has been sent');
      restart(60);
      setOtp('');
      setStep('otp');
    } catch (err: any) {
      if (err.response?.status === 429) {
        toast.info(err.response?.data?.message);
        restart(retryAfterFrom(err));
        setStep('otp');
      } else {
        setError(err.response?.data?.message || 'Could not send the code. Please try again.');
      }
    } finally {
      setLoading(false);
    }
  };

  const verifyCode = async (e?: React.FormEvent) => {
    e?.preventDefault();
    setError('');
    if (otp.length !== 6) {
      setError('Enter the 6-digit code from your email');
      return;
    }
    setLoading(true);
    try {
      const res = await authAPI.verifyResetOtp(email, otp);
      setResetToken(res.data.data.resetToken);
      setStep('password');
    } catch (err: any) {
      setOtp('');
      setError(err.response?.data?.message || 'Invalid code');
    } finally {
      setLoading(false);
    }
  };

  const submitPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (password.length < 8) {
      setError('Password must be at least 8 characters');
      return;
    }
    if (password !== confirmPassword) {
      setError('Passwords do not match');
      return;
    }
    setLoading(true);
    try {
      await authAPI.resetPassword(resetToken, password, confirmPassword);
      setStep('done');
      toast.success('Password updated');
    } catch (err: any) {
      setError(err.response?.data?.message || 'Could not reset the password');
      if (err.response?.status === 401) {
        setStep('email');
        setOtp('');
        setResetToken('');
      }
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center bg-secondary p-4">
      <Card className="w-full max-w-md">
        <CardHeader className="space-y-1 text-center">
          <div className="mx-auto h-12 w-12 rounded-full bg-[var(--info)]/5 text-[var(--info)] flex items-center justify-center mb-2">
            <KeyRound className="h-6 w-6" />
          </div>
          <CardTitle className="text-2xl font-bold">{step === 'done' ? 'Password updated' : 'Reset your password'}</CardTitle>
          <CardDescription>
            {step === 'email' && "Enter your seller account email and we'll send you a 6-digit code."}
            {step === 'otp' && (<>Enter the code we sent to <span className="font-medium text-foreground">{email}</span>.</>)}
            {step === 'password' && 'Choose a new password for your seller account.'}
            {step === 'done' && 'You can now sign in with your new password.'}
          </CardDescription>
        </CardHeader>
        <CardContent>
          {step !== 'done' && (
            <ol className="flex items-center mb-6">
              {STEPS.map((s, i) => {
                const state = i < stepIndex ? 'done' : i === stepIndex ? 'active' : 'todo';
                return (
                  <li key={s.id} className="flex-1 flex items-center">
                    <div className="flex flex-col items-center flex-1">
                      <span className={`h-7 w-7 rounded-full flex items-center justify-center text-xs font-semibold ${state === 'done' ? 'bg-[var(--success)] text-white' : state === 'active' ? 'bg-[var(--info)] text-white' : 'bg-secondary text-muted-foreground'}`}>
                        {state === 'done' ? <CheckCircle2 className="h-4 w-4" /> : i + 1}
                      </span>
                      <span className={`mt-1 text-[11px] ${state === 'todo' ? 'text-muted-foreground' : 'text-foreground/80'}`}>{s.label}</span>
                    </div>
                    {i < STEPS.length - 1 && <div className={`h-0.5 flex-1 -mt-4 ${i < stepIndex ? 'bg-[var(--success)]/60' : 'bg-secondary'}`} />}
                  </li>
                );
              })}
            </ol>
          )}

          {error && <div className="mb-4 bg-[var(--destructive)]/5 border border-[var(--destructive)]/25 text-[var(--destructive)] px-4 py-3 rounded-md text-sm">{error}</div>}

          {step === 'email' && (
            <form onSubmit={(e) => { e.preventDefault(); sendCode(); }} className="space-y-4">
              <div className="space-y-2">
                <Label htmlFor="email">Email</Label>
                <Input id="email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="seller@example.com" required autoFocus />
              </div>
              <Button type="submit" className="w-full" disabled={loading}>
                {loading ? (<><Loader2 className="mr-2 h-4 w-4 animate-spin" />Sending...</>) : 'Send code'}
              </Button>
            </form>
          )}

          {step === 'otp' && (
            <form onSubmit={verifyCode} className="space-y-4">
              <div className="space-y-2">
                <Label className="block text-center">Reset code</Label>
                <OtpCodeInput value={otp} onChange={setOtp} disabled={loading} />
              </div>
              <Button type="submit" className="w-full" disabled={loading || otp.length !== 6}>
                {loading ? (<><Loader2 className="mr-2 h-4 w-4 animate-spin" />Checking...</>) : 'Verify code'}
              </Button>
              <div className="text-center text-sm space-x-3">
                <button type="button" onClick={sendCode} disabled={loading || seconds > 0} className="inline-flex items-center gap-1 text-[var(--info)] hover:underline font-medium disabled:text-muted-foreground disabled:no-underline">
                  <RefreshCw className="h-3.5 w-3.5" /> {seconds > 0 ? `Resend in ${seconds}s` : 'Resend code'}
                </button>
                <span className="text-muted-foreground/60">·</span>
                <button type="button" onClick={() => { setStep('email'); setOtp(''); setError(''); }} className="text-muted-foreground hover:text-foreground">Change email</button>
              </div>
            </form>
          )}

          {step === 'password' && (
            <form onSubmit={submitPassword} className="space-y-4">
              <div className="space-y-2">
                <Label htmlFor="password">New password</Label>
                <div className="relative">
                  <Input id="password" type={showPassword ? 'text' : 'password'} value={password} onChange={(e) => setPassword(e.target.value)} placeholder="At least 8 characters" autoComplete="new-password" required autoFocus />
                  <button type="button" onClick={() => setShowPassword((v) => !v)} className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground/80">
                    {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
              </div>
              <div className="space-y-2">
                <Label htmlFor="confirmPassword">Confirm password</Label>
                <Input id="confirmPassword" type={showPassword ? 'text' : 'password'} value={confirmPassword} onChange={(e) => setConfirmPassword(e.target.value)} placeholder="Repeat the new password" autoComplete="new-password" required />
                {confirmPassword && confirmPassword !== password && <p className="text-xs text-[var(--destructive)]">Passwords do not match</p>}
              </div>
              <Button type="submit" className="w-full" disabled={loading}>
                {loading ? (<><Loader2 className="mr-2 h-4 w-4 animate-spin" />Saving...</>) : 'Set new password'}
              </Button>
            </form>
          )}

          {step === 'done' && (
            <div className="text-center space-y-4">
              <div className="mx-auto h-14 w-14 rounded-full bg-[var(--success)]/5 flex items-center justify-center">
                <CheckCircle2 className="h-7 w-7 text-[var(--success)]" />
              </div>
              <Button className="w-full" onClick={() => navigate('/login')}>Go to login</Button>
            </div>
          )}

          {step !== 'done' && (
            <div className="mt-5 text-center text-sm">
              <button onClick={() => navigate('/login')} className="text-muted-foreground hover:text-foreground">Back to login</button>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
