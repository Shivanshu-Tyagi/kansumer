import React, { useState, useEffect } from 'react';
import { authAPI } from '../services/api';
import { Button } from '../components/ui/button';
import { Input } from '../components/ui/input';
import { Label } from '../components/ui/label';
import { toast } from 'sonner';
import { User, Mail, Lock, Shield, Loader2, KeyRound } from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '../components/ui/card';

export function Profile() {
  const [loading, setLoading] = useState(false);
  const [fetching, setFetching] = useState(true);
  const [profile, setProfile] = useState({
    name: '',
    email: '',
    currentPassword: '',
    password: '',
    confirmPassword: ''
  });
  const [originalEmail, setOriginalEmail] = useState('');

  useEffect(() => {
    const fetchProfile = async () => {
      try {
        const response = await authAPI.getProfile();
        const { name, email } = response.data.data || response.data;
        setProfile(prev => ({ ...prev, name, email }));
        setOriginalEmail((email || '').toLowerCase());
      } catch (error) {
        toast.error('Failed to load profile');
      } finally {
        setFetching(false);
      }
    };
    fetchProfile();
  }, []);

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    setProfile({ ...profile, [e.target.name]: e.target.value });
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (profile.password && profile.password !== profile.confirmPassword) {
      toast.error('Passwords do not match');
      return;
    }
    if (profile.password && profile.password.length < 8) {
      toast.error('New password must be at least 8 characters');
      return;
    }
    const emailChanged = profile.email.trim().toLowerCase() !== originalEmail;
    if ((profile.password || emailChanged) && !profile.currentPassword) {
      toast.error('Enter your current password to change your email or password');
      return;
    }

    setLoading(true);
    try {
      // Only send what changed; email/password changes must be confirmed with the current password
      const updateData: any = { name: profile.name };
      if (emailChanged) updateData.email = profile.email.trim();
      if (profile.password) updateData.password = profile.password;
      if (profile.password || emailChanged) updateData.currentPassword = profile.currentPassword;

      const response = await authAPI.updateProfile(updateData);
      const updated = response.data?.data || {};
      if (updated.email) setOriginalEmail(String(updated.email).toLowerCase());
      toast.success('Profile updated successfully');
      setProfile(prev => ({ ...prev, currentPassword: '', password: '', confirmPassword: '' }));
    } catch (error: any) {
      toast.error(error.response?.data?.message || 'Update failed');
    } finally {
      setLoading(false);
    }
  };

  if (fetching) {
    return (
      <div className="h-[60vh] flex items-center justify-center">
        <Loader2 className="h-8 w-8 animate-spin text-blue-600" />
      </div>
    );
  }

  return (
    <div className="max-w-4xl mx-auto space-y-6">
      <div>
        <h1 className="text-2xl font-semibold text-gray-900">Profile Settings</h1>
        <p className="text-sm text-gray-500 mt-1">Manage your administrative account and security preferences.</p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-1 space-y-6">
          <Card className="gap-0 border-gray-200 shadow-sm overflow-hidden">
            <CardContent className="p-8 flex flex-col items-center text-center">
              <div className="h-20 w-20 rounded-full bg-blue-50 border-4 border-white shadow-md flex items-center justify-center text-blue-600 text-2xl font-bold mb-4">
                {profile.name.charAt(0).toUpperCase() || 'A'}
              </div>
              <h2 className="text-lg font-bold text-gray-900">{profile.name || 'Administrator'}</h2>
              <p className="text-xs text-gray-500 mt-1">{profile.email}</p>
              <div className="mt-4 px-3 py-1 bg-blue-50 text-blue-700 text-[10px] font-bold uppercase tracking-wider rounded-full border border-blue-100">
                System Admin
              </div>
            </CardContent>
          </Card>

          <Card className="gap-0 border-none bg-blue-600 shadow-lg shadow-blue-200">
            <CardContent className="p-6">
              <div className="flex items-center gap-3 mb-3 text-white">
                  <Shield className="h-5 w-5 opacity-90" />
                  <p className="text-sm font-bold">Security Notice</p>
              </div>
              <p className="text-xs text-blue-50 leading-relaxed">
                Changing your email or password will require you to log in again with your new credentials on your next session.
              </p>
            </CardContent>
          </Card>
        </div>

        <div className="lg:col-span-2">
          <Card className="gap-0 border-gray-200 shadow-sm">
            <CardHeader className="border-b border-gray-100 bg-gray-50/30">
              <CardTitle className="text-base font-semibold">Account Information</CardTitle>
              <CardDescription>Update your personal details and contact information.</CardDescription>
            </CardHeader>
            <CardContent className="p-6">
              <form onSubmit={handleSubmit} className="space-y-6">
                <div className="grid grid-cols-1 gap-6">
                  <div className="space-y-2">
                    <Label htmlFor="name" className="text-xs font-semibold text-gray-700 ml-1">Full Name</Label>
                    <div className="relative">
                      <User className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400 h-4 w-4" />
                      <Input 
                        id="name"
                        name="name"
                        value={profile.name}
                        onChange={handleChange}
                        className="pl-10 border-gray-200 focus:border-blue-500 focus:ring-blue-500"
                        placeholder="Your Name"
                        required
                      />
                    </div>
                  </div>

                  <div className="space-y-2">
                    <Label htmlFor="email" className="text-xs font-semibold text-gray-700 ml-1">Email Address</Label>
                    <div className="relative">
                      <Mail className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400 h-4 w-4" />
                      <Input 
                        id="email"
                        name="email"
                        type="email"
                        value={profile.email}
                        onChange={handleChange}
                        className="pl-10 border-gray-200 focus:border-blue-500 focus:ring-blue-500"
                        placeholder="admin@example.com"
                        required
                      />
                    </div>
                  </div>

                  <div className="pt-4 border-t border-gray-100">
                    <h3 className="text-sm font-semibold text-gray-900 mb-4 flex items-center gap-2">
                      <KeyRound className="h-4 w-4 text-blue-600" />
                      Change Password
                    </h3>
                    <div className="space-y-2 mb-4">
                        <Label htmlFor="currentPassword" className="text-xs font-semibold text-gray-700 ml-1">Current Password</Label>
                        <div className="relative">
                            <Lock className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400 h-4 w-4" />
                            <Input
                                id="currentPassword"
                                name="currentPassword"
                                type="password"
                                autoComplete="current-password"
                                value={profile.currentPassword}
                                onChange={handleChange}
                                className="pl-10 border-gray-200 focus:border-blue-500 focus:ring-blue-500"
                                placeholder="Required to change email or password"
                            />
                        </div>
                    </div>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      <div className="space-y-2">
                          <Label htmlFor="password" className="text-xs font-semibold text-gray-700 ml-1">New Password</Label>
                          <div className="relative">
                              <Lock className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400 h-4 w-4" />
                              <Input 
                                  id="password"
                                  name="password"
                                  type="password"
                                  value={profile.password}
                                  onChange={handleChange}
                                  className="pl-10 border-gray-200 focus:border-blue-500 focus:ring-blue-500"
                                  placeholder="••••••••"
                              />
                          </div>
                      </div>
                      <div className="space-y-2">
                          <Label htmlFor="confirmPassword" className="text-xs font-semibold text-gray-700 ml-1">Confirm New Password</Label>
                          <div className="relative">
                              <Lock className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400 h-4 w-4" />
                              <Input 
                                  id="confirmPassword"
                                  name="confirmPassword"
                                  type="password"
                                  value={profile.confirmPassword}
                                  onChange={handleChange}
                                  className="pl-10 border-gray-200 focus:border-blue-500 focus:ring-blue-500"
                                  placeholder="••••••••"
                              />
                          </div>
                      </div>
                    </div>
                    <p className="text-[11px] text-gray-500 mt-3 italic">Leave password fields blank if you don't want to change it.</p>
                  </div>
                </div>

                <div className="pt-4">
                  <Button 
                    type="submit" 
                    disabled={loading}
                    className="w-full sm:w-auto px-8"
                  >
                    {loading && <Loader2 className="h-4 w-4 mr-2 animate-spin" />}
                    Save Changes
                  </Button>
                </div>
              </form>
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}
