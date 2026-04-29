import React, { useEffect, useMemo, useState } from "react";
import { FiClock, FiImage, FiSearch, FiShoppingBag } from "react-icons/fi";
import { useDispatch, useSelector } from "react-redux";
import { useLocation, useNavigate } from "react-router-dom";
import Button from "../../components/ui/Button";
import BasketIcon from "../../components/ui/BasketIcon";
import storeAvatar from "../../assets/logo.jpg";
import styles from "../../styles.module.css";
import { getCollections, getOnlineEcommerceStore } from "../../slice/customerFacingSlice";
import {
  buildCustomerThemeStyle,
  readStoredCustomerTheme,
  writeStoredCustomerTheme,
} from "../customerTheme";
import { resolveStorefrontContext } from "../../utils/storefrontContext";
import { getImageSrc } from "../../utils/getImageSrc";

const CART_KEY = "mycroshop.cart";
const CUSTOMER_LOGO_STORAGE_KEY = "mycroshop.customerProfileLogo";
const FOOTER_DESCRIPTION_WORD_LIMIT = 30;
const EMPTY_ARRAY = [];

const normalizeValue = (value) => (value ?? "").toString().trim();

const normalizeLabel = (value) => normalizeValue(value).toLowerCase();

const toTitleCase = (value) =>
  normalizeValue(value).replace(/\w\S*/g, (word) => `${word.charAt(0).toUpperCase()}${word.slice(1)}`);

const readStoredCustomerLogo = () => {
  if (typeof window === "undefined") return "";
  try {
    return localStorage.getItem(CUSTOMER_LOGO_STORAGE_KEY) || "";
  } catch {
    return "";
  }
};

const readCartCount = () => {
  if (typeof window === "undefined") return 0;
  try {
    const raw = localStorage.getItem(CART_KEY);
    if (!raw) return 0;
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.length : 0;
  } catch {
    return 0;
  }
};

const buildStorefrontSearch = ({ tenantId, storeSlug }) => {
  const params = new URLSearchParams();

  if (normalizeValue(tenantId)) {
    params.set("tenant_id", normalizeValue(tenantId));
  }

  if (normalizeValue(storeSlug)) {
    params.set("store", normalizeValue(storeSlug));
  }

  const serialized = params.toString();
  return serialized ? `?${serialized}` : "";
};

const getCollectionsFromPayload = (payload) =>
  Array.isArray(payload?.data?.collections) ? payload.data.collections : EMPTY_ARRAY;

const getErrorMessage = (value, fallbackMessage) => {
  if (typeof value === "string" && value.trim()) return value.trim();
  if (typeof value?.message === "string" && value.message.trim()) return value.message.trim();
  if (typeof value?.error === "string" && value.error.trim()) return value.error.trim();
  if (Array.isArray(value?.errors) && value.errors.length) {
    return value.errors
      .map((entry) => (typeof entry === "string" ? entry : entry?.message))
      .filter(Boolean)
      .join(" ");
  }
  return fallbackMessage;
};

const sortCollections = (collections) =>
  [...(Array.isArray(collections) ? collections : EMPTY_ARRAY)].sort((left, right) => {
    const pinnedDelta = Number(Boolean(right?.is_pinned)) - Number(Boolean(left?.is_pinned));
    if (pinnedDelta !== 0) return pinnedDelta;

    const orderDelta = Number(left?.sort_order ?? 0) - Number(right?.sort_order ?? 0);
    if (orderDelta !== 0) return orderDelta;

    return normalizeValue(left?.collection_name).localeCompare(normalizeValue(right?.collection_name));
  });

const getCollectionTypeLabel = (type) =>
  normalizeLabel(type) === "service" ? "Services" : "Products";

const getCollectionCountLabel = (count) =>
  `${count} collection${count === 1 ? "" : "s"}`;

const getCollectionFooterLabel = (collection) => {
  const count = Number(collection?.item_count) || 0;
  const itemType = normalizeLabel(collection?.collection_type) === "service" ? "service" : "product";
  return `${count} ${count === 1 ? itemType : `${itemType}s`}`;
};

const buildCollectionDescription = (collection) => {
  const previewNames = (Array.isArray(collection?.preview_items) ? collection.preview_items : EMPTY_ARRAY)
    .map((item) => normalizeValue(item?.name))
    .filter(Boolean);

  if (previewNames.length) {
    const previewLabel = previewNames.slice(0, 3).join(", ");
    return `Featuring ${previewLabel}${Number(collection?.item_count) > previewNames.length ? ", and more" : ""}.`;
  }

  return normalizeLabel(collection?.collection_type) === "service"
    ? "Book curated services gathered into one easy-to-browse collection."
    : "Browse curated products gathered into one easy-to-browse collection.";
};

