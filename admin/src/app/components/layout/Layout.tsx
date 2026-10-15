import React, { useEffect } from 'react';
import { useSelector, useDispatch } from 'react-redux';
import { useNavigate, Outlet } from 'react-router';
import type { RootState, AppDispatch } from '../../store';
import { fetchProfile } from '../../store/slices/authSlice';
import { Sidebar } from './Sidebar';
import { Topbar } from './Topbar';

export function Layout() {
  const navigate = useNavigate();
  const dispatch = useDispatch<AppDispatch>();
  const { isAuthenticated, user, loading } = useSelector((state: RootState) => state.auth);

  useEffect(() => {
    const token = localStorage.getItem('admin_token');
    if (!token) {
      navigate('/login');
    } else if (!user && !loading) {
      dispatch(fetchProfile());
    }
  }, [user, loading, navigate, dispatch]);

  useEffect(() => {
    if (!loading && !isAuthenticated) {
      navigate('/login');
    }
  }, [loading, isAuthenticated, navigate]);

  if (loading && !user) {
    return (
      <div className="h-screen w-full bg-white flex flex-col items-center justify-center gap-4">
        <div className="h-10 w-10 border-2 border-blue-600 border-t-transparent rounded-full animate-spin" />
        <p className="text-sm font-medium text-gray-500">Initializing dashboard...</p>
      </div>
    );
  }

  if (!isAuthenticated) return null;

  return (
    <div className="min-h-screen bg-gray-50">
      <Topbar />
      <div className="flex">
        <Sidebar />
        <main className="flex-1 min-w-0 lg:ml-64 mt-14 p-6 min-h-[calc(100vh-3.5rem)] overflow-x-clip">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
