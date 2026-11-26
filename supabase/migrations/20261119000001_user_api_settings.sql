CREATE TABLE IF NOT EXISTS user_api_settings (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id uuid NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  provider text NOT NULL,
  api_key text NOT NULL,
  base_url text,
  model_override text,
  is_active boolean DEFAULT false,
  is_verified boolean DEFAULT false,
  last_verified_at timestamptz,
  created_at timestamptz DEFAULT now(),
  updated_at timestamptz DEFAULT now(),
  UNIQUE(owner_id, provider)
);
ALTER TABLE user_api_settings ENABLE ROW LEVEL SECURITY;
CREATE POLICY "owner_only_api_settings" ON user_api_settings
  FOR ALL USING (owner_id = auth.uid());
