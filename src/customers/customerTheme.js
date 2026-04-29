export const CUSTOMER_THEME_STORAGE_KEY = "mycroshop.customerTheme";

export const DEFAULT_CUSTOMER_THEME = {
  background_color: "#f3eceb",
  surface: "#f8f2f1",
  card: "#ffffff",
  primary: "#7b7370",
  primary_light: "#e9e4e2",
  primary_dark: "#2e2a28",
  primary_muted: "rgba(123,115,112,0.12)",
  button_color: "#7b7370",
  button_font_color: "#ffffff",
  text_primary: "#2e2a28",
  text_secondary: "#6b6462",
  text_tertiary: "#9a9290",
  border_default: "#e2dcda",
  border_accent: "rgba(123,115,112,0.32)",
};

const getThemeColor = (theme, key) => {
  const value = theme?.[key];
  if (typeof value !== "string") return DEFAULT_CUSTOMER_THEME[key];
  const trimmed = value.trim();
  return trimmed || DEFAULT_CUSTOMER_THEME[key];
};

const getFirstThemeColor = (theme, keys, fallback) => {
  for (const key of keys) {
    const value = theme?.[key];
    if (typeof value === "string" && value.trim()) {
      return value.trim();
    }
  }
  return fallback;
};

const hexToRgb = (value) => {
  const hex = value.replace("#", "").trim();
  const normalized =
    hex.length === 3
      ? hex
          .split("")
          .map((char) => `${char}${char}`)
          .join("")
      : hex;

  if (!/^[0-9a-fA-F]{6}$/.test(normalized)) return null;

  return {
    r: parseInt(normalized.slice(0, 2), 16),
    g: parseInt(normalized.slice(2, 4), 16),
    b: parseInt(normalized.slice(4, 6), 16),
  };
};

const parseRgbColor = (value) => {
  const match = value.match(/rgba?\(([^)]+)\)/i);
  if (!match) return null;

  const [r, g, b] = match[1]
    .split(",")
    .slice(0, 3)
    .map((part) => Number.parseFloat(part.trim()));

  if (![r, g, b].every(Number.isFinite)) return null;

  return {
    r: Math.min(255, Math.max(0, Math.round(r))),
    g: Math.min(255, Math.max(0, Math.round(g))),
    b: Math.min(255, Math.max(0, Math.round(b))),
  };
};

const toRgba = (value, alpha, fallback = DEFAULT_CUSTOMER_THEME.primary) => {
  const source = typeof value === "string" && value.trim() ? value.trim() : fallback;
  const rgb = source.startsWith("#") ? hexToRgb(source) : parseRgbColor(source);
  const fallbackRgb = fallback.startsWith("#") ? hexToRgb(fallback) : parseRgbColor(fallback);
  const color = rgb || fallbackRgb || { r: 123, g: 115, b: 112 };

  return `rgba(${color.r}, ${color.g}, ${color.b}, ${alpha})`;
};

export const buildCustomerThemeStyle = (selectedTheme) => {
  const theme = Object.keys(DEFAULT_CUSTOMER_THEME).reduce((acc, key) => {
    acc[key] = getThemeColor(selectedTheme, key);
    return acc;
  }, {});
  const secondary = getFirstThemeColor(
    selectedTheme,
    ["secondary", "secondary_color", "accent", "accent_color"],
    theme.button_color || theme.primary_light || theme.primary
  );

  return {
    "--customer-home-background": theme.background_color,
    "--customer-home-surface": theme.surface,
    "--customer-home-card": theme.card,
    "--customer-home-primary": theme.primary,
    "--customer-home-primary-40": toRgba(theme.primary, 0.4),
    "--customer-home-primary-20": toRgba(theme.primary, 0.2),
    "--customer-home-primary-10": toRgba(theme.primary, 0.1),
    "--customer-home-primary-light": theme.primary_light,
    "--customer-home-primary-dark": theme.primary_dark,
    "--customer-home-primary-muted": theme.primary_muted,
    "--customer-home-secondary": secondary,
    "--customer-home-secondary-30": toRgba(secondary, 0.3, theme.primary),
    "--customer-home-secondary-15": toRgba(secondary, 0.15, theme.primary),
    "--customer-home-button": theme.button_color,
    "--customer-home-button-text": theme.button_font_color,
    "--customer-home-text-primary": theme.text_primary,
    "--customer-home-text-secondary": theme.text_secondary,
    "--customer-home-text-tertiary": theme.text_tertiary,
    "--customer-home-border": theme.border_default,
    "--customer-home-border-accent": theme.border_accent,
  };
};

export const readStoredCustomerTheme = () => {
  if (typeof window === "undefined") return null;
  try {
    const raw = localStorage.getItem(CUSTOMER_THEME_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === "object" ? parsed : null;
  } catch {
    return null;
  }
};

export const writeStoredCustomerTheme = (theme) => {
  if (typeof window === "undefined" || !theme || typeof theme !== "object") return;
  try {
    localStorage.setItem(CUSTOMER_THEME_STORAGE_KEY, JSON.stringify(theme));
  } catch {
    // Ignore storage errors
  }
};
