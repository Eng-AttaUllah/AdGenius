export const BUSINESS_CATEGORIES = [
  "Restaurant / Café",
  "E-commerce / Retail",
  "Education / Training",
  "Real Estate",
  "Software / SaaS",
  "Health & Wellness",
  "Beauty & Fashion",
  "Travel & Hospitality",
  "Professional Services",
  "Construction / Home Services",
  "Automotive",
  "Entertainment / Events",
  "Nonprofit",
  "Other",
] as const;

export const AD_TYPES = [
  "Promotional Poster",
  "Product Advertisement",
  "Business Advertisement",
  "Social Media Advertisement",
  "Website Banner",
  "Sale Advertisement",
  "Service Advertisement",
] as const;

export const PLATFORMS = [
  "Instagram",
  "Facebook",
  "LinkedIn",
  "Website",
  "X (Twitter)",
  "Google Display",
  "Print / General",
] as const;

export const VISUAL_STYLES = [
  "Modern",
  "Minimalist",
  "Corporate",
  "Luxury",
  "Creative",
  "Professional",
  "Colorful",
] as const;

export const VISUAL_STYLE_META: Record<string, { description: string; gradient: string }> = {
  Modern: {
    description: "Clean geometry, confident type, crisp contrast.",
    gradient: "linear-gradient(135deg, #0f172a 0%, #1d4ed8 55%, #38bdf8 100%)",
  },
  Minimalist: {
    description: "Generous whitespace and quiet, focused hierarchy.",
    gradient: "linear-gradient(135deg, #f8fafc 0%, #e2e8f0 55%, #94a3b8 100%)",
  },
  Corporate: {
    description: "Structured, trustworthy and boardroom-ready.",
    gradient: "linear-gradient(135deg, #0c1e3e 0%, #1e3a8a 60%, #3b82f6 100%)",
  },
  Luxury: {
    description: "Deep tones, serif elegance and gold accents.",
    gradient: "linear-gradient(135deg, #0b0b10 0%, #2a2118 55%, #c9a96a 100%)",
  },
  Creative: {
    description: "Bold color blocking and expressive energy.",
    gradient: "linear-gradient(135deg, #312e81 0%, #db2777 55%, #fb923c 100%)",
  },
  Professional: {
    description: "Polished, clear and credibility-first.",
    gradient: "linear-gradient(135deg, #0f172a 0%, #155e75 55%, #22d3ee 100%)",
  },
  Colorful: {
    description: "Vibrant palettes built to stop the scroll.",
    gradient: "linear-gradient(135deg, #f97316 0%, #ec4899 50%, #8b5cf6 100%)",
  },
};

export const LANGUAGES = [
  "English",
  "Spanish",
  "French",
  "German",
  "Italian",
  "Portuguese",
  "Dutch",
  "Arabic",
  "Hindi",
  "Urdu",
  "Chinese",
  "Japanese",
  "Korean",
  "Turkish",
  "Russian",
] as const;

export const MARKETING_OBJECTIVES = [
  "Brand awareness",
  "Product promotion",
  "Lead generation",
  "Sales / conversions",
  "Event promotion",
  "Customer engagement",
  "Website traffic",
  "App installs",
] as const;

export type FormatPreset = {
  key: string;
  label: string;
  shortLabel: string;
  width: number;
  height: number;
  use: string;
};

export const AD_FORMATS: FormatPreset[] = [
  {
    key: "instagram_square",
    label: "Instagram Square",
    shortLabel: "Square",
    width: 1080,
    height: 1080,
    use: "Feed posts & carousels",
  },
  {
    key: "instagram_story",
    label: "Instagram Story",
    shortLabel: "Story",
    width: 1080,
    height: 1920,
    use: "Stories, Reels & TikTok",
  },
  {
    key: "facebook_post",
    label: "Facebook Post",
    shortLabel: "Facebook",
    width: 1200,
    height: 1200,
    use: "Facebook feed",
  },
  {
    key: "linkedin_post",
    label: "LinkedIn Post",
    shortLabel: "LinkedIn",
    width: 1200,
    height: 627,
    use: "LinkedIn feed & articles",
  },
  {
    key: "website_banner",
    label: "Website Banner",
    shortLabel: "Banner",
    width: 1920,
    height: 600,
    use: "Website hero or promo bar",
  },
];

export const CUSTOM_FORMAT_KEY = "custom";

