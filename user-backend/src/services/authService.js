const { createClient } = require('@supabase/supabase-js');

function createAuthService(config) {
  if (!config.supabaseAuthConfigured) {
    return null;
  }

  const supabaseKey = config.supabaseServiceRoleKey || config.supabaseAnonKey;
  const client = createClient(config.supabaseUrl, supabaseKey, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
      detectSessionInUrl: false,
    },
  });

  return {
    async getUserFromToken(accessToken) {
      const { data, error } = await client.auth.getUser(accessToken);
      if (error || !data?.user) {
        return null;
      }
      return data.user;
    },
  };
}

module.exports = {
  createAuthService,
};
