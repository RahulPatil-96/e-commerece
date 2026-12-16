import { useEffect, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { apiClient } from '@/api/apiClient';
import { useAuth } from '@/lib/AuthContext';
import { Loader2 } from 'lucide-react';

/**
 * Handles the redirect back from the Google OAuth provider.
 * The backend appends #access_token=...&user=... to the FRONTEND_URL using a
 * URL fragment so the JWT isn't exposed in logs/history. We parse the fragment,
 * store the token, load the user, and navigate to the intended page.
 */
export default function OAuthCallback() {
  const navigate = useNavigate();
  const { checkUserAuth } = useAuth();
  const handled = useRef(false);

  useEffect(() => {
    if (handled.current) return;
    handled.current = true;

    const searchParams = new URLSearchParams(window.location.search);
    const code = searchParams.get('code');
    const oauthError = searchParams.get('oauth_error');

    const redirectTo = (() => {
      try {
        return localStorage.getItem('swipe_oauth_redirect') || '/';
      } catch {
        return '/';
      }
    })();

    const fail = (message = '') => {
      navigate(`/login?oauth_error=${encodeURIComponent(message || 'Google sign-in failed')}`, { replace: true });
    };

    if (oauthError) {
      fail('Google sign-in was cancelled or failed. Please try again.');
      return;
    }

    if (!code) {
      fail('No authorization code returned from Google sign-in.');
      return;
    }

    try {
      localStorage.removeItem('swipe_oauth_redirect');
    } catch {
      // Ignore
    }

    apiClient.auth.exchangeOAuthCode(code)
      .then((data) => {
        if (data?.user) {
          try {
            localStorage.setItem('swipe_user_cache', JSON.stringify(data.user));
          } catch {
            // Ignore storage errors
          }
        }
        return checkUserAuth();
      })
      .then(() => {
        navigate(redirectTo, { replace: true });
      })
      .catch((err) => {
        fail(err instanceof Error ? err.message : 'Google sign-in exchange failed.');
      });
  }, [navigate, checkUserAuth]);

  return (
    <div className="min-h-screen flex flex-col items-center justify-center bg-background px-4">
      <Loader2 className="w-10 h-10 text-accent animate-spin mb-4" />
      <h1 className="font-display text-2xl font-medium mb-1">Completing sign in…</h1>
      <p className="text-sm text-muted-foreground">Linking your Google account with Swipe.</p>
    </div>
  );
}