export const LAYOUT_OPTIONS = [
  { value: "centered", label: "Centered", hint: "Classic poster with stacked, centered copy." },
  { value: "split_left", label: "Split Left", hint: "Copy on the left, product & visual on the right." },
  { value: "split_right", label: "Split Right", hint: "Product on the left, copy on the right." },
  { value: "bottom_band", label: "Bottom Band", hint: "Full-bleed visual with a solid copy panel." },
  { value: "minimal", label: "Minimal", hint: "Editorial text column with a clean product card." },
] as const;

export const LOGO_POSITIONS = [
  { value: "top-left", label: "Top left" },
  { value: "top-right", label: "Top right" },
  { value: "top-center", label: "Top center" },
  { value: "bottom-left", label: "Bottom left" },
  { value: "bottom-right", label: "Bottom right" },
  { value: "none", label: "Hide logo" },
] as const;

export const IMAGE_POSITIONS = [
  { value: "auto", label: "Auto (layout decides)" },
  { value: "left", label: "Left side" },
  { value: "right", label: "Right side" },
  { value: "none", label: "Hide product image" },
] as const;

export const BACKGROUND_MODES = [
  { value: "image", label: "AI background", hint: "Use the generated scene." },
  { value: "solid", label: "Solid color", hint: "Flat brand color." },
  { value: "gradient", label: "Gradient", hint: "Blend two brand colors." },
] as const;

export const FONT_FAMILIES = [
  { value: "sans", label: "Sans", hint: "Poppins — clean & modern" },
  { value: "display", label: "Display", hint: "Poppins ExtraBold — bold headlines" },
  { value: "serif", label: "Serif", hint: "DejaVu Serif — editorial" },
] as const;

export const SUGGESTED_BRAND_PALETTES: { name: string; colors: string[] }[] = [
  { name: "Midnight & Gold", colors: ["#0B1F3A", "#E0A45B"] },
  { name: "Ocean Blue", colors: ["#0F2A5C", "#2F9BD6"] },
  { name: "Forest & Cream", colors: ["#14352B", "#D9B382"] },
  { name: "Berry Pop", colors: ["#5B1E3F", "#F26D85"] },
  { name: "Slate & Coral", colors: ["#1F2937", "#FF7A59"] },
  { name: "Fresh Green", colors: ["#14532D", "#84CC16"] },
];

export const MAX_UPLOAD_BYTES = 12 * 1024 * 1024;
export const ACCEPTED_IMAGE_TYPES = ["image/png", "image/jpeg", "image/webp"];
export const MAX_UPLOAD_FILES = 10;
export const MIN_DIMENSION = 320;
export const MAX_DIMENSION = 4096;
export const MAX_PIXEL_AREA = 25_000_000;

export const HOW_IT_WORKS = [
  {
    step: "01",
    title: "Share your business",
    description:
      "Paste your website URL or enter your business details manually, and upload your logo or product photos if you have them.",
  },
  {
    step: "02",
    title: "AI understands your brand",
    description:
      "Our website analyzer and business agent extract your positioning, audience, services and brand colors — without inventing facts.",
  },
  {
    step: "03",
    title: "Strategy & copy are written",
    description:
      "A category-aware marketing strategist sets the direction, then a copywriter drafts distinct headline, description and CTA variations.",
  },
  {
    step: "04",
    title: "Ads are designed, refined & exported",
    description:
      "Original imagery is generated, composed with crisp typography by Pillow, and made fully editable with version history and PNG/JPG export.",
  },
];

export const CAPABILITIES = [
  {
    icon: "Globe",
    title: "Website intelligence",
    description:
      "Respectful crawling reads your pages, discovers your brand colors, logo and social links — behind SSRF and robots.txt safeguards.",
  },
  {
    icon: "BrainCircuit",
    title: "Category-aware strategy",
    description:
      "The strategist adapts messaging and visuals to your industry, whether you run a café, SaaS product, clinic or retail store.",
  },
  {
    icon: "PenLine",
    title: "Multiple copy variations",
    description:
      "Every generation writes distinct ad concepts with headline, supporting line, description, tagline, CTA, caption and hashtags.",
  },
  {
    icon: "Palette",
    title: "Original AI visuals",
    description:
      "Unique scene backgrounds are generated from your brand palette, then finished with crisp typography, logo and product composition.",
  },
  {
    icon: "LayoutTemplate",
    title: "Pixel-accurate formats",
    description:
      "Five ready-made formats for Instagram, Facebook, LinkedIn and websites — plus custom sizes from 320 to 4096 pixels.",
  },
  {
    icon: "History",
    title: "Full control & history",
    description:
      "Edit copy, colors, fonts, layout, logo and product placement. Every edit and regeneration keeps restorable versions of your work.",
  },
];
