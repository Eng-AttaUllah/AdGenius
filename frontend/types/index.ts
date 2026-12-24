export type Strategy = {
  marketing_objective: string;
  target_audience: string[];
  main_message: string;
  visual_direction: string;
  headline_direction: string;
  cta_recommendation: string;
  recommended_ad_types: string[];
  rationale: string;
};

export type BusinessProfile = {
  id: string;
  project_id: string;
  business_name: string;
  category: string;
  description: string;
  products: string[];
  services: string[];
  target_audience: string[];
  brand_colors: string[];
  unique_selling_points: string[];
  brand_tone: string;
  brand_fonts: string[];
  marketing_opportunities: string[];
  suggested_advertising_strategy: string;
  brand_identity: Record<string, unknown>;
  strategy: Partial<Strategy> & Record<string, unknown>;
  source_notes: Record<string, unknown>;
  updated_at: string;
};

export type Asset = {
  id: string;
  kind: "logo" | "product" | "other" | string;
  original_name: string;
  url: string;
  content_type: string;
  size_bytes: number;
  width: number | null;
  height: number | null;
};

export type AdCopy = {
  headline: string;
  secondary_headline: string;
  description: string;
  tagline: string;
  cta: string;
  caption: string;
  hashtags: string[];
};

export type AdSettings = {
  layout: string;
  background_mode: string;
  background_color: string;
  background_color_2: string;
  text_color: string;
  accent_color: string;
  overlay_opacity: number;
  font_family: string;
  font_scale: number;
  logo_position: string;
  logo_scale: number;
  image_position: string;
};

export type Ad = {
  id: string;
  project_id: string;
  title: string;
  ad_type: string;
  platform: string;
  width: number;
  height: number;
  visual_style: string;
  marketing_objective: string;
  target_audience: string;
  language: string;
  status: "queued" | "generating_background" | "composing" | "completed" | "failed" | string;
  progress: number;
  status_message: string;
  error: string | null;
  copy: AdCopy;
  settings: AdSettings;
  image_url: string | null;
  background_url: string | null;
  download_url: string;
  is_saved: boolean;
  versions_count: number;
  created_at: string;
  updated_at: string;
};

export type AdVersion = {
  id: string;
  version_number: number;
  copy: Partial<AdCopy> & Record<string, unknown>;
  settings: Partial<AdSettings> & Record<string, unknown>;
  image_url: string | null;
  note: string;
  created_at: string;
};

export type ProjectSummary = {
  id: string;
  name: string;
  source: "url" | "manual" | string;
  website_url: string | null;
  status: string;
  error: string | null;
  business_name: string | null;
  category: string | null;
  ad_count: number;
  completed_ads: number;
  thumbnail_url: string | null;
  is_favorite: boolean;
  created_at: string;
  updated_at: string;
};

export type ProjectDetail = ProjectSummary & {
  profile: BusinessProfile | null;
  assets: Asset[];
  ads: Ad[];
  analysis_notes: Record<string, unknown>;
};

export type AnalysisResponse = {
  project_id: string;
  profile: BusinessProfile;
  message: string;
  warning: string | null;
};

export type HealthStatus = {
  status: string;
  app: string;
  version: string;
  ai_configured: boolean;
  text_model: string;
  image_model: string;
  message: string;
};

export type UploadResponse = {
  assets: Asset[];
  message: string;
};

export type AdGeneratePayload = {
  project_id: string;
  ad_type: string;
  platform: string;
  width: number;
  height: number;
  visual_style: string;
  marketing_objective: string;
  target_audience: string;
  language: string;
  number_of_variations: number;
  copy_override?: AdCopy | null;
};

export type CreateProfilePayload = {
  project_id?: string;
  business_name: string;
  category: string;
  description: string;
  products: string[];
  services: string[];
  target_audience: string[];
  brand_colors: string[];
  unique_selling_points: string[];
  brand_tone: string;
  brand_fonts?: string[];
  marketing_details: string;
  asset_ids: string[];
};

