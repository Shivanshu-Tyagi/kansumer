import React, { useEffect, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router';
import { useDispatch, useSelector } from 'react-redux';
import { AppDispatch, RootState } from '../store';
import { verifyEmail } from '../store/slices/authSlice';
import { authAPI } from '../services/endpoints';
import { Button } from '../components/ui/button';
import { Input } from '../components/ui/input';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '../components/ui/card';
import { Label } from '../components/ui/label';
import { OtpCodeInput, useResendCountdown, retryAfterFrom } from '../components/OtpCodeInput';
import { Loader2, MailCheck, RefreshCw } from 'lucide-react';
import { toast } from 'sonner';

export function VerifyEmail() {
  const navigate = useNavigate();
  const dispatch = useDispatch<AppDispatch>();
  const [params] = useSearchParams();
  const { isAuthenticated } = useSelector((state: RootState) => state.auth);

  const [email, setEmail] = useState(params.get('email') || '');
  const [otp, setOtp] = useState('');
  const [loading, setLoading] = useState(false);
  const [resending, setResending] = useState(false);
  const [error, setError] = useState('');
  const { seconds, restart } = useResendCountdown(params.get('email') ? 60 : 0);

  useEffect(() => {
    if (isAuthenticated) navigate('/');
  }, [isAuthenticated, navigate]);

  const handleVerify = async (e?: React.FormEvent) => {
    e?.preventDefault();
    setError('');
    if (!email) {
      setError('Enter the email you registered with');
      return;
    }
    if (otp.length !== 6) {
      setError('Enter the 6-digit code from your email');
      return;
    }
    setLoading(true);
    try {
      const result = await dispatch(verifyEmail({ email, otp }) as any);
      if (verifyEmail.fulfilled.match(result)) {
        toast.success('Email verified. Welcome to KANSUMER!');
        navigate('/onboarding');
      } else {
        const payload: any = result.payload || {};
        if (payload.code === 'ALREADY_VERIFIED') {
          toast.info('This email is already verified. Please sign in.');
          navigate('/login');
          return;
        }
        setOtp('');
        setError(payload.message || 'Verification failed. Please try again.');
      }
    } finally {
      setLoading(false);
    }
  };

  const handleResend = async () => {
    if (!email) {
      setError('Enter your email first');
      return;
    }
    setResending(true);
    try {
      const res = await authAPI.resendOtp(email);
      toast.success(res.data?.message || 'A new code has been sent');
      restart(60);
      setOtp('');
    } catch (err: any) {
      setError(err.response?.data?.message || 'Could not resend the code');
      restart(retryAfterFrom(err));
    } finally {
      setResending(false);
    }
  };

  useEffect(() => {
    if (otp.length === 6 && email && !loading) handleVerify();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [otp]);

  return (
    <div className="min-h-screen flex items-center justify-center bg-secondary p-4">
      <Card className="w-full max-w-md">
        <CardHeader className="space-y-1 text-center">
          <div className="mx-auto h-12 w-12 rounded-full bg-[var(--info)]/5 text-[var(--info)] flex items-center justify-center mb-2">
            <MailCheck className="h-6 w-6" />
          </div>
          <CardTitle className="text-2xl font-bold">Verify your email</CardTitle>
          <CardDescription>
            We sent a 6-digit code to <span className="font-medium text-foreground">{email || 'your inbox'}</span>. It expires in 10 minutes.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleVerify} className="space-y-5">
            {error && (
              <div className="bg-[var(--destructive)]/5 border border-[var(--destructive)]/25 text-[var(--destructive)] px-4 py-3 rounded-md text-sm">{error}</div>
            )}

            {!params.get('email') && (
              <div className="space-y-2">
                <Label htmlFor="email">Email</Label>
                <Input id="email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="seller@example.com" required />
              </div>
            )}

            <div className="space-y-2">
              <Label className="block text-center">Verification code</Label>
              <OtpCodeInput value={otp} onChange={setOtp} disabled={loading} />
            </div>

            <Button type="submit" className="w-full" disabled={loading || otp.length !== 6}>
              {loading ? (<><Loader2 className="mr-2 h-4 w-4 animate-spin" />Verifying...</>) : 'Verify & continue'}
            </Button>
          </form>

          <div className="mt-5 text-center text-sm">
            <span className="text-muted-foreground">Didn't get the email? </span>
            <button
              type="button"
              onClick={handleResend}
              disabled={resending || seconds > 0}
              className="inline-flex items-center gap-1 text-[var(--info)] hover:underline font-medium disabled:text-muted-foreground disabled:no-underline"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${resending ? 'animate-spin' : ''}`} />
              {seconds > 0 ? `Resend in ${seconds}s` : 'Resend code'}
            </button>
          </div>

          <div className="mt-4 text-center text-sm">
            <button onClick={() => navigate('/login')} className="text-muted-foreground hover:text-foreground">
              Back to login
            </button>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
