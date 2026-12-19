"""Shared enums/options used by both the API and the frontend."""

AD_TYPES = [
    "Promotional Poster",
    "Product Advertisement",
    "Business Advertisement",
    "Social Media Advertisement",
    "Website Banner",
    "Sale Advertisement",
    "Service Advertisement",
]

PLATFORMS = [
    "Instagram",
    "Facebook",
    "LinkedIn",
    "Website",
    "X (Twitter)",
    "Google Display",
    "Print / General",
]

VISUAL_STYLES = [
    "Modern",
    "Minimalist",
    "Corporate",
    "Luxury",
    "Creative",
    "Professional",
    "Colorful",
]

LAYOUTS = ["centered", "split_left", "split_right", "bottom_band", "minimal"]

LOGO_POSITIONS = ["top-left", "top-right", "top-center", "bottom-left", "bottom-right", "none"]

IMAGE_POSITIONS = ["auto", "left", "right", "none"]

BACKGROUND_MODES = ["image", "solid", "gradient"]

FONT_FAMILIES = ["sans", "serif", "display"]

LANGUAGES = [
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
]

AD_FORMATS = [
    {"key": "instagram_square", "label": "Instagram Square", "width": 1080, "height": 1080},
    {"key": "instagram_story", "label": "Instagram Story", "width": 1080, "height": 1920},
    {"key": "facebook_post", "label": "Facebook Post", "width": 1200, "height": 1200},
    {"key": "linkedin_post", "label": "LinkedIn Post", "width": 1200, "height": 627},
    {"key": "website_banner", "label": "Website Banner", "width": 1920, "height": 600},
]

BUSINESS_CATEGORIES = [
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
]

MARKETING_OBJECTIVES = [
    "Brand awareness",
    "Product promotion",
    "Lead generation",
    "Sales / conversions",
    "Event promotion",
    "Customer engagement",
    "Website traffic",
    "App installs",
]