export type UpdateProfilePayload = {
  project_id: string;
  business_name?: string;
  category?: string;
  description?: string;
  products?: string[];
  services?: string[];
  target_audience?: string[];
  brand_colors?: string[];
  unique_selling_points?: string[];
  brand_tone?: string;
  brand_fonts?: string[];
  marketing_opportunities?: string[];
  suggested_advertising_strategy?: string;
  regenerate_strategy?: boolean;
};

export type AdUpdatePayload = {
  headline?: string;
  secondary_headline?: string;
  description?: string;
  tagline?: string;
  cta?: string;
  layout?: string;
  background_mode?: string;
  background_color?: string;
  background_color_2?: string;
  text_color?: string;
  accent_color?: string;
  overlay_opacity?: number;
  font_family?: string;
  font_scale?: number;
  logo_position?: string;
  logo_scale?: number;
  image_position?: string;
  width?: number;
  height?: number;
};

export type CopyVariationsResponse = {
  variations: AdCopy[];
  strategy: Record<string, unknown>;
};

export type AccountPlan = {
  key: string;
  name: string;
  price: string;
  cadence: string;
  description: string;
  features: string[];
  billing_enabled: boolean;
};

export type AccountUsage = {
  projects: number;
  ads: number;
  favorite_projects: number;
  saved_ads: number;
  trashed_items: number;
};

export type Account = {
  id: string;
  display_name: string;
  full_name: string | null;
  username: string | null;
  email: string | null;
  profile_image: string | null;
  auth_provider: string;
  is_verified: boolean;
  google_linked: boolean;
  has_password: boolean;
  linked_providers: string[];
  plan: AccountPlan;
  usage: AccountUsage;
  created_at: string;
  updated_at: string;
};

export type AccountUpdatePayload = {
  display_name?: string;
  username?: string | null;
  email?: string | null;
};

export type AuthUser = {
  id: string;
  email: string;
  full_name: string;
  display_name: string;
  username: string | null;
  profile_image: string | null;
  auth_provider: string;
  is_verified: boolean;
  is_active: boolean;
  subscription_plan: string;
  linked_providers: string[];
  google_linked: boolean;
  has_password: boolean;
  created_at: string;
  updated_at: string;
};

export type AuthConfig = {
  google_oauth_configured: boolean;
  email_delivery_configured: boolean;
  email_delivery_mode: "smtp" | "outbox" | "none" | string;
  password_min_length: number;
  password_max_length: number;
  session_cookie_name: string;
};

export type RegisterPayload = {
  full_name: string;
  username?: string | null;
  email: string;
  password: string;
  confirm_password: string;
  accept_terms: boolean;
};

export type LoginPayload = {
  identifier: string;
  password: string;
  remember_me?: boolean;
};

export type ForgotPasswordResponse = {
  message: string;
  delivery_configured: boolean;
  warning: string | null;
};

export type ResendVerificationResponse = ForgotPasswordResponse;

export type DevOutboxMessage = {
  id: string;
  created_at: string;
  to_email: string;
  subject: string;
  body: string;
  links: string[];
};

export type DevOutboxResponse = {
  messages: DevOutboxMessage[];
};

export type ChangePasswordPayload = {
  current_password?: string;
  new_password: string;
  confirm_new_password: string;
};

export type FavoriteAd = {
  ad: Ad;
  project_id: string;
  project_name: string;
  business_name: string | null;
};

export type FavoritesResponse = {
  projects: ProjectSummary[];
  ads: FavoriteAd[];
};

export type TrashedProject = ProjectSummary & {
  deleted_at: string;
};

export type TrashedAd = {
  ad: Ad;
  project_id: string;
  project_name: string;
  business_name: string | null;
  deleted_at: string;
};

export type TrashResponse = {
  projects: TrashedProject[];
  ads: TrashedAd[];
};

export type FeedbackCategory =
  | "General feedback"
  | "Feature request"
  | "Bug report"
  | "Help and support";

export type FeedbackPayload = {
  name?: string | null;
  email?: string | null;
  category: FeedbackCategory;
  message: string;
  page_path?: string | null;
};

export type FeedbackReceipt = {
  id: string;
  category: FeedbackCategory;
  message: string;
  status: string;
  created_at: string;
  note: string;
};
