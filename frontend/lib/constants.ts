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
    description: "Clean shapes, bold type and strong contrast.",
    gradient: "linear-gradient(135deg, #0f172a 0%, #1d4ed8 55%, #38bdf8 100%)",
  },
  Minimalist: {
    description: "Plenty of open space and one clear focal point.",
    gradient: "linear-gradient(135deg, #f8fafc 0%, #e2e8f0 55%, #94a3b8 100%)",
  },
  Corporate: {
    description: "Organized and polished, with a trustworthy feel.",
    gradient: "linear-gradient(135deg, #0c1e3e 0%, #1e3a8a 60%, #3b82f6 100%)",
  },
  Luxury: {
    description: "Dark tones, elegant serif type and gold details.",
    gradient: "linear-gradient(135deg, #0b0b10 0%, #2a2118 55%, #c9a96a 100%)",
  },
  Creative: {
    description: "Big blocks of color and a playful, energetic feel.",
    gradient: "linear-gradient(135deg, #312e81 0%, #db2777 55%, #fb923c 100%)",
  },
  Professional: {
    description: "Sharp, clear and focused on earning trust.",
    gradient: "linear-gradient(135deg, #0f172a 0%, #155e75 55%, #22d3ee 100%)",
  },
  Colorful: {
    description: "Bright colors that stand out in a busy feed.",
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
    use: "Feed posts and carousels",
  },
  {
    key: "instagram_story",
    label: "Instagram Story",
    shortLabel: "Story",
    width: 1080,
    height: 1920,
    use: "Stories, Reels and TikTok",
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
    use: "LinkedIn feed and articles",
  },
  {
    key: "website_banner",
    label: "Website Banner",
    shortLabel: "Banner",
    width: 1920,
    height: 600,
    use: "Your website hero or promo bar",
  },
];

export const CUSTOM_FORMAT_KEY = "custom";

export const LAYOUT_OPTIONS = [
  { value: "centered", label: "Centered", hint: "Classic poster with stacked, centered text." },
  { value: "split_left", label: "Split Left", hint: "Text on the left, product and visual on the right." },
  { value: "split_right", label: "Split Right", hint: "Product on the left, text on the right." },
  { value: "bottom_band", label: "Bottom Band", hint: "Full-bleed visual with a solid panel for text." },
  { value: "minimal", label: "Minimal", hint: "Simple text column with a clean product card." },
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
  { value: "image", label: "AI background", hint: "Use the generated image." },
  { value: "solid", label: "Solid color", hint: "One flat brand color." },
  { value: "gradient", label: "Gradient", hint: "Blend two brand colors." },
] as const;

export const FONT_FAMILIES = [
  { value: "sans", label: "Sans", hint: "Poppins for a clean, modern look" },
  { value: "display", label: "Display", hint: "Poppins ExtraBold for bold headlines" },
  { value: "serif", label: "Serif", hint: "DejaVu Serif for an editorial feel" },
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
    title: "Tell us about your business",
    description:
      "Paste your website link or enter your details yourself. Add your logo or product photos if you have them.",
  },
  {
    step: "02",
    title: "We learn what you do",
    description:
      "We read your website and pull out your services, audience and brand colors. If something isn't clear, we leave it out.",
  },
  {
    step: "03",
    title: "You get a plan and real copy",
    description:
      "Your plan sets the direction, then you get a few options for the headline, description and call to action, all written for your business.",
  },
  {
    step: "04",
    title: "Your ads are built and saved",
    description:
      "We create the visuals, lay out the text and images, and let you edit any detail. Every change is saved as a version, and you can download PNG or JPG.",
  },
];

export const CAPABILITIES = [
  {
    icon: "Globe",
    title: "We read your website carefully",
    description:
      "Our reader checks your public pages for your services, logo, brand colors and social links. It respects robots.txt and blocks private network addresses.",
  },
  {
    icon: "BrainCircuit",
    title: "A plan made for your industry",
    description:
      "A café and a software company shouldn't get the same pitch. The plan changes to fit how your industry talks to customers.",
  },
  {
    icon: "PenLine",
    title: "A few copy options to pick from",
    description:
      "Each run gives you a few ad options, each with a headline, supporting line, description, tagline, call to action, caption and hashtags.",
  },
  {
    icon: "Palette",
    title: "Original visuals",
    description:
      "Every ad gets its own generated background based on your brand colors, laid out with your copy, logo and product photos.",
  },
  {
    icon: "LayoutTemplate",
    title: "Sizes for the places people look",
    description:
      "Choose from five ready-made sizes for Instagram, Facebook, LinkedIn and websites, or enter your own from 320 to 4096 pixels.",
  },
  {
    icon: "History",
    title: "You stay in control",
    description:
      "Change the copy, colors, fonts, layout, logo or product placement. Every edit and new background is saved as a version you can go back to.",
  },
];
