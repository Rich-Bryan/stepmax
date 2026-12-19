import { supabase } from './supabase';

export function googleError(params: URLSearchParams) {
  if (!params.has('error') && !params.has('error_code')) return '';
  if (params.get('error') === 'access_denied') return 'Google sign-in was cancelled.';
  if (params.get('error_description')?.startsWith('Unable to exchange external code')) {
    return 'Supabase could not complete the exchange with Google. Please start a new sign-in.';
  }
  return 'Google sign-in failed. Please try again.';
}

// The browser and Expo Router can both receive the same single-use code.
let lastExchange: { code: string; result: Promise<void> } | undefined;

export async function finishGoogleLogin(params: URLSearchParams) {
  const failure = googleError(params);
  if (failure) throw new Error(failure);
  const code = params.get('code');
  if (!code || !supabase) throw new Error('Missing sign-in code. Please start again.');
  if (lastExchange?.code === code) return lastExchange.result;
  const flowId = params.get('sb_flow_id');
  const result = supabase.auth.exchangeCodeForSession(code, flowId ? { flowId } : undefined)
    .then(({ data, error }) => {
      if (error) throw error;
      if (!data.session) throw new Error('Google sign-in did not create a session.');
    });
  lastExchange = { code, result };
  return result;
}