const getCollectionPreviewTiles = (collection, serviceFallbackImage = "", serviceFallbackAlt = "") => {
  const previewItems = Array.isArray(collection?.preview_items) ? collection.preview_items : EMPTY_ARRAY;
  const normalizedItems = previewItems
    .slice(0, 3)
    .map((item, index) => ({
      id: item?.id || `preview-${index}`,
      alt: normalizeValue(item?.name) || "Collection preview",
      image: getImageSrc(item?.image_url || ""),
    }))
    .filter((item) => item.image);

  if (normalizedItems.length) {
    return normalizedItems;
  }

  if (normalizeLabel(collection?.collection_type) === "service" && normalizeValue(serviceFallbackImage)) {
    return [
      {
        id: `service-fallback-${collection?.id || "collection"}`,
        alt: normalizeValue(serviceFallbackAlt) || "Store logo",
        image: getImageSrc(serviceFallbackImage),
      },
    ];
  }

  return EMPTY_ARRAY;
};

const filterCollectionByQuery = (collection, query) => {
  const normalizedQuery = normalizeLabel(query);
  if (!normalizedQuery) return true;

  const searchableText = [
    collection?.collection_name,
    collection?.collection_type,
    ...(Array.isArray(collection?.preview_items) ? collection.preview_items : EMPTY_ARRAY).map(
      (item) => item?.name
    ),
  ]
    .filter(Boolean)
    .join(" ")
    .toLowerCase();

  return searchableText.includes(normalizedQuery);
};

const formatPlatformLabel = (platform) => {
  if (!platform) return "Social";
  return platform
    .toString()
    .replace(/[_-]+/g, " ")
    .replace(/\b\w/g, (match) => match.toUpperCase());
};

