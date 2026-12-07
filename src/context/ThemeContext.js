'use client';

import React, { createContext, useContext, useState, useEffect } from 'react';
import { useAuth } from './AuthContext';

const ThemeContext = createContext(null);

export function ThemeProvider({ children }) {
  const { isAuthenticated, user, updateThemePreference } = useAuth();
  // Unauthenticated (login/register) theme is ephemeral in-memory state only (never persisted)
  const [guestTheme, setGuestTheme] = useState('light');
  const [savingTheme, setSavingTheme] = useState(false);

  const theme = isAuthenticated
    ? user?.theme === 'light'
      ? 'light'
      : 'dark'
    : guestTheme;

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme);
  }, [theme]);

  const toggleTheme = async () => {
    const nextTheme = theme === 'dark' ? 'light' : 'dark';

    if (!isAuthenticated) {
      setGuestTheme(nextTheme);
      return nextTheme;
    }

    if (savingTheme) return theme;
    try {
      setSavingTheme(true);
      await updateThemePreference(nextTheme);
      return nextTheme;
    } catch (err) {
      console.error('Failed to save theme preference:', err);
      return theme;
    } finally {
      setSavingTheme(false);
    }
  };

  return (
    <ThemeContext.Provider
      value={{
        theme,
        isDark: theme === 'dark',
        toggleTheme,
        savingTheme,
        isPersisted: isAuthenticated,
      }}
    >
      {children}
    </ThemeContext.Provider>
  );
}

export function useTheme() {
  const context = useContext(ThemeContext);
  if (!context) {
    throw new Error('useTheme must be used within a ThemeProvider');
  }
  return context;
}
