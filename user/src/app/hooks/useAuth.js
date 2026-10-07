import { useSelector, useDispatch } from 'react-redux';
import { login, signup, logout, getProfile, updateProfile, clearError } from '../store/authSlice';

export const useAuth = () => {
  const dispatch = useDispatch();
  const { user, token, isAuthenticated, loading, error } = useSelector((state) => state.auth);

  const handleLogin = async (credentials) => {
    return await dispatch(login(credentials)).unwrap();
  };

  const handleSignup = async (userData) => {
    return await dispatch(signup(userData)).unwrap();
  };

  const handleLogout = () => {
    dispatch(logout());
  };

  const handleGetProfile = async () => {
    return await dispatch(getProfile()).unwrap();
  };

  const handleUpdateProfile = async (data) => {
    return await dispatch(updateProfile(data)).unwrap();
  };

  const handleClearError = () => {
    dispatch(clearError());
  };

  return {
    user,
    token,
    isAuthenticated,
    loading,
    error,
    login: handleLogin,
    signup: handleSignup,
    logout: handleLogout,
    getProfile: handleGetProfile,
    updateProfile: handleUpdateProfile,
    clearError: handleClearError,
  };
};
