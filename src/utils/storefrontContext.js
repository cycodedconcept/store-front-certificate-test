const STOREFRONT_STORE_KEY = "storeView";
const STOREFRONT_TENANT_KEY = "mycroshop.storeTenantId";
const DEFAULT_STORE_SLUG = "stride";
const DEFAULT_TENANT_ID = "21";

const normalizeValue = (value) => {
  if (value === null || value === undefined) return "";
  const normalized = String(value).trim();
  return normalized;
};

const getFirstDefinedValue = (values) =>
  values.map(normalizeValue).find(Boolean) || "";

const readJsonFromStorage = (key) => {
  if (typeof window === "undefined") return null;

  try {
    return JSON.parse(localStorage.getItem(key) || "null");
  } catch {
    return null;
  }
};

const readFromStorage = (key) => {
  if (typeof window === "undefined") return "";

  try {
    return normalizeValue(localStorage.getItem(key));
  } catch {
    return "";
  }
};

const writeToStorage = (key, value) => {
  if (typeof window === "undefined") return;

  const normalized = normalizeValue(value);
  if (!normalized) return;

  try {
    localStorage.setItem(key, normalized);
  } catch {
    // Ignore storage errors
  }
};

export const persistStorefrontContext = ({ storeData, storeSlug, tenantId } = {}) => {
  const resolvedStoreSlug = getFirstDefinedValue([
    storeSlug,
    storeData?.username,
    storeData?.store_slug,
    storeData?.slug,
  ]);
  const resolvedTenantId = getFirstDefinedValue([
    tenantId,
    storeData?.tenant_id,
    storeData?.tenantId,
  ]);

  writeToStorage(STOREFRONT_STORE_KEY, resolvedStoreSlug);
  writeToStorage(STOREFRONT_TENANT_KEY, resolvedTenantId);
};

export const resolveStorefrontContext = ({ search = "", storeData } = {}) => {
  const params = new URLSearchParams(search);
  const storedUser = readJsonFromStorage("user");

  const tenantId = getFirstDefinedValue([
    params.get("tenant_id"),
    params.get("tenantId"),
    readFromStorage(STOREFRONT_TENANT_KEY),
    storeData?.tenant_id,
    storeData?.tenantId,
    storedUser?.tenantId,
    storedUser?.tenant_id,
    DEFAULT_TENANT_ID,
  ]);

  const storeSlug = getFirstDefinedValue([
    params.get("store"),
    params.get("store_slug"),
    params.get("slug"),
    params.get("username"),
    readFromStorage(STOREFRONT_STORE_KEY),
    storeData?.username,
    storeData?.store_slug,
    storeData?.slug,
    DEFAULT_STORE_SLUG,
  ]);

  return {
    tenantId,
    storeSlug,
  };
};