const getSocialIcon = (platform) => {
  const key = platform?.toString().toLowerCase?.() || "";
  if (key === "x" || key === "twitter") {
    return (
      <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
        <path d="M18.9 3.5h2.6l-6 6.9 6.6 10.1h-5.1l-4-5.7-4.8 5.7H5l6.5-7.5L4.9 3.5H10l3.7 5.1 5.2-5.1z" />
      </svg>
    );
  }
  if (key === "facebook") {
    return (
      <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
        <path d="M13.5 9H16V6h-2.5C11.6 6 10 7.6 10 9.5V11H8v3h2v6h3v-6h2.3l.7-3H13V9.5c0-.3.2-.5.5-.5z" />
      </svg>
    );
  }
  if (key === "whatsapp") {
    return (
      <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
        <path d="M20.52 3.49A11.86 11.86 0 0 0 12.01 0C5.4 0 .03 5.37.03 11.98c0 2.11.55 4.17 1.6 5.99L0 24l6.2-1.62a11.93 11.93 0 0 0 5.8 1.48h.01c6.6 0 11.98-5.37 11.98-11.98 0-3.2-1.25-6.21-3.47-8.39zM12 21.3h-.01a9.37 9.37 0 0 1-4.78-1.32l-.34-.2-3.68.96.98-3.58-.22-.37a9.33 9.33 0 0 1-1.44-5.02c0-5.14 4.19-9.33 9.34-9.33a9.28 9.28 0 0 1 6.6 2.74 9.28 9.28 0 0 1 2.73 6.59c0 5.14-4.19 9.33-9.33 9.33zm5.1-6.96c-.28-.14-1.64-.81-1.89-.9-.25-.09-.43-.14-.62.14-.19.28-.72.9-.88 1.08-.16.18-.32.2-.6.06-.28-.14-1.2-.44-2.29-1.41-.84-.75-1.4-1.67-1.56-1.95-.16-.28-.02-.44.12-.58.13-.13.28-.32.42-.48.14-.16.19-.28.28-.47.09-.19.05-.36-.02-.5-.07-.14-.62-1.5-.85-2.05-.23-.55-.47-.48-.65-.48h-.56c-.19 0-.5.07-.76.36-.26.28-1 1-1 2.3 0 1.3 1.02 2.56 1.16 2.74.14.19 2.01 3.06 4.87 4.3.68.29 1.2.46 1.61.59.68.22 1.29.19 1.78.11.54-.08 1.64-.68 1.87-1.35.23-.67.23-1.24.16-1.35-.07-.11-.26-.18-.54-.32z" />
      </svg>
    );
  }
  if (key === "linkedin") {
    return (
      <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
        <path d="M6.5 9H3.8v11h2.7V9zM5.1 4.2a1.6 1.6 0 1 0 0 3.2 1.6 1.6 0 0 0 0-3.2zM20.5 13.3c0-2.5-1.6-4.4-4-4.4-1.3 0-2.1.7-2.5 1.4V9h-2.6v11h2.6v-6c0-1.6.6-2.6 2-2.6 1.1 0 1.7.8 1.7 2.6v6h2.8v-6.7z" />
      </svg>
    );
  }
  if (key === "instagram") {
    return (
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" aria-hidden="true">
        <rect x="4" y="4" width="16" height="16" rx="5" strokeWidth="2" />
        <circle cx="12" cy="12" r="3.5" strokeWidth="2" />
        <circle cx="17" cy="7" r="1" fill="currentColor" stroke="none" />
      </svg>
    );
  }
  return (
    <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor">
      <path
        d="M10 13a5 5 0 0 1 0-7l2-2a5 5 0 0 1 7 7l-2 2"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M14 11a5 5 0 0 1 0 7l-2 2a5 5 0 0 1-7-7l2-2"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
};

const normalizeCustomerSocialLinks = (links) => {
  const parsedLinks = (() => {
    if (typeof links !== "string") return links;
    const trimmed = links.trim();
    if (!trimmed) return [];
    try {
      return JSON.parse(trimmed);
    } catch {
      return trimmed;
    }
  })();
  const entries = Array.isArray(parsedLinks) ? parsedLinks : parsedLinks ? [parsedLinks] : [];

  return entries.flatMap((entry, index) => {
    if (typeof entry === "string") {
      const trimmed = entry.trim();
      if (!trimmed) return [];
      return [
        {
          id: `social-${index}`,
          platform: "social",
          label: "Social",
          url: trimmed,
        },
      ];
    }

    if (!entry || typeof entry !== "object") return [];

    if (
      "url" in entry ||
      "link" in entry ||
      "href" in entry ||
      "platform" in entry ||
      "type" in entry ||
      "name" in entry
    ) {
      const url = entry.url || entry.link || entry.href || entry.value;
      if (typeof url !== "string" || !url.trim()) return [];
      const platform = entry.platform || entry.type || entry.name || "social";
      return [
        {
          id: `${platform}-${index}`,
          platform,
          label: entry.label || formatPlatformLabel(platform),
          url: url.trim(),
        },
      ];
    }

    return Object.entries(entry)
      .filter(([, value]) => typeof value === "string" && value.trim())
      .map(([platform, url]) => ({
        id: `${platform}-${index}`,
        platform,
        label: formatPlatformLabel(platform),
        url,
      }));
  });
};

const resolveStoreSocialLinks = (storeData) => {
  if (!storeData || storeData.show_social_icons === false) return [];

  const socialLinks = normalizeCustomerSocialLinks(storeData.social_links);
  const directLinks = normalizeCustomerSocialLinks({
    facebook: storeData.facebook_url || storeData.facebook,
    instagram: storeData.instagram_url || storeData.instagram,
    twitter: storeData.twitter_url || storeData.x_url || storeData.x,
    linkedin: storeData.linkedin_url || storeData.linkedin,
    tiktok: storeData.tiktok_url || storeData.tiktok,
    whatsapp: storeData.whatsapp_url || storeData.whatsapp,
    website: storeData.website_url || storeData.website,
  });

  const seen = new Set();
  return [...socialLinks, ...directLinks].filter((link) => {
    const key = `${link.platform}:${link.url}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
};

const formatAddressValue = (value) => {
  if (typeof value === "string") return value.trim();
  if (!value || typeof value !== "object") return "";

  return [
    value.address,
    value.address1,
    value.address_1,
    value.street,
    value.street_address,
    value.city,
    value.state,
    value.country,
  ]
    .filter((item) => typeof item === "string" && item.trim())
    .map((item) => item.trim())
    .join(", ");
};

const resolveStoreFooterAddresses = (storeData) => {
  const rawLocations = [
    storeData?.locations,
    storeData?.store_locations,
    storeData?.addresses,
    storeData?.store_addresses,
  ].find((value) => Array.isArray(value) && value.length);

  if (rawLocations) {
    return rawLocations
      .map(formatAddressValue)
      .filter(Boolean)
      .slice(0, 2);
  }

  const primaryAddress =
    formatAddressValue(storeData?.address) ||
    formatAddressValue(storeData?.store_address) ||
    formatAddressValue({
      street_address: storeData?.street_address,
      city: storeData?.city,
      state: storeData?.state,
      country: storeData?.country,
    });

  return primaryAddress ? [primaryAddress] : [];
};

const resolveStoreFooterHours = (storeData) => {
  const rawHours =
    storeData?.store_hours ||
    storeData?.business_hours ||
    storeData?.opening_hours ||
    storeData?.hours;

  if (typeof rawHours === "string" && rawHours.trim()) {
    return rawHours
      .split(/\n|,/)
      .map((item) => item.trim())
      .filter(Boolean)
      .slice(0, 3);
  }

  if (Array.isArray(rawHours)) {
    return rawHours
      .map((item) => {
        if (typeof item === "string") return item;
        if (!item || typeof item !== "object") return "";
        const day = item.day || item.days || item.label;
        const time = item.time || item.hours || item.value;
        return [day, time].filter(Boolean).join(": ");
      })
      .filter(Boolean)
      .slice(0, 3);
  }

  if (rawHours && typeof rawHours === "object") {
    return Object.entries(rawHours)
      .map(([day, value]) => {
        if (typeof value === "string") return `${formatPlatformLabel(day)}: ${value}`;
        if (!value || typeof value !== "object") return "";
        const from = value.open || value.from || value.start;
        const to = value.close || value.to || value.end;
        return [formatPlatformLabel(day), [from, to].filter(Boolean).join(" - ")]
          .filter(Boolean)
          .join(": ");
      })
      .filter(Boolean)
      .slice(0, 3);
  }

  return ["Mon - Sat: 9am - 8pm", "Sunday: 12pm - 6pm"];
};

const truncateWords = (value, maxWords) => {
  if (typeof value !== "string") return "";

  const words = value.trim().split(/\s+/).filter(Boolean);
  if (words.length <= maxWords) return words.join(" ");

  return `${words.slice(0, maxWords).join(" ")}...`;
};

const CustomerStoreFooter = ({
  storeName,
  storeDescription,
  socialLinks,
  addresses,
  hours,
  showProducts,
  showServices,
  onShopAll,
  onCollections,
  onServices,
  onViewCart,
}) => {
  const rawFooterDescription =
    (typeof storeDescription === "string" && storeDescription.trim()) ||
    "Premium products and services, delivered with care.";
  const footerDescription = truncateWords(rawFooterDescription, FOOTER_DESCRIPTION_WORD_LIMIT);
  const primaryAddress = addresses[0] || "Available online";
  const quickLinks = [
    showProducts ? { label: "Shop All", onClick: onShopAll } : null,
    showProducts ? { label: "New Arrivals", onClick: onShopAll } : null,
    showProducts ? { label: "Sale", onClick: onShopAll } : null,
    { label: "Collections", onClick: onCollections } ,
    showServices ? { label: "Book Services", onClick: onServices } : null,
    { label: "Cart", onClick: onViewCart },
  ].filter(Boolean);

  return (
    <footer className={styles.customerHomeFooter}>
      <div className={styles.customerHomeFooterMain}>
        <section className={styles.customerHomeFooterBrand}>
          <h2 className={styles.customerHomeFooterLogo}>{storeName}</h2>
          <p className={styles.customerHomeFooterText}>{footerDescription}</p>

          <div className={styles.customerHomeFooterMobileAddress}>
            <span className={styles.customerHomeFooterPin} aria-hidden="true">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor">
                <path
                  d="M12 21s7-5.2 7-12a7 7 0 1 0-14 0c0 6.8 7 12 7 12z"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
                <circle cx="12" cy="9" r="2.5" strokeWidth="2" />
              </svg>
            </span>
            <span>{primaryAddress}</span>
          </div>

          {socialLinks.length ? (
            <div className={styles.customerHomeFooterSocialBlock}>
              <span className={styles.customerHomeFooterMobileLabel}>Follow Us</span>
              <div className={styles.customerHomeFooterSocials}>
                {socialLinks.map((link) => (
                  <a
                    className={styles.customerHomeFooterSocial}
                    key={link.id}
                    href={link.url}
                    target="_blank"
                    rel="noreferrer"
                    aria-label={link.label}
                  >
                    {getSocialIcon(link.platform)}
                  </a>
                ))}
              </div>
            </div>
          ) : null}
        </section>

        {quickLinks.length ? (
          <section className={styles.customerHomeFooterLinks}>
            <h3 className={styles.customerHomeFooterHeading}>Quick Links</h3>
            <div className={styles.customerHomeFooterLinkList}>
              {quickLinks.map((link) => (
                <Button
                  className={styles.customerHomeFooterLink}
                  key={link.label}
                  type="button"
                  onClick={link.onClick}
                  unstyled
                >
                  {link.label}
                </Button>
              ))}
            </div>
          </section>
        ) : null}

        <section className={styles.customerHomeFooterContact}>
          <h3 className={styles.customerHomeFooterHeading}>Find Us</h3>
          <div className={styles.customerHomeFooterAddressList}>
            {addresses.length ? (
              addresses.map((address) => (
                <div className={styles.customerHomeFooterAddress} key={address}>
                  <span className={styles.customerHomeFooterPin} aria-hidden="true">
                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor">
                      <path
                        d="M12 21s7-5.2 7-12a7 7 0 1 0-14 0c0 6.8 7 12 7 12z"
                        strokeWidth="2"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      />
                      <circle cx="12" cy="9" r="2.5" strokeWidth="2" />
                    </svg>
                  </span>
                  <span>{address}</span>
                </div>
              ))
            ) : (
              <p className={styles.customerHomeFooterText}>Available online</p>
            )}
          </div>

          {hours.length ? (
            <div className={styles.customerHomeFooterHours}>
              <h3 className={styles.customerHomeFooterHeading}>Store Hours</h3>
              {hours.map((line) => (
                <p key={line}>{line}</p>
              ))}
            </div>
          ) : null}
        </section>
      </div>

      <div className={styles.customerHomeFooterBottom}>
        <span>
          &copy; {new Date().getFullYear()} {storeName} · Powered by MycroShop
        </span>
        <div className={styles.customerHomeFooterLegal}>
          <span>Privacy Policy</span>
          <span>Terms of Service</span>
          <span>Returns</span>
        </div>
      </div>
    </footer>
  );
};

const CollectionsPage = () => {
  const dispatch = useDispatch();
  const navigate = useNavigate();
  const location = useLocation();
  const token = typeof window === "undefined" ? null : localStorage.getItem("token");
  const { content, loading, error } = useSelector((state) => state.customer);
  const storeData = content?.data?.store;
  const toggles = content?.data?.toggles ?? {};
  const showProducts = toggles?.show_products !== false;
  const showServices = toggles?.show_services !== false;
  const storedTheme = useMemo(() => readStoredCustomerTheme(), []);
  const storedCustomerLogo = useMemo(() => readStoredCustomerLogo(), []);
  const [cartCount] = useState(() => readCartCount());
  const [searchTerm, setSearchTerm] = useState("");
  const [activeType, setActiveType] = useState("all");
  const [productCollections, setProductCollections] = useState(EMPTY_ARRAY);
  const [serviceCollections, setServiceCollections] = useState(EMPTY_ARRAY);
  const [collectionsReadyKey, setCollectionsReadyKey] = useState("");
  const [collectionsError, setCollectionsError] = useState("");

  const { tenantId: resolvedTenantId, storeSlug: resolvedStoreSlug } = useMemo(
    () => resolveStorefrontContext({ search: location.search, storeData }),
    [location.search, storeData]
  );

  const storefrontSearch = useMemo(
    () => buildStorefrontSearch({ tenantId: resolvedTenantId, storeSlug: resolvedStoreSlug }),
    [resolvedStoreSlug, resolvedTenantId]
  );
  const collectionContextKey =
    resolvedTenantId && resolvedStoreSlug ? `${resolvedTenantId}:${resolvedStoreSlug}` : "";

  useEffect(() => {
    if (!resolvedTenantId || !resolvedStoreSlug) return;

    dispatch(
      getOnlineEcommerceStore({
        token,
        tenant_id: resolvedTenantId,
        store: resolvedStoreSlug,
      })
    );
  }, [dispatch, resolvedStoreSlug, resolvedTenantId, token]);

  useEffect(() => {
    writeStoredCustomerTheme(storeData?.selected_theme);
  }, [storeData?.selected_theme]);

  useEffect(() => {
    if (!storeData?.profile_logo_url || typeof window === "undefined") return;
    try {
      localStorage.setItem(CUSTOMER_LOGO_STORAGE_KEY, storeData.profile_logo_url);
    } catch {
      // Ignore storage errors
    }
  }, [storeData?.profile_logo_url]);

  useEffect(() => {
    if (!resolvedTenantId || !resolvedStoreSlug) return;

    let isCancelled = false;

    Promise.allSettled([
      dispatch(
        getCollections({
          tenant_id: resolvedTenantId,
          type: "product",
          token,
          store: resolvedStoreSlug,
        })
      ).unwrap(),
      dispatch(
        getCollections({
          tenant_id: resolvedTenantId,
          type: "service",
          token,
          store: resolvedStoreSlug,
        })
      ).unwrap(),
    ])
      .then((results) => {
        if (isCancelled) return;

        const [productResult, serviceResult] = results;
        const nextProductCollections =
          productResult.status === "fulfilled"
            ? sortCollections(getCollectionsFromPayload(productResult.value))
            : EMPTY_ARRAY;
        const nextServiceCollections =
          serviceResult.status === "fulfilled"
            ? sortCollections(getCollectionsFromPayload(serviceResult.value))
            : EMPTY_ARRAY;
        const nextErrors = [];

        if (productResult.status === "rejected") {
          nextErrors.push(
            getErrorMessage(productResult.reason, "Unable to load product collections.")
          );
        }

        if (serviceResult.status === "rejected") {
          nextErrors.push(
            getErrorMessage(serviceResult.reason, "Unable to load service collections.")
          );
        }

        setProductCollections(nextProductCollections);
        setServiceCollections(nextServiceCollections);
        setCollectionsError(nextErrors.join(" "));
        setCollectionsReadyKey(collectionContextKey);
      })
      .catch(() => {
        if (isCancelled) return;
        setProductCollections(EMPTY_ARRAY);
        setServiceCollections(EMPTY_ARRAY);
        setCollectionsError("Unable to load collections right now.");
        setCollectionsReadyKey(collectionContextKey);
      });

    return () => {
      isCancelled = true;
    };
  }, [collectionContextKey, dispatch, resolvedStoreSlug, resolvedTenantId, token]);

  const storeName = storeData?.store_name || "Awesome Store";
  const storeLogo = storeData?.profile_logo_url || storedCustomerLogo || storeAvatar;
  const storeDescription = storeData?.store_description;
  const customerThemeStyle = useMemo(
    () => buildCustomerThemeStyle(storeData?.selected_theme || storedTheme),
    [storeData?.selected_theme, storedTheme]
  );
  const normalizedSocialLinks = useMemo(
    () => resolveStoreSocialLinks(storeData),
    [storeData]
  );
  const footerAddresses = useMemo(
    () => resolveStoreFooterAddresses(storeData),
    [storeData]
  );
  const footerHours = useMemo(
    () => resolveStoreFooterHours(storeData),
    [storeData]
  );

  const resolvedActiveType = useMemo(() => {
    if (activeType === "product" && !showProducts) {
      return showServices ? "service" : "all";
    }

    if (activeType === "service" && !showServices) {
      return showProducts ? "product" : "all";
    }

    return activeType;
  }, [activeType, showProducts, showServices]);

  const collectionsLoading =
    Boolean(collectionContextKey) && collectionsReadyKey !== collectionContextKey;
  const currentCollectionsError =
    collectionsReadyKey === collectionContextKey ? collectionsError : "";

  const visibleProductCollections = useMemo(
    () =>
      showProducts && collectionsReadyKey === collectionContextKey ? productCollections : EMPTY_ARRAY,
    [collectionContextKey, collectionsReadyKey, productCollections, showProducts]
  );

  const visibleServiceCollections = useMemo(
    () =>
      showServices && collectionsReadyKey === collectionContextKey ? serviceCollections : EMPTY_ARRAY,
    [collectionContextKey, collectionsReadyKey, serviceCollections, showServices]
  );

  const totalCollectionCount = visibleProductCollections.length + visibleServiceCollections.length;

  const sourceCollections = useMemo(() => {
    if (resolvedActiveType === "product") return visibleProductCollections;
    if (resolvedActiveType === "service") return visibleServiceCollections;
    return sortCollections([...visibleProductCollections, ...visibleServiceCollections]);
  }, [resolvedActiveType, visibleProductCollections, visibleServiceCollections]);

  const visibleCollections = useMemo(
    () => sourceCollections.filter((collection) => filterCollectionByQuery(collection, searchTerm)),
    [searchTerm, sourceCollections]
  );

  const activeCollectionLabel = getCollectionCountLabel(
    searchTerm ? visibleCollections.length : sourceCollections.length
  );

  const showPageLoader =
      (!storeData && !error && loading) || (collectionsLoading && !totalCollectionCount);

  const filterChips = [
    {
      id: "all",
      label: `All (${totalCollectionCount})`,
      icon: <FiShoppingBag aria-hidden="true" />,
      visible: true,
    },
    {
      id: "product",
      label: `Products (${visibleProductCollections.length})`,
      icon: <FiShoppingBag aria-hidden="true" />,
      visible: showProducts,
    },
    {
      id: "service",
      label: `Services (${visibleServiceCollections.length})`,
      icon: <FiClock aria-hidden="true" />,
      visible: showServices,
    },
  ].filter((chip) => chip.visible);

  const handleViewCollection = (collection) => {
    navigate(
      {
        pathname: "/",
        search: storefrontSearch,
      },
      {
        state: {
          openCollection: {
            type: normalizeLabel(collection?.collection_type) || "product",
            name: collection?.collection_name || "",
          },
        },
      }
    );
  };

  const handleOpenShop = () => {
    navigate(
      {
        pathname: "/",
        search: storefrontSearch,
      },
      {
        state: { initialShopView: "all-products" },
      }
    );
  };

  const handleOpenHome = () => {
    navigate({
      pathname: "/",
      search: storefrontSearch,
    });
  };

  const handleOpenServices = () => {
    navigate(
      {
        pathname: "/",
        search: storefrontSearch,
      },
      {
        state: { initialTab: "services" },
      }
    );
  };

  const handleOpenCollections = () => {
    navigate({
      pathname: "/collections",
      search: storefrontSearch,
    });
  };

  return (
    <div className={styles.customerHomePage} style={customerThemeStyle}>
      {showPageLoader ? (
        <div className={styles.customerHomeLoader} role="status" aria-live="polite">
          <img
            className={styles.customerHomeLoaderLogo}
            src={storeLogo}
            alt=""
            aria-hidden="true"
          />
          <div className={styles.customerHomeLoaderText}>
            <span>Loading collections</span>
            <small>Preparing the storefront catalog</small>
          </div>
        </div>
      ) : null}

      <section
        className={`${styles.customerHomeShopShell} ${styles.customerHomeShopShellCompact}`}
      >
        <header className={styles.customerHomeShopHeader}>
          <Button
            className={`${styles.customerHomeShopBrand} ${styles.customerHomeShopBrandButton}`}
            type="button"
            onClick={handleOpenHome}
            aria-label="Go to home page"
            unstyled
          >
            <img className={styles.customerHomeShopBrandLogo} src={storeLogo} alt={storeName} />
            <span className={styles.customerHomeShopBrandName}>{storeName}</span>
          </Button>

          <nav className={styles.customerHomeShopNav} aria-label="Store navigation">
            <Button
              className={styles.customerHomeShopNavLink}
              type="button"
              onClick={handleOpenHome}
              unstyled
            >
              Home
            </Button>

            {showProducts ? (
              <Button
                className={styles.customerHomeShopNavLink}
                type="button"
                onClick={handleOpenShop}
                unstyled
              >
                Shop
              </Button>
            ) : null}

            <Button
              className={`${styles.customerHomeShopNavLink} ${styles.customerHomeShopNavLinkActive}`}
              type="button"
              aria-current="page"
              onClick={() => {}}
              unstyled
            >
              Collections
            </Button>

            {showServices ? (
              <Button
                className={styles.customerHomeShopNavLink}
                type="button"
                onClick={() =>
                  navigate(
                    {
                      pathname: "/",
                      search: storefrontSearch,
                    },
                    {
                      state: { initialTab: "services" },
                    }
                  )
                }
                unstyled
              >
                Services
              </Button>
            ) : null}
          </nav>

          <div className={styles.customerHomeShopHeaderActions}>
            <div className={styles.customerHomeShopSearch}>
              <span className={styles.customerHomeShopSearchIcon} aria-hidden="true">
                <FiSearch />
              </span>
              <input
                className={styles.customerHomeShopSearchInput}
                type="text"
                placeholder="Search collections..."
                value={searchTerm}
                onChange={(event) => setSearchTerm(event.target.value)}
              />
            </div>

            <Button
              className={styles.customerHomeShopCartButton}
              type="button"
              aria-label={`Basket (${cartCount} item${cartCount === 1 ? "" : "s"})`}
              onClick={() =>
                navigate({
                  pathname: "/cart",
                  search: storefrontSearch,
                })
              }
              unstyled
            >
              <BasketIcon aria-hidden="true" />
              <span className={styles.customerHomeCartBadge}>{cartCount}</span>
            </Button>
          </div>
        </header>

        <div
          className={`${styles.customerHomeShopLayout} ${styles.customerHomeShopLayoutCompact}`}
        >
          <main
            className={`${styles.customerHomeShopMain} ${styles.customerHomeShopMainCompact}`}
          >
            <div
              className={`${styles.customerHomeCollectionsIntro} ${styles.customerCollectionsPageSection}`}
            >
              <div className={styles.customerHomeCollectionsBreadcrumb}>
                <Button
                  className={styles.customerHomeCollectionsBreadcrumbHome}
                  type="button"
                  onClick={() =>
                    navigate({
                      pathname: "/",
                      search: storefrontSearch,
                    })
                  }
                  unstyled
                >
                  Home
                </Button>
                <span>/</span>
                <span>Collections</span>
              </div>

              <div className={styles.customerHomeCollectionsTitleRow}>
                <h1 className={styles.customerHomeCollectionsTitle}>Collections</h1>
                <span className={styles.customerHomeCollectionsMeta}>{activeCollectionLabel}</span>
              </div>

              <div className={styles.customerHomeCollectionsFilterRow}>
                {filterChips.map((chip) => (
                  <Button
                    key={chip.id}
                    className={`${styles.customerHomeCollectionsFilterChip} ${
                      resolvedActiveType === chip.id
                        ? styles.customerHomeCollectionsFilterChipActive
                        : ""
                    }`}
                    type="button"
                    onClick={() => setActiveType(chip.id)}
                    aria-current={resolvedActiveType === chip.id ? "page" : undefined}
                    unstyled
                  >
                    <span className={styles.customerHomeCollectionsFilterChipIcon}>
                      {chip.icon}
                    </span>
                    <span>{chip.label}</span>
                  </Button>
                ))}
              </div>

              {currentCollectionsError ? (
                <div className={styles.customerCollectionsInlineError} role="alert">
                  {currentCollectionsError}
                </div>
              ) : null}
            </div>

            {visibleCollections.length ? (
              <div className={styles.customerHomeCollectionShowcaseGrid}>
                {visibleCollections.map((collection, index) => {
                  const collectionTitle = toTitleCase(
                    collection?.collection_name || `Collection ${index + 1}`
                  );
                  const typeLabel = getCollectionTypeLabel(collection?.collection_type);
                  const previewTiles = getCollectionPreviewTiles(
                    collection,
                    storeLogo,
                    `${storeName} logo`
                  );
                  const leadPreviewImage = previewTiles[0]?.image;
                  const previewCount = previewTiles.length;
                  const mosaicLayoutClass =
                    previewCount <= 1
                      ? styles.customerCollectionsMosaicMediaSingle
                      : previewCount === 2
                        ? styles.customerCollectionsMosaicMediaDouble
                        : styles.customerCollectionsMosaicMediaTriple;
                  const secondaryTiles =
                    previewCount === 3 ? previewTiles.slice(1, 3) : previewTiles.slice(1, 2);

                  return (
                    <article
                      className={styles.customerHomeCollectionShowcaseCard}
                      key={collection?.id || `${collectionTitle}-${index}`}
                    >
                      <div
                        className={`${styles.customerHomeCollectionShowcaseMedia} ${styles.customerCollectionsMosaicMedia} ${mosaicLayoutClass}`}
                      >
                        <div className={styles.customerCollectionsMosaicPrimary}>
                          {leadPreviewImage ? (
                            <img
                              className={styles.customerHomeCollectionShowcaseImage}
                              src={leadPreviewImage}
                              alt={previewTiles[0]?.alt || collectionTitle}
                            />
                          ) : (
                            <div className={styles.customerCollectionsPreviewPlaceholder} aria-hidden="true">
                              <FiImage />
                            </div>
                          )}
                        </div>

                        {secondaryTiles.length ? (
                          <div className={styles.customerCollectionsMosaicStack}>
                            {secondaryTiles.map((tile, tileIndex) => (
                              <div
                                className={styles.customerCollectionsMosaicTile}
                                key={`${collection?.id || collectionTitle}-tile-${tile.id}-${tileIndex}`}
                              >
                                <img
                                  className={styles.customerHomeCollectionShowcaseImage}
                                  src={tile.image}
                                  alt={tile.alt}
                                />
                              </div>
                            ))}
                          </div>
                        ) : null}
                      </div>

                      <div className={styles.customerHomeCollectionShowcaseBody}>
                        <span className={styles.customerHomeCollectionShowcaseBadge}>
                          <span className={styles.customerHomeCollectionShowcaseBadgeIcon}>
                            {normalizeLabel(collection?.collection_type) === "service" ? (
                              <FiClock aria-hidden="true" />
                            ) : (
                              <FiShoppingBag aria-hidden="true" />
                            )}
                          </span>
                          <span>{typeLabel}</span>
                        </span>

                        <h3 className={styles.customerHomeCollectionShowcaseTitle}>
                          {collectionTitle}
                        </h3>
                        <p className={styles.customerHomeCollectionShowcaseDescription}>
                          {buildCollectionDescription(collection)}
                        </p>

                        <div className={styles.customerHomeCollectionShowcaseFooter}>
                          <span className={styles.customerHomeCollectionShowcaseFooterCount}>
                            {getCollectionFooterLabel(collection)}
                          </span>

                          <Button
                            className={styles.customerHomeCollectionShowcaseButton}
                            type="button"
                            onClick={() => handleViewCollection(collection)}
                            unstyled
                          >
                            View Collection
                          </Button>
                        </div>
                      </div>
                    </article>
                  );
                })}
              </div>
            ) : (
              <div className={styles.customerHomeEmptyState}>
                <p className={styles.customerHomeEmptyTitle}>No collections found</p>
                <p className={styles.customerHomeEmptyText}>
                  Try another filter or search term.
                </p>
              </div>
            )}
          </main>
        </div>

        <CustomerStoreFooter
          storeName={storeName}
          storeDescription={storeDescription}
          socialLinks={normalizedSocialLinks}
          addresses={footerAddresses}
          hours={footerHours}
          showProducts={showProducts}
          showServices={showServices}
          onShopAll={handleOpenShop}
          onCollections={handleOpenCollections}
          onServices={handleOpenServices}
          onViewCart={() =>
            navigate({
              pathname: "/cart",
              search: storefrontSearch,
            })
          }
        />
      </section>
    </div>
  );
};

export default CollectionsPage;
