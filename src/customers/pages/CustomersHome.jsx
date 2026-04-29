import React, { useMemo, useState, useEffect, useRef } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { FiClock, FiSearch, FiShoppingBag } from "react-icons/fi";
import {
  bookService,
  getOnlineEcommerceStore,
  setBookingPayload,
  updateBookingField,
  updateBookingMetadataField,
  getProductDetails,
  getStorePreview,
  getStoreCategories,
} from "../../slice/customerFacingSlice";
import { useDispatch, useSelector } from 'react-redux';
import Swal from "sweetalert2";
import styles from "../../styles.module.css";
import Button from "../../components/ui/Button";
import BasketIcon from "../../components/ui/BasketIcon";
import storeAvatar from "../../assets/logo.jpg";
import serviceOne from "../../assets/ph4.png";
import serviceTwo from "../../assets/ph5.png";
import serviceThree from "../../assets/ph6.png";
import productOne from "../../assets/bp.png";
import productTwo from "../../assets/bp2.png";
import productThree from "../../assets/bp3.png";
import productFour from "../../assets/ph2.png";
import productFive from "../../assets/ph3.png";
import productSix from "../../assets/ph.png";
import { buildCustomerThemeStyle, writeStoredCustomerTheme } from "../customerTheme";
import { resolveStorefrontContext } from "../../utils/storefrontContext";

const EMPTY_ARRAY = [];
const WEEKDAY_LABELS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const DESCRIPTION_WORD_STEP = 50;
const FOOTER_DESCRIPTION_WORD_LIMIT = 30;
const PRODUCT_IMAGE_FADE_MS = 1200;
const PRODUCT_IMAGE_ROTATION_MS = 4200;

const fallbackServiceImages = [serviceOne, serviceTwo, serviceThree];
const fallbackProductImages = [productOne, productTwo, productThree, productFour, productFive, productSix];
const PENDING_BOOKING_KEY = "mycroshop.pendingBooking";
const SHOW_BOOKING_KEY = "mycroshop.showBookingConfirmation";
const PAYMENT_CONTEXT_KEY = "mycroshop.paymentContext";
const CART_KEY = "mycroshop.cart";
const CUSTOMER_LOGO_STORAGE_KEY = "mycroshop.customerProfileLogo";
const ALL_PRODUCTS_COLLECTION_FALLBACK = {
  id: "product-all-products",
  title: "All Products",
  products: EMPTY_ARRAY,
  count: "0 products",
  countValue: 0,
};

const resolveStoreBannerImage = (storeData) =>
  storeData?.banner_image_url ||
  storeData?.banner_url ||
  storeData?.cover_image_url ||
  "";

const readStoredCustomerLogo = () => {
  if (typeof window === "undefined") return "";
  try {
    return localStorage.getItem(CUSTOMER_LOGO_STORAGE_KEY) || "";
  } catch {
    return "";
  }
};

const formatNaira = (value) => {
  if (value === null || value === undefined || value === "") return "";
  if (typeof value === "string") {
    const trimmed = value.trim();
    if (trimmed.startsWith("₦")) return trimmed;
    if (trimmed.startsWith("N")) return `₦${trimmed.slice(1).trim()}`;
    const normalized = trimmed.replace(/,/g, "");
    const numericFromString = Number(normalized);
    if (!Number.isFinite(numericFromString)) return `₦${trimmed}`;
    const hasDecimals = numericFromString % 1 !== 0;
    return `₦${numericFromString.toLocaleString("en-NG", {
      minimumFractionDigits: hasDecimals ? 2 : 0,
      maximumFractionDigits: hasDecimals ? 2 : 0,
    })}`;
  }
  const numberValue = Number(value);
  if (!Number.isFinite(numberValue)) return String(value);
  const hasDecimals = numberValue % 1 !== 0;
  return `₦${numberValue.toLocaleString("en-NG", {
    minimumFractionDigits: hasDecimals ? 2 : 0,
    maximumFractionDigits: hasDecimals ? 2 : 0,
  })}`;
};

const formatDuration = (minutes) => {
  const numericMinutes = Number(minutes);
  if (!Number.isFinite(numericMinutes)) return "";
  if (numericMinutes <= 0) return "";
  if (numericMinutes < 60) return `${numericMinutes}min`;
  const hours = Math.floor(numericMinutes / 60);
  const remaining = numericMinutes % 60;
  if (!remaining) return `${hours}hr`;
  return `${hours}hr ${remaining}min`;
};

const normalizeAvailability = (availability) => {
  if (!availability) return {};
  if (typeof availability === "object") return availability;
  if (typeof availability !== "string") return {};
  try {
    const parsed = JSON.parse(availability);
    if (typeof parsed === "string") {
      return JSON.parse(parsed);
    }
    return parsed || {};
  } catch {
    return {};
  }
};

const getWeekdayKeyFromDate = (dateValue) => {
  if (!dateValue) return "";
  const parsed = new Date(dateValue);
  if (Number.isNaN(parsed.getTime())) return "";
  return parsed
    .toLocaleDateString("en-US", { weekday: "long" })
    .toLowerCase();
};

const parseIsoDateTimeParts = (isoValue) => {
  if (!isoValue) return null;
  const match = isoValue.match(/^(\d{4}-\d{2}-\d{2})[T ](\d{2}:\d{2})/);
  if (!match) return null;
  return { datePart: match[1], timePart: match[2] };
};

const toDateInputValue = (isoValue) => {
  const parts = parseIsoDateTimeParts(isoValue);
  return parts ? parts.datePart : "";
};

const toTimeInputValue = (isoValue) => {
  const parts = parseIsoDateTimeParts(isoValue);
  return parts ? parts.timePart : "";
};

const createDateFromInputValue = (value) => {
  if (!value) return null;
  const [year, month, day] = value.split("-").map(Number);
  if (!Number.isFinite(year) || !Number.isFinite(month) || !Number.isFinite(day)) {
    return null;
  }
  return new Date(year, month - 1, day);
};

const toDateOnly = (value) => {
  const parsed = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(parsed.getTime())) return null;
  return new Date(parsed.getFullYear(), parsed.getMonth(), parsed.getDate());
};

const formatDateInputValue = (date) => {
  const normalized = toDateOnly(date);
  if (!normalized) return "";
  const year = normalized.getFullYear();
  const month = String(normalized.getMonth() + 1).padStart(2, "0");
  const day = String(normalized.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
};

const formatDateDisplayValue = (value) => {
  const parsed = createDateFromInputValue(value);
  if (!parsed) return "";
  return parsed.toLocaleDateString("en-US", {
    weekday: "short",
    month: "short",
    day: "numeric",
    year: "numeric",
  });
};

const shiftMonth = (date, offset) => {
  const normalized = toDateOnly(date);
  if (!normalized) return new Date();
  return new Date(normalized.getFullYear(), normalized.getMonth() + offset, 1);
};

const buildCalendarDays = (monthDate) => {
  const normalizedMonth = toDateOnly(monthDate) || new Date();
  const startOfMonth = new Date(normalizedMonth.getFullYear(), normalizedMonth.getMonth(), 1);
  const startWeekday = startOfMonth.getDay();
  const firstGridDate = new Date(
    startOfMonth.getFullYear(),
    startOfMonth.getMonth(),
    1 - startWeekday
  );

  return Array.from({ length: 42 }, (_, index) => {
    const date = new Date(
      firstGridDate.getFullYear(),
      firstGridDate.getMonth(),
      firstGridDate.getDate() + index
    );
    return {
      date,
      iso: formatDateInputValue(date),
      dayLabel: date.getDate(),
      isCurrentMonth: date.getMonth() === normalizedMonth.getMonth(),
    };
  });
};

const buildScheduledAt = (dateValue, timeValue) => {
  if (!dateValue || !timeValue) return "";
  const [year, month, day] = dateValue.split("-").map(Number);
  const [hour, minute] = timeValue.split(":").map(Number);
  if (
    !Number.isFinite(year) ||
    !Number.isFinite(month) ||
    !Number.isFinite(day) ||
    !Number.isFinite(hour) ||
    !Number.isFinite(minute)
  ) {
    return "";
  }
  return new Date(Date.UTC(year, month - 1, day, hour, minute, 0)).toISOString();
};

const getServiceImage = (imageUrl, fallbackIndex) => {
  if (!imageUrl) return fallbackServiceImages[fallbackIndex % fallbackServiceImages.length];
  const trimmed = imageUrl.toString().trim();
  if (!trimmed || trimmed.toLowerCase() === "null" || trimmed.toLowerCase() === "undefined") {
    return fallbackServiceImages[fallbackIndex % fallbackServiceImages.length];
  }
  return trimmed;
};

const sortByOrder = (items) =>
  [...(Array.isArray(items) ? items : EMPTY_ARRAY)].sort(
    (a, b) => (a?.sort_order ?? 0) - (b?.sort_order ?? 0)
  );

const buildServiceDisplayItem = (service, index) => {
  const durationLabel = formatDuration(service?.duration_minutes);
  const priceLabel = formatNaira(service?.price);
  const titleBase = service?.service_title || service?.title || "Service";

  return {
    id: service?.id || `service-${index}`,
    name: titleBase,
    title: `${titleBase}${durationLabel ? ` (${durationLabel})` : ""}${
      priceLabel ? ` - ${priceLabel}` : ""
    }`,
    cta: "Book Now",
    price: service?.price ?? null,
    priceLabel,
    duration: durationLabel,
    image: getServiceImage(service?.service_image_url, index),
    description: service?.description || "Service details available on request.",
    time: durationLabel ? `Duration ${durationLabel}` : "Schedule on request",
    locationType: service?.location_type,
    availability: service?.availability,
    category: service?.category || service?.service_category,
    raw: service,
  };
};

const resolveCollectionService = (entry) =>
  entry?.StoreService || entry?.Service || entry?.service || entry?.StoreCollectionService || entry;

const getProductVariationGroups = (product) => {
  const rawGroups =
    product?.variations ||
    product?.variants ||
    product?.product_variations ||
    product?.product_variants ||
    product?.ProductVariations ||
    product?.ProductVariation ||
    product?.ProductVariants ||
    product?.StoreProductVariations ||
    product?.StoreProductVariants ||
    product?.variation_groups ||
    product?.VariationGroups ||
    product?.options ||
    product?.variant_options ||
    product?.ProductVariationOptions ||
    product?.variation_options ||
    [];

  if (Array.isArray(rawGroups)) return rawGroups;
  return rawGroups ? [rawGroups] : [];
};

const getVariationOptions = (variation) => {
  const rawOptions =
    variation?.options ||
    variation?.variation_options ||
    variation?.ProductVariationOptions ||
    variation?.ProductVariationOption ||
    variation?.StoreProductVariationOptions ||
    variation?.VariantOptions ||
    variation?.variant_options ||
    variation?.values ||
    [];

  if (Array.isArray(rawOptions) && rawOptions.length) return rawOptions;
  if (
    variation?.price ||
    variation?.option_price ||
    variation?.selling_price ||
    variation?.sale_price ||
    variation?.regular_price ||
    variation?.variant_price ||
    variation?.variation_price ||
    variation?.variation_option_price ||
    variation?.price_adjustment ||
    variation?.image_url ||
    variation?.option_image_url ||
    variation?.variant_image_url
  ) {
    return [variation];
  }
  if (Array.isArray(rawOptions)) return rawOptions;
  return rawOptions ? [rawOptions] : [];
};

const getVariationOptionImage = (option) =>
  option?.image_url ||
  option?.image ||
  option?.option_image_url ||
  option?.variation_image_url ||
  option?.variant_image_url ||
  option?.variant_image ||
  option?.product_image_url ||
  option?.thumbnail_url ||
  option?.photo_url ||
  option?.media_url ||
  "";

const getOptionDirectPrice = (option) =>
  parseAmount(
    option?.price ??
      option?.option_price ??
      option?.selling_price ??
      option?.sale_price ??
      option?.regular_price ??
      option?.variant_price ??
      option?.variation_price ??
      option?.variation_option_price ??
      option?.product_variation_price ??
      option?.retail_price ??
      option?.default_price ??
      option?.amount ??
      option?.price_value
  );

const getOptionPriceAdjustmentValue = (option) =>
  parseAmount(
    option?.price_adjustment ??
      option?.price_delta ??
      option?.additional_price ??
      option?.extra_price
  );

const getVariantOptionLabel = (option, variation) =>
  (
    option?.option_display_name ||
    option?.option_value ||
    option?.value ||
    option?.name ||
    option?.label ||
    option?.title ||
    variation?.variation_name ||
    variation?.name ||
    "Variant"
  )
    .toString()
    .trim();

const buildProductCardVariants = (product, basePrice) => {
  const hasMeaningfulBasePrice = basePrice !== null && basePrice > 0;
  const groups = getProductVariationGroups(product);
  const variants = groups.flatMap((variation) =>
    getVariationOptions(variation).map((option) => {
      const directPrice = getOptionDirectPrice(option) ?? getOptionDirectPrice(variation);
      const adjustment =
        getOptionPriceAdjustmentValue(option) ?? getOptionPriceAdjustmentValue(variation);
      const priceValue =
        directPrice !== null && directPrice > 0
          ? directPrice
          : hasMeaningfulBasePrice && adjustment !== null
            ? basePrice + adjustment
            : adjustment !== null && adjustment > 0
              ? adjustment
            : hasMeaningfulBasePrice
              ? basePrice
              : null;
      const image = getVariationOptionImage(option) || getVariationOptionImage(variation);

      return {
        id:
          option?.id ||
          option?.variation_option_id ||
          option?.option_id ||
          `${getVariantOptionLabel(option, variation)}-${image || priceValue || "variant"}`,
        label: getVariantOptionLabel(option, variation),
        image,
        priceValue,
        price: priceValue !== null && priceValue > 0 ? formatNaira(priceValue) : "",
        isDefault: Boolean(
          option?.is_default ||
            option?.default ||
            option?.isDefault ||
            variation?.is_default ||
            variation?.default ||
            variation?.isDefault
        ),
      };
    })
  );
  const seen = new Set();

  return variants.filter((variant) => {
    if (!variant.image && !variant.price) return false;
    const key = `${variant.image || "no-image"}::${variant.price || "no-price"}::${variant.label}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
};

const resolveProductVariationDefaults = (product) => {
  const groups = getProductVariationGroups(product);
  const options = groups.flatMap((variation) =>
    getVariationOptions(variation).map((option) => ({ variation, option }))
  );
  const defaultEntry =
    options.find(({ option }) => option?.is_default || option?.default || option?.isDefault) ||
    options[0] ||
    null;
  const defaultImage = defaultEntry ? getVariationOptionImage(defaultEntry.option) : "";
  const basePrice = parseAmount(product?.price);
  const hasMeaningfulBasePrice = basePrice !== null && basePrice > 0;
  const optionPrices = options
    .map(({ variation, option }) => {
      const directPrice = getOptionDirectPrice(option) ?? getOptionDirectPrice(variation);
      if (directPrice !== null) return directPrice;

      const adjustment =
        getOptionPriceAdjustmentValue(option) ?? getOptionPriceAdjustmentValue(variation);
      if (hasMeaningfulBasePrice && adjustment !== null) return basePrice + adjustment;
      if (adjustment !== null && adjustment > 0) return adjustment;

      return null;
    })
    .filter((price) => price !== null && price > 0);
  const defaultPrice =
    defaultEntry
      ? (() => {
          const directPrice =
            getOptionDirectPrice(defaultEntry.option) ?? getOptionDirectPrice(defaultEntry.variation);
          if (directPrice !== null) return directPrice;
          const adjustment =
            getOptionPriceAdjustmentValue(defaultEntry.option) ??
            getOptionPriceAdjustmentValue(defaultEntry.variation);
          if (hasMeaningfulBasePrice && adjustment !== null) return basePrice + adjustment;
          return adjustment !== null && adjustment > 0 ? adjustment : null;
        })()
      : null;

  return {
    image: defaultImage,
    price:
      hasMeaningfulBasePrice
        ? basePrice
        : defaultPrice !== null && defaultPrice > 0
          ? defaultPrice
          : optionPrices[0] ?? null,
    priceRange: optionPrices,
    variations: groups,
  };
};

const resolveCollectionProduct = (entry) => {
  const product =
    entry?.Product ||
    entry?.StoreProduct ||
    entry?.product ||
    entry?.store_product ||
    entry;
  if (!product || typeof product !== "object") return product;

  const entryVariationGroups = getProductVariationGroups(entry);
  const productVariationGroups = getProductVariationGroups(product);

  return {
    ...entry,
    ...product,
    variations: productVariationGroups.length ? productVariationGroups : entryVariationGroups,
  };
};

const buildProductDisplayItem = (product, index) => {
  const variationDefaults = resolveProductVariationDefaults(product);
  const basePrice = parseAmount(product?.price);
  const hasBasePrice = basePrice !== null && basePrice > 0;
  const cardVariants = buildProductCardVariants(product, basePrice);
  const defaultCardVariant =
    cardVariants.find((variant) => variant.isDefault) || cardVariants[0] || null;
  const priceLabel =
    hasBasePrice
      ? formatNaira(basePrice)
      : defaultCardVariant?.price
        ? defaultCardVariant.price
        : variationDefaults.price !== null
      ? formatNaira(variationDefaults.price)
      : getPriceRangeLabel(variationDefaults.priceRange, "Contact for price");
  const image =
    (!hasBasePrice && (defaultCardVariant?.image || variationDefaults.image)) ||
    product?.image_url ||
    product?.image ||
    defaultCardVariant?.image ||
    variationDefaults.image ||
    fallbackProductImages[index % fallbackProductImages.length];

  return {
    id: product?.id || `product-${index}`,
    title: product?.name || product?.product_name || product?.title || "Product",
    description: product?.category || product?.description || "New arrival",
    price: priceLabel,
    priceValue: hasBasePrice ? basePrice : defaultCardVariant?.priceValue ?? variationDefaults.price,
    sku: product?.sku || "",
    category: product?.category || "",
    image,
    cardVariants,
    variations: variationDefaults.variations,
    raw: product,
  };
};

const buildCollectionCard = (title, items, type) => {
  const normalizedItems = Array.isArray(items) ? items : EMPTY_ARRAY;
  return {
    id: `${type}-${title}`.toLowerCase().replace(/\s+/g, "-"),
    title,
    previewItems: normalizedItems.slice(0, 4),
    previewImages: normalizedItems
      .map((item) => item?.image)
      .filter(Boolean)
      .slice(0, 4),
    count: `${normalizedItems.length} ${normalizedItems.length === 1 ? type : `${type}s`}`,
    countValue: normalizedItems.length,
    [type === "Service" ? "services" : "products"]: normalizedItems,
  };
};

const getCollectionItems = (collection) => {
  if (Array.isArray(collection?.visibleProducts)) return collection.visibleProducts;
  if (Array.isArray(collection?.visibleServices)) return collection.visibleServices;
  if (Array.isArray(collection?.products)) return collection.products;
  if (Array.isArray(collection?.services)) return collection.services;
  return EMPTY_ARRAY;
};

const getCollectionType = (collection) =>
  Array.isArray(collection?.services) ? "service" : "product";

const productHasVariations = (product) =>
  getProductVariationGroups(product).some((variation) => getVariationOptions(variation).length);

const getProductVariationGroupCount = (product) =>
  getProductVariationGroups(product).filter((variation) => getVariationOptions(variation).length)
    .length;

const getCollectionCardContent = (collection) => {
  const items = getCollectionItems(collection);
  const type = getCollectionType(collection);
  const fallbackImages = type === "service" ? fallbackServiceImages : fallbackProductImages;
  const leadItem = items.find(
    (item) => item?.image || item?.description || item?.raw?.description || item?.raw?.category
  );
  const countValue = Number(collection?.countValue) || items.length;
  const description =
    collection?.description ||
    leadItem?.description ||
    leadItem?.raw?.description ||
    leadItem?.raw?.short_description ||
    leadItem?.raw?.category ||
    (type === "service"
      ? "Book curated services tailored to this collection."
      : "Explore featured products carefully grouped in this collection.");

  return {
    image:
      leadItem?.image ||
      collection?.previewImages?.[0] ||
      fallbackImages[countValue % fallbackImages.length],
    description,
    countValue,
    countLabel: `${countValue} ${countValue === 1 ? "ITEM" : "ITEMS"}`,
    footerCountLabel: `${countValue} ${type === "service" ? "services" : "products"}`,
    badgeLabel: type === "service" ? "Services" : "Products",
    badgeIcon: type === "service" ? <FiClock aria-hidden="true" /> : <FiShoppingBag aria-hidden="true" />,
  };
};

const getProductDisplayKey = (product, index) =>
  product?.id ??
  product?.product_id ??
  product?.sku ??
  `${product?.title || product?.name || "product"}-${index}`;

const getCollectionProductSortPrice = (product) => {
  const priceValue = parseAmount(product?.priceValue ?? product?.raw?.priceValue);
  if (priceValue !== null) return priceValue;
  return parseAmount(product?.raw?.price ?? product?.price);
};

const getCollectionProductSortDate = (product) => {
  const value =
    product?.raw?.created_at ||
    product?.raw?.createdAt ||
    product?.raw?.updated_at ||
    product?.raw?.updatedAt ||
    product?.created_at ||
    product?.createdAt ||
    product?.updated_at ||
    product?.updatedAt;
  const date = value ? new Date(value) : null;
  return date && !Number.isNaN(date.getTime()) ? date.getTime() : null;
};

const hasCollectionProductFlag = (product, keys) => {
  const rawProduct = product?.raw || {};
  return (Array.isArray(keys) ? keys : []).some((key) => Boolean(rawProduct?.[key] ?? product?.[key]));
};

const buildAllProductsCollection = (collections) => {
  const seenProducts = new Set();
  const mergedProducts = [];

  (Array.isArray(collections) ? collections : EMPTY_ARRAY).forEach((collection, collectionIndex) => {
    (Array.isArray(collection?.products) ? collection.products : EMPTY_ARRAY).forEach(
      (product, productIndex) => {
        const productKey = getProductDisplayKey(
          product,
          `${collectionIndex}-${productIndex}`
        );
        if (seenProducts.has(productKey)) return;
        seenProducts.add(productKey);
        mergedProducts.push(product);
      }
    );
  });

  return mergedProducts.length
    ? buildCollectionCard("All Products", mergedProducts, "Product")
    : null;
};

const buildAllProductsCatalogEntries = (collections) => {
  const seenProducts = new Set();
  const mergedProducts = [];

  (Array.isArray(collections) ? collections : EMPTY_ARRAY).forEach((collection, collectionIndex) => {
    const collectionId = (collection?.id || collection?.title || `collection-${collectionIndex}`)
      .toString()
      .trim();
    const collectionTitle = (collection?.title || "Products").toString().trim();

    (Array.isArray(collection?.products) ? collection.products : EMPTY_ARRAY).forEach(
      (product, productIndex) => {
        const productKey = getProductDisplayKey(product, `${collectionIndex}-${productIndex}`);
        if (seenProducts.has(productKey)) return;
        seenProducts.add(productKey);
        mergedProducts.push({
          ...product,
          catalogCollectionId: collectionId,
          catalogCollectionTitle: collectionTitle,
          catalogPosition: `${collectionIndex}-${productIndex}`,
        });
      }
    );
  });

  return mergedProducts;
};

const isAllProductsCollection = (collection) => {
  const title = (collection?.title || "").toString().trim().toLowerCase();
  const id = (collection?.id || "").toString().trim().toLowerCase();
  return title === "all products" || id === "product-all-products";
};

const parseAmount = (value) => {
  if (value === null || value === undefined || value === "") return null;
  if (typeof value === "number") return Number.isFinite(value) ? value : null;
  const numeric = Number(value.toString().replace(/[^0-9.]/g, ""));
  return Number.isFinite(numeric) ? numeric : null;
};

const normalizeCollectionNavigationValue = (value) =>
  (value ?? "").toString().trim().toLowerCase();

const normalizeCategoryFilterValue = (value) =>
  (value ?? "").toString().trim().toLowerCase();

const getVariationName = (variation) =>
  (
    variation?.variation_name ||
    variation?.variation_type ||
    "Variation"
  )
    .toString()
    .trim();

const getVariationType = (variation) =>
  (
    variation?.variation_type ||
    variation?.type ||
    variation?.variation_name ||
    ""
  )
    .toString()
    .trim()
    .toLowerCase();

const getVariationOptionLabel = (option) =>
  (
    option?.option_display_name ||
    option?.option_value ||
    option?.value ||
    ""
  )
    .toString()
    .trim();

const getOptionStock = (option) => {
  const stock = Number(option?.stock ?? option?.quantity ?? option?.available_stock);
  return Number.isFinite(stock) ? stock : null;
};

const getOptionPriceAdjustment = (option) =>
  parseAmount(option?.price_adjustment ?? option?.price ?? option?.price_delta ?? 0) || 0;

const getCatalogProductCategoryLabel = (product) => {
  const label =
    product?.category ||
    product?.raw?.category ||
    product?.raw?.product_category ||
    product?.catalogCollectionTitle ||
    "";
  return label ? label.toString().trim().toUpperCase() : "";
};

const getProductCategoryLabel = (product) =>
  (
    product?.category ||
    product?.raw?.category ||
    product?.raw?.product_category ||
    product?.raw?.Category ||
    ""
  )
    .toString()
    .trim();

const getExplicitVariantId = (...sources) => {
  for (const source of sources) {
    if (!source || typeof source !== "object") continue;

    const candidate =
      source?.variant_id ??
      source?.variantId ??
      source?.product_variant_id ??
      source?.productVariantId ??
      source?.product_variation_id ??
      source?.productVariationId ??
      source?.variant?.id ??
      source?.Variant?.id ??
      source?.product_variant?.id ??
      source?.productVariant?.id ??
      source?.product_variation?.id ??
      source?.productVariation?.id ??
      null;

    if (candidate !== null && candidate !== undefined && candidate !== "") {
      return candidate;
    }
  }

  return null;
};

const getProductVariantRecords = (product) => {
  const candidates = [
    product?.variant_records,
    product?.variantRecords,
    product?.product_variants,
    product?.productVariants,
    product?.ProductVariants,
    product?.StoreProductVariants,
    product?.variants,
    product?.raw?.variant_records,
    product?.raw?.variantRecords,
    product?.raw?.product_variants,
    product?.raw?.productVariants,
    product?.raw?.ProductVariants,
    product?.raw?.StoreProductVariants,
    product?.raw?.variants,
  ];

  return candidates.find(Array.isArray) || EMPTY_ARRAY;
};

const getVariantRecordOptionIds = (record) => {
  const directIdArrays = [
    record?.variation_option_ids,
    record?.variationOptionIds,
    record?.option_ids,
    record?.optionIds,
    record?.variant_option_ids,
    record?.variantOptionIds,
    record?.selected_option_ids,
    record?.selectedOptionIds,
  ];
  const explicitArray = directIdArrays.find(Array.isArray);
  if (explicitArray?.length) {
    return explicitArray
      .map((value) => (value === null || value === undefined ? "" : String(value)))
      .filter(Boolean)
      .sort();
  }

  const nestedCollections = [
    record?.variation_options,
    record?.variationOptions,
    record?.options,
    record?.variant_options,
    record?.variantOptions,
    record?.selected_options,
    record?.selectedOptions,
    record?.attributes,
  ].filter(Array.isArray);

  const ids = nestedCollections
    .flatMap((collection) => collection)
    .map((item) =>
      item?.variation_option_id ??
      item?.variationOptionId ??
      item?.option_id ??
      item?.optionId ??
      item?.variant_option_id ??
      item?.variantOptionId ??
      item?.id
    )
    .map((value) => (value === null || value === undefined ? "" : String(value)))
    .filter(Boolean);

  return ids.sort();
};

const resolveSelectedVariantId = (product, selectedOptions) => {
  const explicitSelectedVariantId = (Array.isArray(selectedOptions) ? selectedOptions : [])
    .map((entry) => getExplicitVariantId(entry?.option, entry?.variation, entry))
    .find((value) => value !== null && value !== undefined && value !== "");

  if (explicitSelectedVariantId !== undefined) {
    return explicitSelectedVariantId ?? null;
  }

  const selectedOptionIds = (Array.isArray(selectedOptions) ? selectedOptions : [])
    .map((entry) => entry?.optionId ?? entry?.option?.id)
    .map((value) => (value === null || value === undefined ? "" : String(value)))
    .filter(Boolean)
    .sort();

  if (!selectedOptionIds.length) return null;

  const matchedRecord = getProductVariantRecords(product).find((record) => {
    const recordOptionIds = getVariantRecordOptionIds(record);
    if (!recordOptionIds.length || recordOptionIds.length !== selectedOptionIds.length) {
      return false;
    }

    return recordOptionIds.every((value, index) => value === selectedOptionIds[index]);
  });

  return matchedRecord ? getExplicitVariantId(matchedRecord) : null;
};

const getCatalogProductDescription = (product) => {
  const categoryLabel = getCatalogProductCategoryLabel(product).toLowerCase();
  const candidates = [
    product?.raw?.description,
    product?.raw?.short_description,
    product?.raw?.subtitle,
    product?.description,
  ];

  const match = candidates.find((candidate) => {
    if (typeof candidate !== "string") return false;
    const normalized = candidate.trim();
    if (!normalized) return false;
    return normalized.toLowerCase() !== categoryLabel;
  });

  return match?.trim() || "Available in store";
};

const getCatalogProductBadge = (product) => {
  if (hasCollectionProductFlag(product, ["on_sale", "is_sale", "sale", "isOnSale"])) {
    return "Sale";
  }

  if (hasCollectionProductFlag(product, ["is_new", "new", "isNew", "recent"])) {
    return "New";
  }

  return "";
};

const SWATCH_COLOR_MAP = {
  black: "#1a1a1a",
  white: "#f4f1eb",
  "off white": "#f5f1e8",
  offwhite: "#f5f1e8",
  ivory: "#f4efe4",
  cream: "#e8dcc8",
  beige: "#d6c1a4",
  tan: "#b6865b",
  brown: "#8b5e3c",
  nude: "#c9a27e",
  gold: "#d4af37",
  "rose gold": "#b76e79",
  silver: "#bfc5ce",
  grey: "#71717a",
  gray: "#71717a",
  charcoal: "#3f3f46",
  navy: "#1e3a5f",
  "navy blue": "#1e3a5f",
  blue: "#2563eb",
  "light blue": "#60a5fa",
  "sky blue": "#38bdf8",
  teal: "#0f766e",
  turquoise: "#14b8a6",
  green: "#16a34a",
  olive: "#556b2f",
  mint: "#6ee7b7",
  yellow: "#f59e0b",
  orange: "#ea580c",
  peach: "#fb923c",
  red: "#dc2626",
  maroon: "#7f1d1d",
  burgundy: "#7f1d1d",
  pink: "#ec4899",
  "hot pink": "#ec4899",
  purple: "#7c3aed",
  lavender: "#a78bfa",
};
const SWATCH_COLOR_KEYS = Object.keys(SWATCH_COLOR_MAP).sort((a, b) => b.length - a.length);

const extractCssColorToken = (value) => {
  if (typeof value !== "string") return "";
  const trimmed = value.trim();
  if (!trimmed) return "";

  const directMatch =
    trimmed.match(/#(?:[0-9a-f]{3}|[0-9a-f]{6}|[0-9a-f]{8})\b/i) ||
    trimmed.match(/(?:rgb|hsl)a?\([^)]+\)/i);
  if (directMatch) return directMatch[0];

  if (typeof window !== "undefined" && window.CSS?.supports?.("color", trimmed)) {
    return trimmed;
  }

  return "";
};

const getNamedSwatchColor = (value) => {
  const normalized = value
    .toString()
    .trim()
    .toLowerCase()
    .replace(/[_.,/()-]+/g, " ")
    .replace(/\s+/g, " ");
  if (!normalized) return "";

  if (SWATCH_COLOR_MAP[normalized]) {
    return SWATCH_COLOR_MAP[normalized];
  }

  const matchedPhrase = SWATCH_COLOR_KEYS.find((key) => normalized.includes(key));
  if (matchedPhrase) {
    return SWATCH_COLOR_MAP[matchedPhrase];
  }

  const compact = normalized.replace(/\s+/g, "");
  if (SWATCH_COLOR_MAP[compact]) {
    return SWATCH_COLOR_MAP[compact];
  }

  const tokenMatch = normalized
    .split(/[^a-z]+/)
    .filter(Boolean)
    .find((token) => SWATCH_COLOR_MAP[token]);

  return tokenMatch ? SWATCH_COLOR_MAP[tokenMatch] : "";
};

const getOptionSwatchColor = (option) => {
  const rawCandidates = [
    option?.color,
    option?.colour,
    option?.color_code,
    option?.colour_code,
    option?.hex,
    option?.hex_code,
    option?.swatch,
    option?.swatch_color,
    option?.swatch_colour,
    option?.option_color,
    option?.option_colour,
    option?.metadata?.color,
    option?.metadata?.colour,
    option?.meta?.color,
    option?.meta?.colour,
    option?.attributes?.color,
    option?.attributes?.colour,
    option?.option_display_name,
    option?.option_value,
    option?.value,
    option?.label,
    option?.name,
  ].filter((candidate) => candidate !== null && candidate !== undefined && candidate !== "");

  for (const candidate of rawCandidates) {
    const cssColor = extractCssColorToken(candidate);
    if (cssColor) return cssColor;
  }

  for (const candidate of rawCandidates) {
    const namedColor = getNamedSwatchColor(candidate);
    if (namedColor) return namedColor;
  }

  return "#d9d6cf";
};

const getPriceRangeLabel = (prices, fallbackLabel) => {
  const validPrices = prices.filter((price) => Number.isFinite(price));
  if (!validPrices.length) return fallbackLabel || "Contact for price";

  const minPrice = Math.min(...validPrices);
  const maxPrice = Math.max(...validPrices);
  return minPrice === maxPrice
    ? formatNaira(minPrice)
    : `${formatNaira(minPrice)} - ${formatNaira(maxPrice)}`;
};

const getSelectedVariationEntries = (variationGroups, selectedVariationOptions = {}) =>
  (Array.isArray(variationGroups) ? variationGroups : [])
    .map((variation) => {
      const selectedOption =
        variation?.options?.find(
          (option) => option?.id === selectedVariationOptions?.[variation?.id]
        ) ||
        variation?.options?.find((option) => option?.is_default) ||
        variation?.options?.[0] ||
        null;
      const optionLabel = getVariationOptionLabel(selectedOption);
      if (!selectedOption || !optionLabel) return null;
      return {
        variationId: variation?.id ?? null,
        variationName: getVariationName(variation),
        optionId: selectedOption?.id ?? null,
        optionLabel,
      };
    })
    .filter(Boolean);

const findVariationValue = (entries, keywords) => {
  const normalizedKeywords = (Array.isArray(keywords) ? keywords : [keywords])
    .map((keyword) => keyword?.toString().trim().toLowerCase())
    .filter(Boolean);
  if (!normalizedKeywords.length) return "";
  const match = (Array.isArray(entries) ? entries : []).find((entry) => {
    const name = entry?.variationName?.toString().trim().toLowerCase() || "";
    return normalizedKeywords.some((keyword) => name.includes(keyword));
  });
  return match?.optionLabel || "";
};

const getCartItemVariantSignature = (item) => {
  const selectedOptions = Array.isArray(item?.selectedOptions) ? item.selectedOptions : [];
  if (selectedOptions.length) {
    return selectedOptions
      .map((entry) => {
        const variationKey = entry?.variationId ?? entry?.variationName ?? "variation";
        const optionKey = entry?.optionId ?? entry?.optionLabel ?? "";
        return `${variationKey}:${optionKey}`;
      })
      .sort()
      .join("|");
  }
  return [item?.size || "", item?.color || ""].join("|");
};

const resolveVariationSelection = (product, sizeValue) => {
  if (!product?.variations?.length || !sizeValue) {
    return { variationId: null, variationOptionId: null };
  }
  const normalizedSize = sizeValue.toString().trim().toLowerCase();
  if (!normalizedSize) return { variationId: null, variationOptionId: null };
  for (const variation of product.variations) {
    const options = Array.isArray(variation?.options) ? variation.options : [];
    for (const option of options) {
      const optionLabel = (
        option?.option_display_name ||
        option?.option_value ||
        option?.value ||
        ""
      )
        .toString()
        .trim()
        .toLowerCase();
      if (optionLabel && optionLabel === normalizedSize) {
        return {
          variationId: variation?.id ?? null,
          variationOptionId: option?.id ?? null,
        };
      }
    }
  }
  return { variationId: null, variationOptionId: null };
};

const readCartItems = () => {
  if (typeof window === "undefined") return [];
  try {
    const raw = localStorage.getItem(CART_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
};

const writeCartItems = (items) => {
  if (typeof window === "undefined") return;
  try {
    localStorage.setItem(CART_KEY, JSON.stringify(items));
  } catch {
    // Ignore storage errors
  }
};

const getScheduleLabels = (scheduledAt) => {
  if (!scheduledAt) {
    return { dateLabel: "To be scheduled", timeLabel: "To be scheduled" };
  }
  const parts = parseIsoDateTimeParts(scheduledAt);
  if (!parts) {
    return { dateLabel: scheduledAt, timeLabel: "" };
  }
  const [year, month, day] = parts.datePart.split("-").map(Number);
  const [hour, minute] = parts.timePart.split(":").map(Number);
  const parsed = new Date(Date.UTC(year, month - 1, day, hour, minute, 0));
  if (Number.isNaN(parsed.getTime())) {
    return { dateLabel: scheduledAt, timeLabel: "" };
  }
  const dateOptions = {
    weekday: "long",
    month: "short",
    day: "numeric",
    year: "numeric",
    timeZone: "UTC",
  };
  const timeOptions = {
    hour: "2-digit",
    minute: "2-digit",
    timeZone: "UTC",
  };
  return {
    dateLabel: parsed.toLocaleDateString("en-US", dateOptions),
    timeLabel: parsed.toLocaleTimeString("en-US", timeOptions),
  };
};

const formatLocationType = (locationType) => {
  if (!locationType) return "In-person";
  if (locationType === "virtual") return "Virtual";
  if (locationType === "in_person") return "In-person";
  return locationType.toString().replace(/[_-]+/g, " ");
};

const formatPlatformLabel = (platform) => {
  if (!platform) return "Social";
  return platform
    .toString()
    .replace(/[_-]+/g, " ")
    .replace(/\b\w/g, (match) => match.toUpperCase());
};

const getSocialClassName = (platform, styles) => {
  const key = platform?.toString().toLowerCase?.() || "";
  if (key === "x" || key === "twitter") return styles.customerHomeShareX;
  if (key === "facebook") return styles.customerHomeShareFacebook;
  if (key === "linkedin") return styles.customerHomeShareLinkedIn;
  if (key === "whatsapp") return styles.customerHomeShareWhatsApp;
  return styles.customerHomeShareLink;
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

const hasWordsBeyondLimit = (value, maxWords) => {
  if (typeof value !== "string") return false;
  return value.trim().split(/\s+/).filter(Boolean).length > maxWords;
};

const getStoreAboutParagraphs = (description, storeName) => {
  const rawDescription = typeof description === "string" ? description.trim() : "";

  if (!rawDescription) {
    return [
      `${storeName} welcomes customers with a curated storefront, thoughtful presentation, and a simple way to explore everything available in one place.`,
    ];
  }

  const paragraphs = rawDescription
    .split(/\n\s*\n/)
    .map((paragraph) => paragraph.trim())
    .filter(Boolean);

  if (paragraphs.length > 1) {
    return paragraphs;
  }

  const sentences =
    rawDescription.match(/[^.!?]+[.!?]+|[^.!?]+$/g)?.map((sentence) => sentence.trim()) || [];

  if (sentences.length >= 4) {
    const midpoint = Math.ceil(sentences.length / 2);
    return [
      sentences.slice(0, midpoint).join(" "),
      sentences.slice(midpoint).join(" "),
    ].filter(Boolean);
  }

  return [rawDescription];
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
  onServices,
  onViewCart,
  onReadMore,
}) => {
  const rawFooterDescription =
    (typeof storeDescription === "string" && storeDescription.trim()) ||
    "Premium products and services, delivered with care.";
  const footerDescription = truncateWords(rawFooterDescription, FOOTER_DESCRIPTION_WORD_LIMIT);
  const showInlineReadMore =
    Boolean(onReadMore) && hasWordsBeyondLimit(rawFooterDescription, FOOTER_DESCRIPTION_WORD_LIMIT);
  const primaryAddress = addresses[0] || "Available online";
  const quickLinks = [
    showProducts ? { label: "Shop All", onClick: onShopAll } : null,
    showProducts ? { label: "New Arrivals", onClick: onShopAll } : null,
    showProducts ? { label: "Sale", onClick: onShopAll } : null,
    onReadMore ? { label: "About", onClick: onReadMore } : null,
    { label: "Collections", onClick: showProducts ? onShopAll : onServices },
    showServices ? { label: "Book Services", onClick: onServices } : null,
    { label: "Cart", onClick: onViewCart },
  ].filter(Boolean);

  return (
    <footer className={styles.customerHomeFooter}>
      <div className={styles.customerHomeFooterMain}>
        <section className={styles.customerHomeFooterBrand}>
          <h2 className={styles.customerHomeFooterLogo}>{storeName}</h2>
          <p className={styles.customerHomeFooterText}>
            {footerDescription}
            {showInlineReadMore ? (
              <>
                {" "}
                <Button
                  className={styles.customerHomeFooterReadMore}
                  type="button"
                  onClick={onReadMore}
                  unstyled
                >
                  Read more
                </Button>
              </>
            ) : null}
          </p>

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

const ProductDetailLoader = ({ storeLogo, storeName }) => (
  <div className={styles.customerHomeDetailLoader} role="status" aria-live="polite">
    <img
      className={styles.customerHomeDetailLoaderLogo}
      src={storeLogo || storeAvatar}
      alt=""
      aria-hidden="true"
    />
    <div className={styles.customerHomeLoaderText}>
      <span>Preparing product details</span>
      <small>{storeName || "Store"} is getting this product ready</small>
    </div>
  </div>
);

const getServiceBookingMeta = (service) => {
  if (!service) {
    return { name: "", duration: "", price: "" };
  }
  const [namePart, pricePart] = service.title.split(" - ");
  const durationMatch = namePart.match(/\(([^)]+)\)/);
  const name = namePart.replace(/\s*\([^)]*\)\s*/, "").trim();
  return {
    name: name || service.title,
    duration: durationMatch ? durationMatch[1] : "",
    price: pricePart || "",
  };
};

const StorefrontShell = ({
  storeLogo,
  storeBannerImage,
  storeName,
  heroDescription,
  searchTerm,
  onSearchTermChange,
  searchPlaceholder,
  cartCount,
  onHomeClick,
  onViewCart,
  navigationItems,
  heroActionLabel,
  onHeroAction,
  heroReadMoreLabel,
  onHeroReadMore,
  showHeroReadMore = false,
  categoryItems = EMPTY_ARRAY,
  viewItems = EMPTY_ARRAY,
  activeCategoryId,
  onSelectCategory,
  layoutVariant = "default",
  preContent,
  footer,
  children,
}) => {
  const isCompactCollectionsLayout = layoutVariant === "collections";
  const hasSearch = typeof onSearchTermChange === "function";
  const hasSidebar = !isCompactCollectionsLayout && (categoryItems.length || viewItems.length);
  const hasBannerImage = Boolean(storeBannerImage);
  const heroStyle = hasBannerImage
    ? { "--customer-home-banner-image": `url(${JSON.stringify(storeBannerImage)})` }
    : undefined;

  return (
  <section
    className={`${styles.customerHomeShopShell} ${
      isCompactCollectionsLayout ? styles.customerHomeShopShellCompact : ""
    }`}
  >
    <header className={styles.customerHomeShopHeader}>
      <Button
        className={`${styles.customerHomeShopBrand} ${styles.customerHomeShopBrandButton}`}
        type="button"
        onClick={onHomeClick}
        aria-label="Go to home page"
        unstyled
      >
        <img className={styles.customerHomeShopBrandLogo} src={storeLogo} alt={storeName} />
        <span className={styles.customerHomeShopBrandName}>{storeName}</span>
      </Button>

      {navigationItems?.length ? (
        <nav className={styles.customerHomeShopNav} aria-label="Store navigation">
          {navigationItems.map((item) => (
            <Button
              className={`${styles.customerHomeShopNavLink} ${
                item.active ? styles.customerHomeShopNavLinkActive : ""
              }`}
              key={item.id || item.label}
              type="button"
              onClick={item.onClick}
              aria-current={item.active ? "page" : undefined}
              unstyled
            >
              {item.label}
            </Button>
          ))}
        </nav>
      ) : null}

      <div className={styles.customerHomeShopHeaderActions}>
        {hasSearch ? (
          <div className={styles.customerHomeShopSearch}>
            <span className={styles.customerHomeShopSearchIcon} aria-hidden="true">
              <FiSearch />
            </span>
            <input
              className={styles.customerHomeShopSearchInput}
              type="text"
              placeholder={searchPlaceholder}
              value={searchTerm}
              onChange={(event) => onSearchTermChange(event.target.value)}
            />
          </div>
        ) : null}

        <Button
          className={styles.customerHomeShopCartButton}
          type="button"
          onClick={onViewCart}
          aria-label={`Basket (${cartCount || 0} item${cartCount === 1 ? "" : "s"})`}
          unstyled
        >
          <BasketIcon aria-hidden="true" />
          <span className={styles.customerHomeCartBadge}>{cartCount || 0}</span>
        </Button>
      </div>
    </header>

    {!isCompactCollectionsLayout ? (
      <section
        className={`${styles.customerHomeShopHero} ${
          hasBannerImage ? styles.customerHomeShopHeroWithBanner : styles.customerHomeShopHeroDefault
        }`}
        style={heroStyle}
      >
        <div className={styles.customerHomeShopHeroCopy}>
          <h2 className={styles.customerHomeShopHeroTitle}>{storeName}</h2>
          <p className={styles.customerHomeShopHeroText}>
            {heroDescription}
            {onHeroReadMore && showHeroReadMore ? (
              <>
                {" "}
                <Button
                  className={styles.customerHomeShopHeroReadMore}
                  type="button"
                  onClick={onHeroReadMore}
                  unstyled
                >
                  {heroReadMoreLabel || "Read more"}
                </Button>
              </>
            ) : null}
          </p>
          {onHeroAction ? (
            <Button
              className={styles.customerHomeShopHeroButton}
              type="button"
              onClick={onHeroAction}
              unstyled
            >
              {heroActionLabel}
            </Button>
          ) : null}
        </div>
      </section>
    ) : null}

    <div
      className={`${styles.customerHomeShopLayout} ${
        isCompactCollectionsLayout ? styles.customerHomeShopLayoutCompact : ""
      }`}
    >
      {hasSidebar ? (
        <aside className={styles.customerHomeShopSidebar}>
          <div className={styles.customerHomeShopSidebarCard}>
            {categoryItems.length ? (
              <div className={styles.customerHomeShopSidebarSection}>
                <p className={styles.customerHomeShopSidebarTitle}>Categories</p>
                <div className={styles.customerHomeShopCategoryList}>
                  {categoryItems.map((item) => (
                    <Button
                      className={`${styles.customerHomeShopCategoryButton} ${
                        activeCategoryId === item.id ? styles.customerHomeShopCategoryButtonActive : ""
                      }`}
                      key={item.id}
                      type="button"
                      onClick={() => onSelectCategory(item.id)}
                      unstyled
                    >
                      {item.label}
                    </Button>
                  ))}
                </div>
              </div>
            ) : null}

            {viewItems.length ? (
              <div className={styles.customerHomeShopSidebarSection}>
                <p className={styles.customerHomeShopSidebarTitle}>View</p>
                <div className={styles.customerHomeShopCategoryList}>
                  {viewItems.map((item) => (
                    <Button
                      className={`${styles.customerHomeShopCategoryButton} ${
                        item.active ? styles.customerHomeShopCategoryButtonActive : ""
                      }`}
                      key={item.id || item.label}
                      type="button"
                      onClick={item.onClick}
                      aria-current={item.active ? "page" : undefined}
                      unstyled
                    >
                      {item.label}
                    </Button>
                  ))}
                </div>
              </div>
            ) : null}
          </div>
        </aside>
      ) : null}

      <div
        className={`${styles.customerHomeShopMain} ${
          isCompactCollectionsLayout ? styles.customerHomeShopMainCompact : ""
        }`}
      >
        {preContent}
        {children}
        {footer ? (
          <div className={styles.customerHomeShopFooter}>
            {footer}
          </div>
        ) : null}
      </div>
    </div>
  </section>
  );
};

const StoreAboutPage = ({
  storeName,
  storeLogo,
  storeBannerImage,
  storeDescription,
  socialLinks,
  addresses,
  hours,
  showProducts,
  showServices,
  productCollections,
  serviceCollections,
  cartCount,
  onHomeClick,
  onViewCart,
  navigationItems,
  onExploreProducts,
  onExploreServices,
}) => {
  const aboutSections = useMemo(
    () => [
      { id: "story", label: "Story" },
      { id: "offerings", label: "Offerings" },
      { id: "visit", label: "Visit" },
      { id: "connect", label: "Connect" },
    ],
    []
  );
  const [activeSectionId, setActiveSectionId] = useState(aboutSections[0]?.id || "story");
  const sectionRefs = useRef({});
  const aboutParagraphs = useMemo(
    () => getStoreAboutParagraphs(storeDescription, storeName),
    [storeDescription, storeName]
  );
  const heroDescription = truncateWords(
    storeDescription?.trim() ||
      `Learn more about ${storeName}, what the store offers, and how customers can stay connected.`,
    28
  );
  const stats = useMemo(
    () => [
      showProducts
        ? {
            label: "Product collections",
            value: productCollections.length || "0",
          }
        : null,
      showServices
        ? {
            label: "Service collections",
            value: serviceCollections.length || "0",
          }
        : null,
      {
        label: "Store locations",
        value: addresses.length || "Online",
      },
      {
        label: "Social channels",
        value: socialLinks.length || "0",
      },
    ].filter(Boolean),
    [addresses.length, productCollections.length, serviceCollections.length, showProducts, showServices, socialLinks.length]
  );
  const offeringHighlights = useMemo(
    () =>
      [
        showProducts
          ? `Browse ${productCollections.length || "multiple"} curated product collections from one streamlined storefront.`
          : null,
        showServices
          ? `Discover bookable services with scheduling details and a clear path to checkout.`
          : null,
        `Move from discovery to basket with a consistent shopping flow built around ${storeName}.`,
        socialLinks.length
          ? `Stay connected through ${socialLinks.map((link) => link.label).join(", ")} and keep up with the latest updates.`
          : `Reach the store through the storefront experience and available contact details below.`,
      ].filter(Boolean),
    [productCollections.length, showProducts, showServices, socialLinks, storeName]
  );

  const scrollToSection = (sectionId) => {
    setActiveSectionId(sectionId);
    sectionRefs.current?.[sectionId]?.scrollIntoView?.({
      behavior: "smooth",
      block: "start",
    });
  };

  const primaryAction = showProducts
    ? {
        label: "Start shopping",
        onClick: onExploreProducts,
      }
    : showServices
      ? {
          label: "Browse services",
          onClick: onExploreServices,
        }
      : {
          label: "Back to storefront",
          onClick: onHomeClick,
        };

  return (
    <StorefrontShell
      sectionTitle="About"
      storeLogo={storeLogo}
      storeBannerImage={storeBannerImage}
      storeName={storeName}
      heroDescription={heroDescription}
      cartCount={cartCount}
      onHomeClick={onHomeClick}
      onViewCart={onViewCart}
      navigationItems={navigationItems}
      heroActionLabel={primaryAction.label}
      onHeroAction={primaryAction.onClick}
      categoryItems={aboutSections}
      activeCategoryId={activeSectionId}
      onSelectCategory={scrollToSection}
    >
      <div className={styles.customerHomeAboutPage}>
        <section
          className={styles.customerHomeAboutSection}
          ref={(element) => {
            sectionRefs.current.story = element;
          }}
        >
          <div className={styles.customerHomeAboutIntroCard}>
            <span className={styles.customerHomeAboutEyebrow}>About the store</span>
            <h2 className={styles.customerHomeAboutTitle}>Get to know {storeName}</h2>
            <div className={styles.customerHomeAboutNarrative}>
              {aboutParagraphs.map((paragraph, index) => (
                <p key={`${paragraph}-${index}`}>{paragraph}</p>
              ))}
            </div>
          </div>

          {stats.length ? (
            <div className={styles.customerHomeAboutStatsGrid}>
              {stats.map((stat) => (
                <article className={styles.customerHomeAboutStatCard} key={stat.label}>
                  <strong>{stat.value}</strong>
                  <span>{stat.label}</span>
                </article>
              ))}
            </div>
          ) : null}
        </section>

        <div className={styles.customerHomeAboutGrid}>
          <section
            className={styles.customerHomeAboutSectionCard}
            ref={(element) => {
              sectionRefs.current.offerings = element;
            }}
          >
            <span className={styles.customerHomeAboutEyebrow}>What you&apos;ll find</span>
            <h3 className={styles.customerHomeAboutSectionTitle}>Inside the storefront</h3>
            <div className={styles.customerHomeAboutChecklist}>
              {offeringHighlights.map((item) => (
                <div className={styles.customerHomeAboutChecklistItem} key={item}>
                  <span className={styles.customerHomeAboutChecklistDot} aria-hidden="true" />
                  <p>{item}</p>
                </div>
              ))}
            </div>
          </section>

          <section
            className={styles.customerHomeAboutSectionCard}
            ref={(element) => {
              sectionRefs.current.visit = element;
            }}
          >
            <span className={styles.customerHomeAboutEyebrow}>Visit and hours</span>
            <h3 className={styles.customerHomeAboutSectionTitle}>Where the store is available</h3>
            <div className={styles.customerHomeAboutInfoStack}>
              <div className={styles.customerHomeAboutInfoBlock}>
                <h4>Locations</h4>
                {addresses.length ? (
                  addresses.map((address) => <p key={address}>{address}</p>)
                ) : (
                  <p>Available online</p>
                )}
              </div>
              <div className={styles.customerHomeAboutInfoBlock}>
                <h4>Store hours</h4>
                {hours.length ? (
                  hours.map((line) => <p key={line}>{line}</p>)
                ) : (
                  <p>Hours will be shared by the store.</p>
                )}
              </div>
            </div>
          </section>
        </div>

        <section
          className={styles.customerHomeAboutSectionCard}
          ref={(element) => {
            sectionRefs.current.connect = element;
          }}
        >
          <span className={styles.customerHomeAboutEyebrow}>Stay connected</span>
          <h3 className={styles.customerHomeAboutSectionTitle}>Follow {storeName}</h3>
          {socialLinks.length ? (
            <div className={styles.customerHomeAboutSocialGrid}>
              {socialLinks.map((link) => (
                <a
                  className={styles.customerHomeAboutSocialLink}
                  key={link.id}
                  href={link.url}
                  target="_blank"
                  rel="noreferrer"
                >
                  <span className={styles.customerHomeAboutSocialIcon} aria-hidden="true">
                    {getSocialIcon(link.platform)}
                  </span>
                  <span>{link.label}</span>
                </a>
              ))}
            </div>
          ) : (
            <p className={styles.customerHomeAboutEmptyText}>
              Social links will appear here as soon as the store shares them.
            </p>
          )}
        </section>
      </div>
    </StorefrontShell>
  );
};

const ProductPreviewCard = ({
  product,
  index,
  onSelectProduct,
  onAddToCart,
  compact = false,
  layout,
}) => {
  const cardLayout = layout || (compact ? "compact" : "default");
  const isCompactCard = cardLayout === "compact";
  const isCatalogCard = cardLayout === "catalog";
  const variants = Array.isArray(product?.cardVariants) ? product.cardVariants : EMPTY_ARRAY;
  const visibleVariants = variants.slice(0, 5);
  const defaultVariantIndex = Math.max(
    0,
    visibleVariants.findIndex((variant) => variant?.isDefault)
  );
  const defaultVariantImage = visibleVariants[defaultVariantIndex]?.image || null;
  const [activeVariantIndex, setActiveVariantIndex] = useState(defaultVariantIndex);
  const [currentImage, setCurrentImage] = useState(
    defaultVariantImage || product?.image || null
  );
  const [previousImage, setPreviousImage] = useState(null);
  const fadeTimeoutRef = useRef(null);
  const currentImageRef = useRef(currentImage);
  const activeVariant = visibleVariants[activeVariantIndex] || visibleVariants[0] || null;

  useEffect(() => {
    setActiveVariantIndex(defaultVariantIndex);
  }, [defaultVariantIndex, product?.id, product?.image, visibleVariants.length]);

  useEffect(() => {
    const nextImage = defaultVariantImage || product?.image || null;
    currentImageRef.current = nextImage;
    setCurrentImage(nextImage);
    setPreviousImage(null);
    if (fadeTimeoutRef.current) {
      window.clearTimeout(fadeTimeoutRef.current);
      fadeTimeoutRef.current = null;
    }
  }, [defaultVariantImage, defaultVariantIndex, product?.id, product?.image]);

  useEffect(() => {
    if (isCatalogCard || visibleVariants.length <= 1) return undefined;

    const intervalId = window.setInterval(() => {
      setActiveVariantIndex((currentIndex) => (currentIndex + 1) % visibleVariants.length);
    }, PRODUCT_IMAGE_ROTATION_MS);

    return () => window.clearInterval(intervalId);
  }, [isCatalogCard, product?.id, visibleVariants.length]);

  useEffect(
    () => () => {
      if (fadeTimeoutRef.current) {
        window.clearTimeout(fadeTimeoutRef.current);
      }
    },
    []
  );

  useEffect(() => {
    const nextImage = activeVariant?.image || product?.image || null;
    if (!nextImage || nextImage === currentImageRef.current) return undefined;
    if (fadeTimeoutRef.current) {
      window.clearTimeout(fadeTimeoutRef.current);
      fadeTimeoutRef.current = null;
    }

    const preloader = new window.Image();
    let cancelled = false;

    preloader.onload = () => {
      if (cancelled) return;

      const outgoingImage = currentImageRef.current;
      currentImageRef.current = nextImage;
      setPreviousImage(outgoingImage);
      setCurrentImage(nextImage);

      fadeTimeoutRef.current = window.setTimeout(() => {
        setPreviousImage(null);
        fadeTimeoutRef.current = null;
      }, PRODUCT_IMAGE_FADE_MS);
    };

    preloader.onerror = preloader.onload;
    preloader.src = nextImage;

    return () => {
      cancelled = true;
    };
  }, [activeVariant?.image, activeVariantIndex, product?.image]);

  const displayPrice = activeVariant?.price || product?.price;
  const productForSelection = {
    ...product,
    image: currentImage,
    price: displayPrice,
    priceValue: activeVariant?.priceValue ?? product?.priceValue,
  };
  const cartSelection = activeVariant
    ? {
        source: "card",
        label: activeVariant.label || "",
        priceLabel: activeVariant.price || displayPrice || "",
        priceValue:
          activeVariant.priceValue !== undefined && activeVariant.priceValue !== null
            ? activeVariant.priceValue
            : product?.priceValue,
      }
    : undefined;
  const cardClassName = isCatalogCard
    ? styles.customerHomeCatalogProductCard
    : isCompactCard
      ? styles.customerHomeCollectionPreviewCard
      : styles.customerHomeProductCard;
  const imageWrapClassName = isCatalogCard
    ? styles.customerHomeCatalogProductMedia
    : isCompactCard
      ? styles.customerHomeCollectionPreviewImageWrap
      : styles.customerHomeProductImageWrap;
  const imageClassName = isCatalogCard
    ? styles.customerHomeCatalogProductImage
    : isCompactCard
      ? styles.customerHomeCollectionPreviewImage
      : styles.customerHomeProductImage;
  const bodyClassName = isCatalogCard
    ? styles.customerHomeCatalogProductBody
    : isCompactCard
      ? styles.customerHomeCollectionPreviewBody
      : styles.customerHomeProductBody;
  const titleClassName = isCatalogCard
    ? styles.customerHomeCatalogProductTitle
    : isCompactCard
      ? styles.customerHomeCollectionPreviewProductTitle
      : styles.customerHomeProductTitle;
  const descriptionClassName = isCatalogCard
    ? styles.customerHomeCatalogProductDesc
    : isCompactCard
      ? styles.customerHomeCollectionPreviewProductDesc
      : styles.customerHomeProductDesc;
  const priceClassName = isCatalogCard
    ? styles.customerHomeCatalogProductPrice
    : isCompactCard
      ? styles.customerHomeCollectionPreviewPrice
      : styles.customerHomeProductPrice;
  const actionRowClassName = isCatalogCard
    ? styles.customerHomeCatalogProductActionRow
    : isCompactCard
      ? styles.customerHomeCollectionPreviewActionRow
      : styles.customerHomeProductCardActionRow;
  const addToCartClassName = isCatalogCard
    ? styles.customerHomeCatalogProductAddButton
    : isCompactCard
      ? styles.customerHomeCollectionPreviewAddButton
      : styles.customerHomeProductAddButton;
  const catalogCategoryLabel = isCatalogCard ? getCatalogProductCategoryLabel(product) : "";
  const catalogDescription = isCatalogCard ? getCatalogProductDescription(product) : "";
  const catalogBadge = isCatalogCard ? getCatalogProductBadge(product) : "";
  const showVariantDots = !isCatalogCard && visibleVariants.length > 1;
  const addToCartLabel = isCatalogCard ? "Add to Cart" : "Add to cart";

  return (
    <Button
      className={cardClassName}
      key={getProductDisplayKey(product, index)}
      type="button"
      onClick={() => onSelectProduct(productForSelection)}
      unstyled
    >
      <div className={imageWrapClassName}>
        {previousImage ? (
          <img
            className={`${imageClassName} ${styles.customerHomeImageFadeOut}`}
            key={`outgoing-${previousImage}`}
            src={previousImage}
            alt=""
            aria-hidden="true"
          />
        ) : null}
        {currentImage ? (
          <img
            className={`${imageClassName} ${previousImage ? styles.customerHomeImageFadeIn : ""}`}
            key={`current-${currentImage}`}
            src={currentImage}
            alt={product.title}
          />
        ) : null}
        {catalogBadge ? (
          <span className={styles.customerHomeCatalogProductBadge}>{catalogBadge}</span>
        ) : null}
      </div>

      <div className={bodyClassName}>
        {isCatalogCard ? (
          <>
            {catalogCategoryLabel ? (
              <span className={styles.customerHomeCatalogProductCategory}>
                {catalogCategoryLabel}
              </span>
            ) : null}
            <h4 className={titleClassName}>{product.title}</h4>
            <p className={descriptionClassName}>{catalogDescription}</p>
          </>
        ) : (
          <div className={isCompactCard ? undefined : styles.customerHomeProductBodyTop}>
            <div>
              <h4 className={titleClassName}>{product.title}</h4>
              <p className={descriptionClassName}>{product.description}</p>
            </div>
          </div>
        )}

        {showVariantDots ? (
          <div
            className={styles.customerHomeVariantDots}
            aria-label={`${product.title} variants`}
          >
            {visibleVariants.map((variant, variantIndex) => (
              <span
                className={`${styles.customerHomeVariantDot} ${
                  variantIndex === activeVariantIndex ? styles.customerHomeVariantDotActive : ""
                }`}
                key={variant.id || `${variant.label}-${variantIndex}`}
                role="button"
                tabIndex={0}
                aria-label={variant.label}
                aria-pressed={variantIndex === activeVariantIndex}
                onMouseEnter={() => setActiveVariantIndex(variantIndex)}
                onFocus={() => setActiveVariantIndex(variantIndex)}
                onClick={(event) => {
                  event.preventDefault();
                  event.stopPropagation();
                  setActiveVariantIndex(variantIndex);
                }}
                onKeyDown={(event) => {
                  if (event.key !== "Enter" && event.key !== " ") return;
                  event.preventDefault();
                  event.stopPropagation();
                  setActiveVariantIndex(variantIndex);
                }}
              >
                {variant.image ? <img src={variant.image} alt="" aria-hidden="true" /> : null}
              </span>
            ))}
          </div>
        ) : null}

        <div className={actionRowClassName}>
          <span className={priceClassName}>{displayPrice}</span>
          {onAddToCart ? (
            <span
              className={addToCartClassName}
              role="button"
              tabIndex={0}
              aria-label={`Add ${product.title} to cart`}
              onClick={(event) => {
                event.preventDefault();
                event.stopPropagation();
                onAddToCart(productForSelection, 1, cartSelection);
              }}
              onKeyDown={(event) => {
                if (event.key !== "Enter" && event.key !== " ") return;
                event.preventDefault();
                event.stopPropagation();
                onAddToCart(productForSelection, 1, cartSelection);
              }}
            >
              {addToCartLabel}
            </span>
          ) : null}
        </div>
      </div>
    </Button>
  );
};

const ProductCollectionsLanding = ({
  collections,
  categories,
  onSelectCollection,
  onSelectProduct,
  onAddToCart,
  onViewAllProducts,
  onHomeClick,
  onViewCart,
  sectionTitle,
  storeLogo,
  storeBannerImage,
  storeName,
  storeDescription,
  cartCount,
  navigationItems,
  navigationMode,
  onProductNavModeChange,
  onReadMore,
  showReadMore,
}) => {
  const [searchTerm, setSearchTerm] = useState("");
  const [activeCollectionId, setActiveCollectionId] = useState("all");

  const categoryFilters = useMemo(() => {
    const fetchedCategories = Array.isArray(categories) ? categories : EMPTY_ARRAY;
    const fallbackCategories = collections.flatMap((collection) =>
      (Array.isArray(collection?.products) ? collection.products : EMPTY_ARRAY)
        .map((product) => getProductCategoryLabel(product))
        .filter(Boolean)
    );
    const source = fetchedCategories.length ? fetchedCategories : fallbackCategories;
    const seen = new Set();

    return [
      { id: "all", label: "All" },
      ...source.reduce((items, category) => {
        const label = category?.toString().trim();
        const normalized = normalizeCategoryFilterValue(label);
        if (!label || !normalized || seen.has(normalized)) return items;
        seen.add(normalized);
        items.push({ id: normalized, label });
        return items;
      }, []),
    ];
  }, [categories, collections]);

  useEffect(() => {
    if (navigationMode === "shop") {
      setActiveCollectionId("all");
      return;
    }

    if (navigationMode === "collections" && activeCollectionId === "all") {
      setActiveCollectionId(categoryFilters[1]?.id || "all");
    }
  }, [activeCollectionId, categoryFilters, navigationMode]);

  const visibleCollections = useMemo(() => {
    const normalizedQuery = searchTerm.trim().toLowerCase();
    const normalizedCategory = normalizeCategoryFilterValue(activeCollectionId);

    return collections
      .map((collection) => {
        const matchingProducts = collection.products.filter((product) => {
          const matchesCategory =
            normalizedCategory === "all" ||
            normalizeCategoryFilterValue(getProductCategoryLabel(product)) === normalizedCategory;
          if (!matchesCategory) return false;

          if (!normalizedQuery) return true;

          return [
            product?.title,
            product?.description,
            product?.price,
            getProductCategoryLabel(product),
            product?.sku,
          ]
            .filter(Boolean)
            .join(" ")
            .toLowerCase()
            .includes(normalizedQuery);
        });

        return {
          ...collection,
          visibleProducts: matchingProducts,
          previewItems: matchingProducts.slice(0, 4),
        };
      })
      .filter((collection) => collection.visibleProducts.length);
  }, [activeCollectionId, collections, searchTerm]);

  const heroDescription = storeDescription?.trim() || "Discover curated products from this store.";
  const featuredCollection = collections[0] || null;
  const viewItems = useMemo(() => {
    const servicesItem = navigationItems?.find((item) => item.id === "services");

    return [
      {
        id: "products",
        label: "Products",
        active: true,
        onClick: () => {
          setActiveCollectionId("all");
          onProductNavModeChange?.("shop");
        },
      },
      servicesItem
        ? {
            id: "services",
            label: "Services",
            active: false,
            onClick: servicesItem.onClick,
          }
        : null,
    ].filter(Boolean);
  }, [navigationItems, onProductNavModeChange]);

  return (
    <StorefrontShell
      sectionTitle={sectionTitle}
      storeLogo={storeLogo}
      storeBannerImage={storeBannerImage}
      storeName={storeName}
      heroDescription={heroDescription}
      searchTerm={searchTerm}
      onSearchTermChange={setSearchTerm}
      searchPlaceholder="Search products"
      cartCount={cartCount}
      onHomeClick={onHomeClick}
      onViewCart={onViewCart}
      navigationItems={navigationItems}
      heroReadMoreLabel="Read more"
      onHeroReadMore={onReadMore}
      showHeroReadMore={showReadMore}
      heroActionLabel="Shop collection"
      onHeroAction={featuredCollection ? () => onSelectCollection(featuredCollection) : null}
      categoryItems={categoryFilters}
      viewItems={viewItems}
      activeCategoryId={activeCollectionId}
      onSelectCategory={(categoryId) => {
        setActiveCollectionId(categoryId);
        onProductNavModeChange?.(categoryId === "all" ? "shop" : "collections");
      }}
      footer={
        onViewAllProducts ? (
          <Button
            className={`${styles.customerHomeViewAllButton} m-3`}
            type="button"
            onClick={onViewAllProducts}
            unstyled
          >
            View all products
          </Button>
        ) : null
      }
    >
      <div className={styles.customerHomeCollectionLanding}>
        <div className={styles.customerHomeCollectionLandingHeader}>
          <h2 className={styles.customerHomeSectionTitle}>{sectionTitle}</h2>
          {searchTerm ? (
            <span className={styles.customerHomeCollectionLandingMeta}>
              Search results for "{searchTerm}"
            </span>
          ) : null}
        </div>

        <div className={styles.customerHomeCollectionList}>
          {visibleCollections.length ? visibleCollections.map((collection) => {
            const previewItems = Array.isArray(collection?.previewItems)
              ? collection.previewItems
              : collection?.products?.slice(0, 4) || EMPTY_ARRAY;

            return (
              <section
                className={styles.customerHomeCollectionPreviewSection}
                key={collection.id || collection.title}
              >
                <div className={styles.customerHomeCollectionPreviewHeader}>
                  <div className={styles.customerHomeCollectionPreviewHeading}>
                    <h3 className={styles.customerHomeCollectionPreviewTitle}>{collection.title}</h3>
                    <span className={styles.customerHomeCollectionPreviewCount}>
                      {collection.count}
                    </span>
                  </div>

                  <Button
                    className={styles.customerHomeCollectionPreviewAction}
                    type="button"
                    onClick={() => onSelectCollection(collection)}
                    unstyled
                  >
                    See all
                  </Button>
                </div>

                <div className={styles.customerHomeCollectionPreviewGrid}>
                  {previewItems.map((product, index) => (
                    <ProductPreviewCard
                      compact
                      key={getProductDisplayKey(product, index)}
                      product={product}
                      index={index}
                      onSelectProduct={onSelectProduct}
                      onAddToCart={onAddToCart}
                    />
                  ))}
                </div>
              </section>
            );
          }) : (
            <div className={styles.customerHomeEmptyState}>
              <p className={styles.customerHomeEmptyTitle}>No matching products</p>
              <p className={styles.customerHomeEmptyText}>
                Try another collection or search term.
              </p>
            </div>
          )}
        </div>

      </div>
    </StorefrontShell>
  );
};

const ServiceCollectionsLanding = ({
  collections,
  onSelectCollection,
  onSelectService,
  onHomeClick,
  onViewCart,
  sectionTitle,
  storeLogo,
  storeBannerImage,
  storeName,
  storeDescription,
  cartCount,
  navigationItems,
  onReadMore,
  showReadMore,
}) => {
  const [searchTerm, setSearchTerm] = useState("");
  const [activeCollectionId, setActiveCollectionId] = useState("all");

  const collectionFilters = useMemo(
    () => [
      { id: "all", label: "All" },
      ...collections.map((collection) => ({
        id: collection.id || collection.title,
        label: collection.title,
      })),
    ],
    [collections]
  );

  const visibleCollections = useMemo(() => {
    const normalizedQuery = searchTerm.trim().toLowerCase();

    return collections
      .filter((collection) =>
        activeCollectionId === "all"
          ? true
          : (collection.id || collection.title) === activeCollectionId
      )
      .map((collection) => {
        const matchingServices = normalizedQuery
          ? collection.services.filter((service) =>
              [
                service?.name,
                service?.title,
                service?.description,
                service?.category,
                service?.priceLabel,
              ]
                .filter(Boolean)
                .join(" ")
                .toLowerCase()
                .includes(normalizedQuery)
            )
          : collection.services;

        return {
          ...collection,
          visibleServices: matchingServices,
          previewItems: matchingServices.slice(0, 4),
        };
      })
      .filter((collection) => collection.visibleServices.length);
  }, [activeCollectionId, collections, searchTerm]);

  const heroDescription =
    storeDescription?.trim() || "Book popular services and explore every collection from one place.";
  const featuredCollection = collections[0] || null;
  const viewItems = useMemo(() => {
    const productsItem =
      navigationItems?.find((item) => item.id === "shop") ||
      navigationItems?.find((item) => item.id === "collections");

    return [
      productsItem
        ? {
            id: "products",
            label: "Products",
            active: false,
            onClick: productsItem.onClick,
          }
        : null,
      {
        id: "services",
        label: "Services",
        active: true,
        onClick: () => setActiveCollectionId("all"),
      },
    ].filter(Boolean);
  }, [navigationItems]);

  return (
    <StorefrontShell
      sectionTitle={sectionTitle}
      storeLogo={storeLogo}
      storeBannerImage={storeBannerImage}
      storeName={storeName}
      heroDescription={heroDescription}
      searchTerm={searchTerm}
      onSearchTermChange={setSearchTerm}
      searchPlaceholder="Search services"
      cartCount={cartCount}
      onHomeClick={onHomeClick}
      onViewCart={onViewCart}
      navigationItems={navigationItems}
      heroReadMoreLabel="Read more"
      onHeroReadMore={onReadMore}
      showHeroReadMore={showReadMore}
      heroActionLabel="View services"
      onHeroAction={featuredCollection ? () => onSelectCollection(featuredCollection) : null}
      categoryItems={collectionFilters}
      viewItems={viewItems}
      activeCategoryId={activeCollectionId}
      onSelectCategory={setActiveCollectionId}
    >
      <div className={styles.customerHomeCollectionLanding}>
        <div className={styles.customerHomeCollectionLandingHeader}>
          <h2 className={styles.customerHomeSectionTitle}>{sectionTitle}</h2>
          {searchTerm ? (
            <span className={styles.customerHomeCollectionLandingMeta}>
              Search results for "{searchTerm}"
            </span>
          ) : null}
        </div>

        <div className={styles.customerHomeCollectionList}>
          {visibleCollections.length ? visibleCollections.map((collection) => (
            <section
              className={styles.customerHomeCollectionPreviewSection}
              key={collection.id || collection.title}
            >
              <div className={styles.customerHomeCollectionPreviewHeader}>
                <div className={styles.customerHomeCollectionPreviewHeading}>
                  <h3 className={styles.customerHomeCollectionPreviewTitle}>{collection.title}</h3>
                  <span className={styles.customerHomeCollectionPreviewCount}>
                    {collection.count}
                  </span>
                </div>

                <Button
                  className={styles.customerHomeCollectionPreviewAction}
                  type="button"
                  onClick={() => onSelectCollection(collection)}
                  unstyled
                >
                  See all
                </Button>
              </div>

              <div className={styles.customerHomeCollectionPreviewGrid}>
                {collection.previewItems.map((service, index) => (
                  <Button
                    className={`${styles.customerHomeCollectionPreviewCard} ${styles.customerHomeCollectionPreviewCardService}`}
                    key={`${service.id || service.title}-${index}`}
                    type="button"
                    onClick={() => onSelectService(service)}
                    unstyled
                  >
                    <div className={styles.customerHomeCollectionPreviewImageWrap}>
                      <img
                        className={styles.customerHomeCollectionPreviewImage}
                        src={service.image}
                        alt={service.name || service.title}
                      />
                    </div>

                    <div className={styles.customerHomeCollectionPreviewBody}>
                      <h4 className={styles.customerHomeCollectionPreviewProductTitle}>
                        {service.name || service.title}
                      </h4>
                      <p className={styles.customerHomeCollectionPreviewProductDesc}>
                        {service.description}
                      </p>
                      <span className={styles.customerHomeCollectionPreviewServiceCta}>
                        {service.cta}
                      </span>
                    </div>
                  </Button>
                ))}
              </div>
            </section>
          )) : (
            <div className={styles.customerHomeEmptyState}>
              <p className={styles.customerHomeEmptyTitle}>No matching services</p>
              <p className={styles.customerHomeEmptyText}>
                Try another collection or search term.
              </p>
            </div>
          )}
        </div>
      </div>
    </StorefrontShell>
  );
};

const AllProductsCatalogView = ({
  collection,
  productCollections,
  onBack,
  onSelectProduct,
  onAddToCart,
  onHomeClick,
  onViewCart,
  storeLogo,
  storeName,
  navigationItems,
  cartCount,
}) => {
  const [searchTerm, setSearchTerm] = useState("");
  const [activeCollectionId, setActiveCollectionId] = useState("all");
  const [sortMode, setSortMode] = useState("newest");

  const productFilterChips = useMemo(
    () => [
      { id: "all", label: "All" },
      ...(Array.isArray(productCollections) ? productCollections : EMPTY_ARRAY)
        .filter((entry) => Array.isArray(entry?.products) && entry.products.length)
        .map((entry, entryIndex) => ({
          id: (entry?.id || entry?.title || `collection-${entryIndex}`).toString().trim(),
          label: entry?.title || "Products",
        })),
    ],
    [productCollections]
  );

  const allProducts = useMemo(() => {
    const mergedProducts = buildAllProductsCatalogEntries(productCollections);
    if (mergedProducts.length) return mergedProducts;
    return Array.isArray(collection?.products) ? collection.products : EMPTY_ARRAY;
  }, [collection?.products, productCollections]);

  const visibleProducts = useMemo(() => {
    const normalizedQuery = searchTerm.trim().toLowerCase();
    const filteredProducts = allProducts.filter((product) => {
      if (
        activeCollectionId !== "all" &&
        product?.catalogCollectionId !== activeCollectionId
      ) {
        return false;
      }

      const searchableText = [
        product?.title,
        getCatalogProductCategoryLabel(product),
        getCatalogProductDescription(product),
        product?.catalogCollectionTitle,
        product?.price,
        product?.sku,
      ]
        .filter(Boolean)
        .join(" ")
        .toLowerCase();

      return !normalizedQuery || searchableText.includes(normalizedQuery);
    });

    const indexedProducts = filteredProducts.map((product, originalIndex) => ({
      product,
      originalIndex,
    }));

    const sortedProducts = [...indexedProducts].sort((left, right) => {
      const a = left.product;
      const b = right.product;

      if (sortMode === "alphabetical") {
        return (a?.title || "").toString().localeCompare((b?.title || "").toString());
      }

      if (sortMode === "price_asc" || sortMode === "price_desc") {
        const priceA = getCollectionProductSortPrice(a);
        const priceB = getCollectionProductSortPrice(b);
        if (priceA !== null && priceB !== null && priceA !== priceB) {
          return sortMode === "price_asc" ? priceA - priceB : priceB - priceA;
        }
        if (priceA !== null && priceB === null) return -1;
        if (priceA === null && priceB !== null) return 1;
      }

      if (sortMode === "newest" || sortMode === "oldest") {
        const dateA = getCollectionProductSortDate(a);
        const dateB = getCollectionProductSortDate(b);
        if (dateA !== null && dateB !== null && dateA !== dateB) {
          return sortMode === "newest" ? dateB - dateA : dateA - dateB;
        }
      }

      return left.originalIndex - right.originalIndex;
    });

    return sortedProducts.map(({ product }) => product);
  }, [activeCollectionId, allProducts, searchTerm, sortMode]);

  const productsMetaLabel = `${visibleProducts.length} product${
    visibleProducts.length === 1 ? "" : "s"
  }`;

  const sortOptions = [
    { id: "newest", label: "Newest First" },
    { id: "oldest", label: "Oldest First" },
    { id: "price_asc", label: "Price: Low to High" },
    { id: "price_desc", label: "Price: High to Low" },
    { id: "alphabetical", label: "Alphabetical" },
  ];

  return (
    <StorefrontShell
      layoutVariant="collections"
      sectionTitle="All Products"
      storeLogo={storeLogo}
      storeName={storeName}
      heroDescription="Browse every product in one place."
      searchTerm={searchTerm}
      onSearchTermChange={setSearchTerm}
      searchPlaceholder="Search all products"
      cartCount={cartCount}
      onHomeClick={onHomeClick}
      onViewCart={onViewCart}
      navigationItems={navigationItems}
      heroActionLabel="Browse products"
      onHeroAction={null}
      categoryItems={EMPTY_ARRAY}
      activeCategoryId="all"
      onSelectCategory={() => {}}
      preContent={
        <div className={styles.customerHomeAllProductsIntro}>
          <div className={styles.customerHomeCollectionsBreadcrumb}>
            <Button
              className={styles.customerHomeCollectionsBreadcrumbHome}
              type="button"
              onClick={onBack}
              unstyled
            >
              Home
            </Button>
            <span>/</span>
            <span>All Products</span>
          </div>

          <div className={styles.customerHomeCollectionsTitleRow}>
            <h2 className={styles.customerHomeCollectionsTitle}>All Products</h2>
            <span className={styles.customerHomeCollectionsMeta}>{productsMetaLabel}</span>
          </div>

          <div className={styles.customerHomeAllProductsToolbar}>
            <div className={styles.customerHomeAllProductsFilters}>
              {productFilterChips.map((chip) => (
                <Button
                  key={chip.id}
                  className={`${styles.customerHomeCollectionsFilterChip} ${
                    activeCollectionId === chip.id
                      ? styles.customerHomeCollectionsFilterChipActive
                      : ""
                  }`}
                  type="button"
                  onClick={() => setActiveCollectionId(chip.id)}
                  aria-current={activeCollectionId === chip.id ? "page" : undefined}
                  unstyled
                >
                  <span>{chip.label}</span>
                </Button>
              ))}
            </div>

            <label className={styles.customerHomeAllProductsSortField}>
              <select
                className={styles.customerHomeAllProductsSortSelect}
                value={sortMode}
                onChange={(event) => setSortMode(event.target.value)}
                aria-label="Sort products"
              >
                {sortOptions.map((option) => (
                  <option key={option.id} value={option.id}>
                    {option.label}
                  </option>
                ))}
              </select>
            </label>
          </div>
        </div>
      }
    >
      <div className={styles.customerHomeAllProductsCatalog}>
        <div className={styles.customerHomeCatalogGrid}>
          {visibleProducts.map((product, index) => (
            <ProductPreviewCard
              key={getProductDisplayKey(product, index)}
              product={product}
              index={index}
              onSelectProduct={onSelectProduct}
              onAddToCart={onAddToCart}
              compact
            />
          ))}
        </div>
        {!visibleProducts.length ? (
          <div className={styles.customerHomeEmptyState}>
            <p className={styles.customerHomeEmptyTitle}>No matching products</p>
            <p className={styles.customerHomeEmptyText}>
              Try a different collection or search term.
            </p>
          </div>
        ) : null}
      </div>
    </StorefrontShell>
  );
};

const CollectionDetailView = ({
  collection,
  onHomeClick,
  onSelectProduct,
  onAddToCart,
  storeLogo,
  storeName,
  productCollections = EMPTY_ARRAY,
  onViewCart,
  cartCount = 0,
  navigationItems = EMPTY_ARRAY,
}) => {
  const isAllProductsOverview =
    (collection?.title || "").trim().toLowerCase() === "all products";
  const [searchTerm, setSearchTerm] = useState("");

  const filteredProducts = useMemo(() => {
    const normalizedQuery = searchTerm.trim().toLowerCase();
    const sourceProducts = Array.isArray(collection.products) ? collection.products : EMPTY_ARRAY;
    return sourceProducts.filter((product) => {
      const searchableText = [
        product?.title,
        product?.description,
        product?.price,
        product?.sku,
        product?.category,
      ]
        .filter(Boolean)
        .join(" ")
        .toLowerCase();

      return !normalizedQuery || searchableText.includes(normalizedQuery);
    });
  }, [collection.products, searchTerm]);

  if (isAllProductsOverview) {
    return (
      <AllProductsCatalogView
        collection={collection}
        productCollections={productCollections}
        onBack={onHomeClick}
        onSelectProduct={onSelectProduct}
        onAddToCart={onAddToCart}
        onHomeClick={onHomeClick}
        onViewCart={onViewCart}
        storeLogo={storeLogo}
        storeName={storeName}
        navigationItems={navigationItems}
        cartCount={cartCount}
      />
    );
  }

  return (
    <StorefrontShell
      layoutVariant="collections"
      sectionTitle={collection.title || "Collection"}
      storeLogo={storeLogo}
      storeName={storeName}
      heroDescription={`Browse products in ${collection.title || "this collection"}.`}
      searchTerm={searchTerm}
      onSearchTermChange={setSearchTerm}
      searchPlaceholder="Search this collection"
      cartCount={cartCount}
      onHomeClick={onHomeClick}
      onViewCart={onViewCart}
      navigationItems={navigationItems}
      heroActionLabel="Browse collection"
      onHeroAction={null}
      categoryItems={EMPTY_ARRAY}
      activeCategoryId="all"
      onSelectCategory={() => {}}
      preContent={
        <>
          <div className={styles.customerHomeCollectionMeta}>
            <h2 className={styles.customerHomeSectionTitle}>{collection.title}</h2>
            <span className={styles.customerHomeCollectionCountMeta}>
              {filteredProducts.length} product{filteredProducts.length === 1 ? "" : "s"}
            </span>
          </div>
        </>
      }
    >
      <section className={styles.customerHomeCollectionDetail}>
        <div className={styles.customerHomeProductGrid}>
          {filteredProducts.map((product) => (
            <ProductPreviewCard
              key={product.id || product.title}
              product={product}
              onSelectProduct={onSelectProduct}
              onAddToCart={onAddToCart}
            />
          ))}
        </div>
        {!filteredProducts.length && (
          <div className={styles.customerHomeEmptyState}>
            <p className={styles.customerHomeEmptyTitle}>No matching products</p>
            <p className={styles.customerHomeEmptyText}>
              Try a different product name or keyword.
            </p>
          </div>
        )}
      </section>
    </StorefrontShell>
  );
};

const ServiceCollectionDetailView = ({ collection, onBack, onSelectService }) => {
  return (
    <section className={styles.customerHomeCollectionDetail}>
      <header className={styles.customerHomeDetailHeader}>
        <Button
          className={styles.customerHomeBackButton}
          type="button"
          onClick={onBack}
          aria-label="Back to collections"
          unstyled
        >
          ←
        </Button>
        <span className={styles.customerHomeDetailTitle}>{collection.title}</span>
      </header>

      <div className={styles.customerHomeCollectionMeta}>
        <h2 className={styles.customerHomeSectionTitle}>{collection.title}</h2>
        <span className={styles.customerHomeCollectionCountMeta}>
          {collection.services.length} Service{collection.services.length === 1 ? "" : "s"}
        </span>
      </div>

      <div className={styles.customerHomeServiceList}>
        {collection.services.map((item, index) => (
          <Button
            className={styles.customerHomeServiceCard}
            key={`${item.id ?? item.title ?? "service"}-${index}`}
            type="button"
            onClick={() => onSelectService(item)}
            unstyled
          >
            <img
              className={styles.customerHomeServiceImage}
              src={item.image}
              alt={item.title}
            />
            <div className={styles.customerHomeServiceText}>
              <span className={styles.customerHomeServiceTitle}>{item.title}</span>
              <span className={styles.customerHomeServiceCta}>{item.cta}</span>
            </div>
            <span className={styles.customerHomeServiceMenu} aria-hidden="true">
              ...
            </span>
          </Button>
        ))}
      </div>
    </section>
  );
};

const ServiceDetailView = ({ service, onBack, onBook, storeName, shareOptions = [] }) => {
  const bookingMeta = getServiceBookingMeta(service);
  const serviceAvailability = normalizeAvailability(service?.availability);
  const availableDayLabels = Object.entries(serviceAvailability)
    .filter(([, details]) => details?.available)
    .map(([day, details]) => {
      const slots = Array.isArray(details?.time_slots) ? details.time_slots : [];
      return {
        day,
        slots,
      };
    });
  const serviceName = bookingMeta.name || service?.name || service?.title || "Service";
  const servicePrice = bookingMeta.price || service?.priceLabel || formatNaira(service?.price);
  const serviceDuration = bookingMeta.duration || service?.duration || "";
  const locationLabel = formatLocationType(service?.locationType);
  const description =
    [service?.description, service?.raw?.description, service?.category]
      .find((value) => typeof value === "string" && value.trim()) ||
    "Service details available on request.";
  const metaRows = [
    { label: "Duration", value: serviceDuration || "Schedule on request" },
    { label: "Category", value: service?.category },
  ].filter((row) => row.value !== null && row.value !== undefined && row.value !== "");

  return (
    <section className={styles.customerHomeProductDetail}>
      <header className={styles.customerHomeProductHeader}>
        <Button
          className={styles.customerHomeBackButton}
          type="button"
          onClick={onBack}
          aria-label="Back to services"
          unstyled
        >
          ←
        </Button>
        <span className={styles.customerHomeProductHeaderTitle}>
          {storeName || "Service Details"}
        </span>
        <span className={styles.customerHomeHeaderSpacer} aria-hidden="true" />
      </header>

      <div className={styles.customerHomeProductMain}>
        <div className={styles.customerHomeProductMedia}>
          <div className={styles.customerHomeProductHero}>
            <img src={service?.image} alt={serviceName} />
          </div>
        </div>

        <div className={styles.customerHomeProductInfo}>
          <div>
            <h2 className={styles.customerHomeProductTitleLarge}>{serviceName}</h2>
          </div>
          <div className={styles.customerHomeProductPriceLarge}>
            {servicePrice || "Contact for price"}
          </div>
          <div className={styles.customerHomeDetailDivider} />

          <div className={styles.customerHomeProductMeta}>
            {metaRows.map((row) => (
              <div key={row.label} className={styles.customerHomeProductMetaRow}>
                <span className={styles.customerHomeProductMetaLabel}>{row.label}</span>
                <span className={styles.customerHomeProductMetaValue}>{row.value}</span>
              </div>
            ))}
          </div>

          <div className={`${styles.customerHomeDetailGroup} ${styles.customerHomeServiceDetailSection}`}>
            <span className={styles.customerHomeDetailLabel}>About this service</span>
            <p className={styles.customerHomeProductDescLarge}>{description}</p>
          </div>

          <div className={`${styles.customerHomeDetailGroup} ${styles.customerHomeServiceDetailSection}`}>
            <span className={styles.customerHomeDetailLabel}>Availability</span>
            {availableDayLabels.length ? (
              <div className={styles.customerHomeAvailability}>
                {availableDayLabels.map(({ day, slots }) => (
                  <div key={day} className={styles.customerHomeAvailabilityRow}>
                    <span className={styles.customerHomeAvailabilityDay}>{day}</span>
                    <div className={styles.customerHomeAvailabilitySlots}>
                      {slots.length ? (
                        slots.map((slot) => (
                          <span
                            key={`${service?.id || serviceName}-${day}-${slot}`}
                            className={styles.customerHomeAvailabilitySlot}
                          >
                            {slot}
                          </span>
                        ))
                      ) : (
                        <span className={styles.customerHomeAvailabilityStatus}>
                          Available
                        </span>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <p className={styles.customerHomeProductDescLarge}>
                Availability will be confirmed when you book.
              </p>
            )}
          </div>

          <div className={`${styles.customerHomeDetailGroup} ${styles.customerHomeServiceDetailSection}`}>
            <span className={styles.customerHomeDetailLabel}>Location</span>
            <p className={styles.customerHomeProductDescLarge}>{locationLabel}</p>
          </div>

          <Button
            className={styles.customerHomeAddToCartButton}
            type="button"
            onClick={onBook}
            unstyled
          >
            Book Now
          </Button>

          {shareOptions.length > 0 && (
            <div className={styles.customerHomeShareRow}>
              {shareOptions.map((option) => (
                <a
                  key={option.id}
                  className={`${styles.customerHomeShareButton} ${option.className}`}
                  href={option.url}
                  target="_blank"
                  rel="noreferrer"
                  aria-label={option.label}
                >
                  <span className={styles.customerHomeShareIcon}>{option.icon}</span>
                </a>
              ))}
            </div>
          )}
        </div>
      </div>
    </section>
  );
};

const ProductDetailView = ({
  product,
  onBack,
  storeName,
  cartCount = 0,
  onAddToCart,
  onViewCart,
  isInCart = false,
}) => {
  const [quantity, setQuantity] = useState(1);
  const [activeDescriptionTab, setActiveDescriptionTab] = useState("description");
  const variationGroups = useMemo(
    () =>
      sortByOrder(product?.variations).map((variation) => ({
        ...variation,
        options: sortByOrder(variation?.options).filter((option) => option?.is_available !== 0),
      })),
    [product?.variations]
  );
  const initialVariationSelections = useMemo(
    () =>
      variationGroups.reduce((acc, variation) => {
        const defaultOption =
          variation.options.find((option) => option?.is_default) || variation.options[0];
        if (defaultOption?.id !== undefined && defaultOption?.id !== null) {
          acc[variation.id] = defaultOption.id;
        }
        return acc;
      }, {}),
    [variationGroups]
  );
  const [selectedVariationOptions, setSelectedVariationOptions] = useState(
    () => initialVariationSelections
  );
  const primaryVariation = variationGroups[0] || null;
  const primarySelectedOption =
    primaryVariation?.options.find(
      (option) => option?.id === selectedVariationOptions?.[primaryVariation?.id]
    ) ||
    primaryVariation?.options[0] ||
    null;
  const [activeImage, setActiveImage] = useState(
    () => primarySelectedOption?.image_url || product?.image
  );
  const carouselRef = React.useRef(null);
  const thumbRefs = React.useRef({});
  const dragStateRef = React.useRef({
    isDragging: false,
    startX: 0,
    scrollLeft: 0,
  });
  const variationImages = useMemo(() => {
    const images = [];
    if (!variationGroups.length) return images;
    variationGroups.forEach((variation) => {
      variation.options.forEach((option) => {
        if (option?.image_url) {
          images.push({
            id: option.id || `${variation.id || variation.variation_name}-${option.option_value}`,
            src: option.image_url,
            alt: option.option_display_name || option.option_value || "Variation",
            variationId: variation.id,
            optionId: option.id,
          });
        }
      });
    });
    return images;
  }, [variationGroups]);
  useEffect(() => {
    setActiveImage(primarySelectedOption?.image_url || product?.image);
  }, [primarySelectedOption?.image_url, product?.image, product?.id]);
  const description =
    [
      product?.description,
      product?.product_description,
      product?.short_description,
      product?.category,
      product?.details,
    ].find((value) => typeof value === "string" && value.trim()) ||
    "Product details available.";
  const baseProductPrice = parseAmount(product?.price);
  const selectedVariationEntries = useMemo(
    () => getSelectedVariationEntries(variationGroups, selectedVariationOptions),
    [variationGroups, selectedVariationOptions]
  );
  const selectedOptions = selectedVariationEntries
    .map((entry) => {
      const variation = variationGroups.find((group) => group?.id === entry.variationId);
      const option = variation?.options?.find((item) => item?.id === entry.optionId);
      return option ? { ...entry, option, variation } : null;
    })
    .filter(Boolean);
  const selectedOptionsComplete =
    variationGroups.length === 0 ||
    variationGroups.every((variation) =>
      variation?.options?.some((option) => option?.id === selectedVariationOptions?.[variation?.id])
    );
  const selectedOptionPriceAdjustment = selectedOptions.reduce(
    (total, entry) => total + getOptionPriceAdjustment(entry.option),
    0
  );
  const selectedOptionStocks = selectedOptions
    .map((entry) => getOptionStock(entry.option))
    .filter((stock) => stock !== null);
  const selectedStock =
    selectedOptionStocks.length > 0
      ? Math.min(...selectedOptionStocks)
      : Number.isFinite(Number(product?.stock))
        ? Number(product.stock)
        : null;
  const allVariationPrices = variationGroups.flatMap((variation) =>
    variation.options.map((option) => {
      if (baseProductPrice === null && getOptionPriceAdjustment(option) === 0) return null;
      return (baseProductPrice || 0) + getOptionPriceAdjustment(option);
    })
  );
  const resolvedVariationPrice =
    baseProductPrice !== null || selectedOptionPriceAdjustment
      ? (baseProductPrice || 0) + selectedOptionPriceAdjustment
      : null;
  const resolvedVariationPriceLabel =
    selectedOptionsComplete && resolvedVariationPrice !== null
      ? formatNaira(resolvedVariationPrice)
      : getPriceRangeLabel(allVariationPrices, product?.price || "Contact for price");
  const priceNote = variationGroups.length
    ? selectedOptionsComplete
      ? selectedVariationEntries.map((entry) => entry.optionLabel).join(" · ")
      : "Price may vary by selected options"
    : "Ready to add to cart";
  const selectedSku =
    selectedOptions.map((entry) => entry.option?.sku).find(Boolean) || product?.sku || "";
  const selectedBarcode =
    selectedOptions.map((entry) => entry.option?.barcode).find(Boolean) || product?.barcode || "";
  const resolvedSelectedVariantId =
    selectedOptions.length > 1 ? resolveSelectedVariantId(product, selectedOptions) : null;
  const stockState =
    !selectedOptionsComplete
      ? "pending"
      : selectedStock === null
        ? "unknown"
        : selectedStock <= 0
          ? "out"
          : selectedStock < 5
            ? "low"
            : "in";

  const scrollThumbIntoView = (thumbId) => {
    const el = thumbRefs.current?.[thumbId];
    if (!el || !el.scrollIntoView) return;
    el.scrollIntoView({ behavior: "smooth", inline: "center", block: "nearest" });
  };

  const handleCarouselPointerDown = (event) => {
    if (!carouselRef.current) return;
    dragStateRef.current.isDragging = true;
    dragStateRef.current.startX = event.clientX;
    dragStateRef.current.scrollLeft = carouselRef.current.scrollLeft;
    carouselRef.current.setPointerCapture?.(event.pointerId);
  };

  const handleCarouselPointerMove = (event) => {
    if (!carouselRef.current || !dragStateRef.current.isDragging) return;
    const delta = event.clientX - dragStateRef.current.startX;
    carouselRef.current.scrollLeft = dragStateRef.current.scrollLeft - delta;
  };

  const handleCarouselPointerUp = (event) => {
    if (!dragStateRef.current.isDragging) return;
    dragStateRef.current.isDragging = false;
    carouselRef.current?.releasePointerCapture?.(event.pointerId);
  };
  const metaRows = [
    { label: "SKU", value: product?.sku },
    { label: "Category", value: product?.category },
    { label: "Barcode", value: product?.barcode },
  ].filter((row) => row.value !== null && row.value !== undefined && row.value !== "");
  const selectedVariationPayload = primaryVariation && primarySelectedOption
    ? {
        label:
          primarySelectedOption?.option_display_name ||
          primarySelectedOption?.option_value ||
          primaryVariation?.variation_name ||
          "",
        variantId: resolvedSelectedVariantId,
        variationId: primaryVariation?.id ?? null,
        variationOptionId: primarySelectedOption?.id ?? null,
        priceValue: resolvedVariationPrice,
        priceLabel: resolvedVariationPriceLabel,
        selections: selectedVariationEntries,
        sizeLabel:
          findVariationValue(selectedVariationEntries, "size") ||
          (primaryVariation?.variation_name?.toString().trim().toLowerCase().includes("size")
            ? getVariationOptionLabel(primarySelectedOption)
            : ""),
        colorLabel: findVariationValue(selectedVariationEntries, ["color", "colour"]),
      }
    : null;
  const canAddSelectedProduct = stockState !== "out";

  return (
    <section className={styles.customerHomeProductDetail}>
      <header className={styles.customerHomeProductHeader}>
        <Button
          className={styles.customerHomeBackButton}
          type="button"
          onClick={onBack}
          unstyled
        >
          ←
        </Button>
        <span className={styles.customerHomeProductHeaderTitle}>
          {storeName || "Awesome Store"}
        </span>
        <Button
          className={styles.customerHomeCartButton}
          type="button"
          aria-label="Cart"
          onClick={onViewCart}
          unstyled
        >
          <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor">
            <path
              d="M6 6h15l-2 9H8L6 6Zm0 0L5 3H2"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
            <circle cx="9" cy="20" r="1.6" strokeWidth="2" />
            <circle cx="18" cy="20" r="1.6" strokeWidth="2" />
          </svg>
          <span className={styles.customerHomeCartBadge}>{cartCount}</span>
        </Button>
      </header>

      <div className={styles.customerHomeProductMain}>
        <div className={styles.customerHomeProductMedia}>
          <div className={styles.customerHomeProductHero}>
            <img src={activeImage || primarySelectedOption?.image_url || product.image} alt={product.title} />
          </div>
          {variationImages.length ? (
            <div className={styles.customerHomeVariationCarousel} aria-label="Product variations">
              <Button
                className={styles.customerHomeVariationArrow}
                type="button"
                aria-label="Scroll variations left"
                onClick={() => {
                  if (!carouselRef.current) return;
                  carouselRef.current.scrollBy({ left: -220, behavior: "smooth" });
                }}
                unstyled
              >
                ‹
              </Button>
              <div
                className={styles.customerHomeVariationTrack}
                ref={carouselRef}
                role="listbox"
                aria-label="Variation thumbnails"
              >
                {variationImages.map((image) => (
                  <Button
                    key={image.id}
                    className={`${styles.customerHomeVariationThumb} ${
                      activeImage === image.src ? styles.customerHomeVariationThumbActive : ""
                    }`}
                    type="button"
                    onClick={() => {
                      setActiveImage(image.src);
                      if (image.variationId && image.optionId) {
                        setSelectedVariationOptions((prev) => ({
                          ...prev,
                          [image.variationId]: image.optionId,
                        }));
                      }
                      scrollThumbIntoView(image.id);
                    }}
                    ref={(el) => {
                      if (el) {
                        thumbRefs.current[image.id] = el;
                      }
                    }}
                    unstyled
                    role="option"
                    aria-selected={activeImage === image.src}
                  >
                    <img src={image.src} alt={image.alt} loading="lazy" />
                  </Button>
                ))}
              </div>
              <Button
                className={styles.customerHomeVariationArrow}
                type="button"
                aria-label="Scroll variations right"
                onClick={() => {
                  if (!carouselRef.current) return;
                  carouselRef.current.scrollBy({ left: 220, behavior: "smooth" });
                }}
                unstyled
              >
                ›
              </Button>
            </div>
          ) : null}
        </div>

        <div className={styles.customerHomeProductInfo}>
          <div className={styles.customerHomeProductEyebrow}>
            {(product?.category || storeName || "Storefront").toString()}
          </div>
          <h2 className={styles.customerHomeProductTitleLarge}>{product.title}</h2>
          <div className={styles.customerHomeProductPriceLarge}>{resolvedVariationPriceLabel}</div>
          <p className={styles.customerHomeProductPriceNote}>{priceNote}</p>
          <div className={styles.customerHomeDetailDivider} />
          {metaRows.length ? (
            <div className={styles.customerHomeProductMeta}>
              {metaRows.map((row) => (
                <div key={row.label} className={styles.customerHomeProductMetaRow}>
                  <span className={styles.customerHomeProductMetaLabel}>{row.label}</span>
                  <span className={styles.customerHomeProductMetaValue}>{row.value}</span>
                </div>
              ))}
            </div>
          ) : null}

          {variationGroups.length ? (
            <div className={styles.customerHomeDetailGroup}>
              <div className={styles.customerHomeVariationList}>
                {variationGroups.map((variation) => (
                  <div
                    key={variation.id || variation.variation_name}
                    className={styles.customerHomeVariationGroup}
                  >
                    <span className={styles.customerHomeVariationName}>
                      {variation.variation_name || variation.variation_type || "Variation"}:
                      <strong>
                        {selectedVariationEntries.find(
                          (entry) => entry.variationId === variation.id
                        )?.optionLabel || " choose one"}
                      </strong>
                    </span>
                    <div className={styles.customerHomeVariationOptions}>
                      {variation.options.map((option) => {
                        const optionLabel =
                          option?.option_display_name || option?.option_value || "Option";
                        const isActive = selectedVariationOptions?.[variation.id] === option?.id;
                        const optionPrice = parseAmount(option?.price_adjustment);
                        const optionPriceLabel =
                          optionPrice !== null
                            ? formatNaira(
                                baseProductPrice !== null ? baseProductPrice + optionPrice : optionPrice
                              )
                            : "";
                        const isColorOption = getVariationType(variation).includes("color");
                        const optionStock = getOptionStock(option);
                        const isUnavailable = option?.is_available === 0 || optionStock === 0;

                        return (
                        <Button
                          key={option.id || option.option_value}
                          type="button"
                          aria-label={isColorOption ? `Select ${optionLabel}` : undefined}
                          title={isColorOption ? optionLabel : undefined}
                          className={`${isColorOption ? styles.customerHomeColorOption : styles.customerHomeSizeOption} ${
                            isActive ? styles.customerHomeSizeOptionActive : ""
                          } ${isUnavailable ? styles.customerHomeOptionUnavailable : ""
                          }`}
                          style={
                            isColorOption
                              ? { "--customer-option-color": getOptionSwatchColor(option) }
                              : undefined
                          }
                          onClick={() => {
                            if (isUnavailable) return;
                            setSelectedVariationOptions((prev) => ({
                              ...prev,
                              [variation.id]: option.id,
                            }));
                            if (option?.image_url) {
                              setActiveImage(option?.image_url || product?.image);
                            }
                          }}
                          unstyled
                          disabled={isUnavailable}
                        >
                          {isColorOption ? (
                            <span className={styles.customerHomeColorDot} aria-hidden="true" />
                          ) : (
                            <span>{optionPriceLabel ? `${optionLabel} · ${optionPriceLabel}` : optionLabel}</span>
                          )}
                        </Button>
                      )})}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          ) : null}

          {variationGroups.length && selectedOptionsComplete ? (
            <div className={styles.customerHomeVariantInfoCard}>
              <span className={styles.customerHomeVariantInfoTitle}>Selected variant details</span>
              <div className={styles.customerHomeVariantInfoRow}>
                <span>SKU</span>
                <strong>{selectedSku || "N/A"}</strong>
              </div>
              <div className={styles.customerHomeVariantInfoRow}>
                <span>Barcode</span>
                <strong>{selectedBarcode || "N/A"}</strong>
              </div>
            </div>
          ) : null}

          <div className={styles.customerHomeDetailGroup}>
            <span className={styles.customerHomeDetailLabel}>Quantity</span>
            <div className={styles.customerHomeQuantityControl}>
              <Button
                className={styles.customerHomeQuantityButton}
                type="button"
                onClick={() => setQuantity((prev) => Math.max(1, prev - 1))}
                unstyled
              >
                −
              </Button>
              <span className={styles.customerHomeQuantityValue}>{quantity}</span>
              <Button
                className={styles.customerHomeQuantityButton}
                type="button"
                onClick={() => setQuantity((prev) => prev + 1)}
                unstyled
              >
                +
              </Button>
            </div>
          </div>

          <div className={styles.customerHomeProductActionRow}>
            <Button
              className={styles.customerHomeAddToCartButton}
              type="button"
              onClick={() => {
                if (!canAddSelectedProduct) return;
                onAddToCart?.(product, quantity, selectedVariationPayload);
              }}
              unstyled
              disabled={!canAddSelectedProduct}
            >
              {isInCart ? "Added to Cart" : "Add to Cart"}
            </Button>

            <Button
              className={styles.customerHomeBuyNowButton}
              type="button"
              onClick={() => {
                if (!canAddSelectedProduct) return;
                onAddToCart?.(product, quantity, selectedVariationPayload);
                onViewCart?.();
              }}
              unstyled
              disabled={!canAddSelectedProduct}
            >
              Buy Now
            </Button>
          </div>

          <div className={styles.customerHomeCheckoutMetaRow}>
            <span>Secure checkout</span>
            <span>Fast delivery</span>
            <span>Easy returns</span>
          </div>
        </div>
        <div className={styles.customerHomeProductDescBelow}>
          <div className={styles.customerHomeDescTabs}>
            {[
              { id: "description", label: "Description" },
              { id: "details", label: "Details" },
              { id: "shipping", label: "Shipping" },
            ].map((tab) => (
              <Button
                key={tab.id}
                type="button"
                className={`${styles.customerHomeDescTab} ${
                  activeDescriptionTab === tab.id ? styles.customerHomeDescTabActive : ""
                }`}
                onClick={() => setActiveDescriptionTab(tab.id)}
                unstyled
              >
                {tab.label}
              </Button>
            ))}
          </div>

          {activeDescriptionTab === "description" && (
            <p className={styles.customerHomeProductDescLarge}>{description}</p>
          )}
          {activeDescriptionTab === "details" && (
            <div className={styles.customerHomeProductMeta}>
              {[...metaRows, { label: "Options", value: selectedVariationEntries.map((entry) => entry.optionLabel).join(", ") }]
                .filter((row) => row.value)
                .map((row) => (
                  <div key={`detail-${row.label}`} className={styles.customerHomeProductMetaRow}>
                    <span className={styles.customerHomeProductMetaLabel}>{row.label}</span>
                    <span className={styles.customerHomeProductMetaValue}>{row.value}</span>
                  </div>
                ))}
            </div>
          )}
          {activeDescriptionTab === "shipping" && (
            <p className={styles.customerHomeProductDescLarge}>
              Delivery details and return options will be confirmed during checkout.
            </p>
          )}
        </div>
      </div>
    </section>
  );
};

const BookingConfirmation = ({ service, scheduledAt, locationType, onClose, onCancel }) => {
  const bookingMeta = getServiceBookingMeta(service);
  const { dateLabel, timeLabel } = getScheduleLabels(scheduledAt);
  const locationLabel = formatLocationType(locationType);

  return (
    <div className={styles.customerHomeConfirmOverlay} role="dialog" aria-modal="true">
      <Button
        className={styles.customerHomeConfirmBackdrop}
        type="button"
        aria-label="Close confirmation"
        onClick={onClose}
        unstyled
      />
      <div className={styles.customerHomeConfirmCard}>
        <div className={styles.customerHomeConfirmHeader}>
          <div>
            <p className={styles.customerHomeConfirmEyebrow}>Booking Appointment</p>
            <h2 className={styles.customerHomeConfirmTitle}>Confirmed</h2>
          </div>
          <Button
            className={styles.customerHomeConfirmClose}
            type="button"
            aria-label="Close"
            onClick={onClose}
            unstyled
          >
            ×
          </Button>
        </div>

        <div className={styles.customerHomeConfirmBanner}>
          <span>Booking</span>
          <span className={styles.customerHomeConfirmId}>Booking ID #APT-28571</span>
        </div>

        <div className={styles.customerHomeConfirmBody}>
          <h3 className={styles.customerHomeConfirmService}>
            {bookingMeta.name || service?.title}
            {bookingMeta.duration ? ` (${bookingMeta.duration})` : ""}
          </h3>
          <p className={styles.customerHomeConfirmStore}>with Awesome Beauty</p>

          <div className={styles.customerHomeConfirmDetails}>
            <div className={styles.customerHomeConfirmRow}>
              <span className={styles.customerHomeConfirmIcon} aria-hidden="true">
                <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor">
                  <rect x="3" y="4" width="18" height="18" rx="3" strokeWidth="2" />
                  <path d="M16 2v4M8 2v4M3 10h18" strokeWidth="2" />
                </svg>
              </span>
              <div>
                <span className={`text-start ${styles.customerHomeConfirmLabel}`}>Date</span>
                <span className={styles.customerHomeConfirmValue}>{dateLabel}</span>
              </div>
            </div>
            <div className={styles.customerHomeConfirmRow}>
              <span className={styles.customerHomeConfirmIcon} aria-hidden="true">
                <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor">
                  <circle cx="12" cy="12" r="9" strokeWidth="2" />
                  <path d="M12 7v5l3 2" strokeWidth="2" strokeLinecap="round" />
                </svg>
              </span>
              <div>
                <span className={`text-start ${styles.customerHomeConfirmLabel}`}>Time</span>
                <span className={styles.customerHomeConfirmValue}>{timeLabel}</span>
              </div>
            </div>
            <div className={styles.customerHomeConfirmRow}>
              <span className={styles.customerHomeConfirmIcon} aria-hidden="true">
                <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor">
                  <path
                    d="M12 22s7-6.1 7-12a7 7 0 1 0-14 0c0 5.9 7 12 7 12Z"
                    strokeWidth="2"
                  />
                  <circle cx="12" cy="10" r="2.5" strokeWidth="2" />
                </svg>
              </span>
              <div>
                <span className={`text-start ${styles.customerHomeConfirmLabel}`}>Location</span>
                <span className={styles.customerHomeConfirmValue}>{locationLabel}</span>
              </div>
            </div>
          </div>

          <div className={styles.customerHomeConfirmNote}>
            Please arrive 15 minutes before your appointment. Don't forget <br/>to bring your
            insurance card and ID.
          </div>

          <div className={styles.customerHomeConfirmActions}>
            <Button
              className={styles.customerHomeConfirmSecondary}
              type="button"
              onClick={onClose}
              unstyled
            >
              Continue to Home Store
            </Button>
            <Button className={styles.customerHomeConfirmPrimary} type="button" unstyled>
              Add to Calendar
            </Button>
            <Button
              className={styles.customerHomeConfirmGhost}
              type="button"
              onClick={onCancel}
              unstyled
            >
              Cancel Appointment
            </Button>
          </div>

          <p className={styles.customerHomeConfirmHelp}>
            Need to reschedule? Call us at (+234) 123-4567
          </p>
        </div>
      </div>
    </div>
  );
};

const CancelAppointment = ({ service, scheduledAt, onClose, onConfirm }) => {
  const bookingMeta = getServiceBookingMeta(service);
  const { dateLabel } = getScheduleLabels(scheduledAt);
  const [reason, setReason] = useState("schedule");

  return (
    <div className={styles.customerHomeCancelOverlay} role="dialog" aria-modal="true">
      <Button
        className={styles.customerHomeCancelBackdrop}
        type="button"
        aria-label="Close cancellation"
        onClick={onClose}
        unstyled
      />
      <div className={styles.customerHomeCancelCard}>
        <div className={styles.customerHomeCancelHeader}>
          <h2 className={styles.customerHomeCancelTitle}>Cancel Appointment</h2>
          <Button
            className={styles.customerHomeCancelClose}
            type="button"
            aria-label="Close"
            onClick={onClose}
            unstyled
          >
            ×
          </Button>
        </div>

        <div className={styles.customerHomeCancelSection}>
          <h3 className={styles.customerHomeCancelSectionTitle}>Appointment Details</h3>
          <div className={styles.customerHomeCancelCardBox}>
            <div className={styles.customerHomeCancelCardTop}>
              <div>
                <p className={styles.customerHomeCancelService}>
                  {bookingMeta.name || service?.title}
                </p>
                <p className={styles.customerHomeCancelDesc}>
                  Our assessment let us examine your conditions before further treatment
                </p>
              </div>
              {bookingMeta.duration && (
                <span className={styles.customerHomeCancelDuration}>{bookingMeta.duration}</span>
              )}
            </div>
            <div className={styles.customerHomeCancelCardBottom}>
              <span>{dateLabel}</span>
              <span className={styles.customerHomeCancelPrice}>
                {bookingMeta.price || "N15,000"}
              </span>
            </div>
          </div>
        </div>

        <div className={styles.customerHomeCancelSection}>
          <h3 className={styles.customerHomeCancelSectionTitle}>Reason for Cancellation</h3>
          <div className={styles.customerHomeCancelReasons}>
            {[
              { id: "schedule", label: "Schedule conflict" },
              { id: "better", label: "Feeling better" },
              { id: "transport", label: "Transportation Issues" },
              { id: "other", label: "Other reason" },
            ].map((option) => (
              <label key={option.id} className={styles.customerHomeCancelReason}>
                <input
                  type="radio"
                  name="cancel-reason"
                  value={option.id}
                  checked={reason === option.id}
                  onChange={() => setReason(option.id)}
                />
                <span>{option.label}</span>
              </label>
            ))}
          </div>
          <div className={styles.customerHomeCancelNote}>
            Please note: Cancellations less than 24 hours before your appointment may incur a
            fee.
          </div>
        </div>

        <Button
          className={styles.customerHomeCancelSubmit}
          type="button"
          onClick={onConfirm}
          unstyled
        >
          Confirm Cancellation
        </Button>
      </div>
    </div>
  );
};

const CancelledSuccess = ({ service, scheduledAt, onClose, onReschedule }) => {
  const bookingMeta = getServiceBookingMeta(service);
  const { dateLabel, timeLabel } = getScheduleLabels(scheduledAt);
  const hasSchedule = Boolean(scheduledAt);

  return (
    <div className={styles.customerHomeCancelSuccessOverlay} role="dialog" aria-modal="true">
      <div className={styles.customerHomeCancelSuccessCard}>
        <div className={styles.customerHomeCancelSuccessIcon}>
          <svg viewBox="0 0 48 48" width="40" height="40" fill="none" stroke="currentColor">
            <circle cx="24" cy="24" r="18" strokeWidth="2.5" />
            <path d="M16 24l6 6 10-12" strokeWidth="2.5" strokeLinecap="round" />
          </svg>
        </div>
        <h2 className={styles.customerHomeCancelSuccessTitle}>Appointment Cancelled</h2>
        <p className={styles.customerHomeCancelSuccessDesc}>
          {hasSchedule ? (
            <>
              Your appointment for {bookingMeta.name || service?.title} on {dateLabel}
              {timeLabel ? ` at ${timeLabel}` : ""} has been successfully cancelled.
            </>
          ) : (
            <>Your appointment for {bookingMeta.name || service?.title} has been successfully cancelled.</>
          )}
        </p>
        <div className={styles.customerHomeCancelSuccessActions}>
          <Button
            className={styles.customerHomeCancelSuccessPrimary}
            type="button"
            onClick={onClose}
            unstyled
          >
            Return to Home
          </Button>
          <Button
            className={styles.customerHomeCancelSuccessGhost}
            type="button"
            onClick={onReschedule}
            unstyled
          >
            Reschedule Appointment
          </Button>
        </div>
      </div>
    </div>
  );
};

const CustomersHome = () => {
  const dispatch = useDispatch();
  const navigate = useNavigate();
  const location = useLocation();
  const token = localStorage.getItem("token");
  const {
    content,
    loading,
    error,
    bookingPayload,
    bookingLoading,
    bookingError,
    productDetails,
    storeCategories,
  } = useSelector((state) => state.customer);
  const storeData = content?.data?.store;
  const { tenantId: resolvedTenantId, storeSlug: resolvedStoreSlug } = useMemo(
    () => resolveStorefrontContext({ search: location.search, storeData }),
    [location.search, storeData]
  );
  const storefrontSearch = useMemo(() => {
    const params = new URLSearchParams();

    if (resolvedTenantId) {
      params.set("tenant_id", resolvedTenantId);
    }

    if (resolvedStoreSlug) {
      params.set("store", resolvedStoreSlug);
    }

    const serialized = params.toString();
    return serialized ? `?${serialized}` : "";
  }, [resolvedStoreSlug, resolvedTenantId]);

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
    if (!resolvedTenantId || !resolvedStoreSlug) return;
    dispatch(
      getStoreCategories({
        token,
        tenant_id: resolvedTenantId,
        store: resolvedStoreSlug,
      })
    );
  }, [dispatch, resolvedStoreSlug, resolvedTenantId, token]);

  useEffect(() => {
    if (token) {
      dispatch(getStorePreview({ token }));
    }
  }, [token, dispatch])
  const storeName = storeData?.store_name || "Awesome Store";
  const storedCustomerLogo = useMemo(() => readStoredCustomerLogo(), []);
  const storeLogo = storeData?.profile_logo_url || storedCustomerLogo || storeAvatar;
  const storeBannerImage = resolveStoreBannerImage(storeData);
  const storeDescription = storeData?.store_description;
  const isAboutPage = location.pathname === "/about";
  const customerThemeStyle = useMemo(
    () => buildCustomerThemeStyle(storeData?.selected_theme),
    [storeData?.selected_theme]
  );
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
  const showStoreLoader =
    !storeData && !error && (loading || (!content?.data && Boolean(resolvedStoreSlug && resolvedTenantId)));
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
  const toggles = content?.data?.toggles ?? {};
  const showProducts = toggles?.show_products !== false;
  const showServices = toggles?.show_services !== false;
  const productCollectionsPayload = content?.data?.product_collections?.items ?? EMPTY_ARRAY;
  const serviceCollectionsPayload = content?.data?.service_collections?.items ?? EMPTY_ARRAY;
  const productsNotInCollections = content?.data?.products_not_in_collections?.items ?? EMPTY_ARRAY;
  const servicesNotInCollections = content?.data?.services_not_in_collections?.items ?? EMPTY_ARRAY;

  const [activeTab, setActiveTab] = useState("shop");
  const [selectedProduct, setSelectedProduct] = useState(null);
  const [productDetailLoadingId, setProductDetailLoadingId] = useState(null);
  const [selectedProductCollection, setSelectedProductCollection] = useState(null);
  const [productNavMode, setProductNavMode] = useState("shop");
  const [selectedServiceCollection, setSelectedServiceCollection] = useState(null);
  const [activeService, setActiveService] = useState(null);
  const [bookingService, setBookingService] = useState(null);
  const [bookingDate, setBookingDate] = useState("");
  const [bookingTimeSlot, setBookingTimeSlot] = useState("");
  const [availabilityError, setAvailabilityError] = useState("");
  const [confirmedBooking, setConfirmedBooking] = useState(null);
  const [cancelBooking, setCancelBooking] = useState(null);
  const [cancelledBooking, setCancelledBooking] = useState(null);
  const bookingMetadata = bookingPayload?.metadata || {};
  const [cartItems, setCartItems] = useState(() => readCartItems());
  const [showScrollHint, setShowScrollHint] = useState(false);
  const scrollRef = React.useRef(null);
  const cartCount = useMemo(() => cartItems.length, [cartItems]);
  const visibleStoreDescription = useMemo(
    () => truncateWords(storeDescription, DESCRIPTION_WORD_STEP),
    [storeDescription]
  );
  const hasMoreStoreDescription = useMemo(
    () => hasWordsBeyondLimit(storeDescription, DESCRIPTION_WORD_STEP),
    [storeDescription]
  );
  const sectionTitle = activeTab === "services" ? "Service Collections" : "Collections";
  const isCollectionDetailView = Boolean(
    (activeTab === "services" && selectedServiceCollection) ||
      (activeTab === "shop" && selectedProductCollection)
  );
  const isAllProductsOverviewView =
    activeTab === "shop" && isAllProductsCollection(selectedProductCollection);
  const isProductDetailView = activeTab === "shop" && selectedProduct;
  const isServiceDetailView = activeTab === "services" && activeService;
  const isDetailView = isProductDetailView || isServiceDetailView;
  const isWideProductCollectionView =
    activeTab === "shop" && Boolean(selectedProductCollection) && !isProductDetailView;
  const isNestedView = isCollectionDetailView || isDetailView;
  const bookingMeta = getServiceBookingMeta(bookingService);
  const selectedBookingAmount = parseAmount(bookingService?.price ?? bookingMeta.price);
  const bookingAmount = selectedBookingAmount ?? bookingPayload?.amount;
  const bookingAmountLabel =
    bookingAmount !== null && bookingAmount !== undefined
      ? formatNaira(bookingAmount)
      : bookingMeta.price || "N15,000";
  const defaultTimeZone = useMemo(
    () => Intl.DateTimeFormat().resolvedOptions().timeZone || "Africa/Lagos",
    []
  );
  const serviceAvailability = useMemo(
    () => normalizeAvailability(bookingService?.availability),
    [bookingService]
  );
  const availableDays = useMemo(
    () =>
      Object.entries(serviceAvailability)
        .filter(([, value]) => value?.available)
        .map(([day]) => day),
    [serviceAvailability]
  );
  const todayDate = useMemo(() => toDateOnly(new Date()), []);
  const minBookingMonth = useMemo(
    () => new Date(todayDate.getFullYear(), todayDate.getMonth(), 1),
    [todayDate]
  );
  const [visibleBookingMonth, setVisibleBookingMonth] = useState(() => minBookingMonth);
  const hasAvailability = Object.keys(serviceAvailability).length > 0;
  const selectedDayKey = bookingDate ? getWeekdayKeyFromDate(bookingDate) : "";
  const selectedDayAvailability = selectedDayKey ? serviceAvailability?.[selectedDayKey] : null;
  const availableTimeSlots = selectedDayAvailability?.available
    ? selectedDayAvailability?.time_slots || []
    : [];
  const isScheduleValid = Boolean(
    bookingDate &&
      bookingTimeSlot &&
      (!hasAvailability ||
        (selectedDayAvailability?.available && availableTimeSlots.includes(bookingTimeSlot)))
  );
  const canGoToPreviousBookingMonth = visibleBookingMonth > minBookingMonth;
  const bookingMonthLabel = useMemo(
    () =>
      visibleBookingMonth.toLocaleDateString("en-US", {
        month: "long",
        year: "numeric",
      }),
    [visibleBookingMonth]
  );
  const isBookingDateSelectable = React.useCallback(
    (date) => {
      const normalizedDate = toDateOnly(date);
      if (!normalizedDate || normalizedDate < todayDate) return false;
      if (!hasAvailability) return true;
      const dayKey = getWeekdayKeyFromDate(normalizedDate);
      return Boolean(serviceAvailability?.[dayKey]?.available);
    },
    [hasAvailability, serviceAvailability, todayDate]
  );
  const bookingCalendarDays = useMemo(
    () =>
      buildCalendarDays(visibleBookingMonth).map((day) => ({
        ...day,
        isSelectable: day.isCurrentMonth && isBookingDateSelectable(day.date),
      })),
    [isBookingDateSelectable, visibleBookingMonth]
  );

  const shareOptions = useMemo(
    () =>
      normalizedSocialLinks
        .filter((link) => link?.url)
        .map((link, index) => ({
          id: `${link.platform || "social"}-${index}`,
          label: formatPlatformLabel(link.platform),
          className: getSocialClassName(link.platform, styles),
          icon: getSocialIcon(link.platform),
          url: link.url,
        })),
    [normalizedSocialLinks]
  );

  const serviceCollections = useMemo(() => {
    const mappedCollections = sortByOrder(serviceCollectionsPayload)
      .filter((collection) => collection?.is_visible !== false)
      .map((collection, collectionIndex) => {
        const services = sortByOrder(collection?.StoreCollectionServices).map((entry, index) =>
          buildServiceDisplayItem(resolveCollectionService(entry), index + collectionIndex)
        );
        return buildCollectionCard(
          collection?.collection_name || `Service Collection ${collectionIndex + 1}`,
          services,
          "Service"
        );
      })
      .filter((collection) => collection.services.length);

    const ungroupedServices = sortByOrder(servicesNotInCollections).map((service, index) =>
      buildServiceDisplayItem(service, index + mappedCollections.length)
    );

    if (ungroupedServices.length) {
      mappedCollections.push(buildCollectionCard("Other Services", ungroupedServices, "Service"));
    }

    return mappedCollections;
  }, [serviceCollectionsPayload, servicesNotInCollections]);

  const productCollections = useMemo(() => {
    const mappedCollections = sortByOrder(productCollectionsPayload)
      .filter((collection) => collection?.is_visible !== false)
      .map((collection, collectionIndex) => {
        const products = sortByOrder(collection?.StoreCollectionProducts).map((entry, index) =>
          buildProductDisplayItem(resolveCollectionProduct(entry), index + collectionIndex)
        );
        return buildCollectionCard(
          collection?.collection_name || `Product Collection ${collectionIndex + 1}`,
          products,
          "Product"
        );
      })
      .filter((collection) => collection.products.length);

    const ungroupedProducts = sortByOrder(productsNotInCollections).map((product, index) =>
      buildProductDisplayItem(product, index + mappedCollections.length)
    );

    if (ungroupedProducts.length) {
      mappedCollections.push(buildCollectionCard("Other Products", ungroupedProducts, "Product"));
    }

    return mappedCollections;
  }, [productCollectionsPayload, productsNotInCollections]);
  const storefrontCategories = useMemo(
    () => (Array.isArray(storeCategories) ? storeCategories : EMPTY_ARRAY),
    [storeCategories]
  );

  const allProductsCollection = useMemo(
    () => buildAllProductsCollection(productCollections),
    [productCollections]
  );

  const updateScrollHint = React.useCallback(() => {
    const el = scrollRef.current;
    if (!el || isNestedView) {
      setShowScrollHint(false);
      return;
    }
    const maxScroll = el.scrollHeight - el.clientHeight;
    const canScroll = maxScroll > 8;
    const atBottom = el.scrollTop >= maxScroll - 4;
    setShowScrollHint(canScroll && !atBottom);
  }, [isNestedView]);

  const handleScrollableScroll = React.useCallback(() => {
    updateScrollHint();
  }, [updateScrollHint]);

  useEffect(() => {
    if (isNestedView) {
      setShowScrollHint(false);
      return;
    }
    if (!scrollRef.current) return;
    scrollRef.current.scrollTop = 0;
    const raf = requestAnimationFrame(() => updateScrollHint());
    return () => cancelAnimationFrame(raf);
  }, [activeTab, isNestedView, updateScrollHint]);

  useEffect(() => {
    if (!scrollRef.current || isNestedView) return;
    const raf = requestAnimationFrame(() => updateScrollHint());
    return () => cancelAnimationFrame(raf);
  }, [isNestedView, serviceCollections.length, productCollections.length, updateScrollHint]);

  useEffect(() => {
    const handleResize = () => updateScrollHint();
    window.addEventListener("resize", handleResize);
    return () => window.removeEventListener("resize", handleResize);
  }, [updateScrollHint]);

  const productDetailsPayload = productDetails?.data?.product ?? null;
  const selectedProductId = selectedProduct?.id ?? null;
  const hasMatchingProductDetails = Boolean(
    productDetailsPayload &&
      (!selectedProductId || String(productDetailsPayload?.id) === String(selectedProductId))
  );
  const showProductDetailLoader = Boolean(
    selectedProductId &&
      activeTab === "shop" &&
      productDetailLoadingId === selectedProductId &&
      !hasMatchingProductDetails &&
      !selectedProduct
  );
  const detailProduct = useMemo(() => {
    if (!selectedProduct) return null;
    if (!hasMatchingProductDetails) return selectedProduct;
    return {
      ...selectedProduct,
      ...productDetailsPayload,
      id: productDetailsPayload?.id ?? selectedProduct?.id,
      title:
        productDetailsPayload?.name ||
        productDetailsPayload?.title ||
        selectedProduct?.title ||
        "Product",
      description:
        productDetailsPayload?.description ||
        productDetailsPayload?.short_description ||
        selectedProduct?.description ||
        "",
      price:
        formatNaira(productDetailsPayload?.price) ||
        selectedProduct?.price ||
        "Contact for price",
      image:
        productDetailsPayload?.image_url ||
        productDetailsPayload?.image ||
        selectedProduct?.image,
      sku: productDetailsPayload?.sku,
      category: productDetailsPayload?.category,
      stock: productDetailsPayload?.stock,
      lowStockThreshold: productDetailsPayload?.low_stock_threshold,
      barcode: productDetailsPayload?.barcode,
      raw: productDetailsPayload,
      variations:
        Array.isArray(productDetailsPayload?.variations) && productDetailsPayload.variations.length
          ? productDetailsPayload.variations
          : selectedProduct?.variations || [],
    };
  }, [hasMatchingProductDetails, productDetailsPayload, selectedProduct]);

  const isDetailProductInCart = useMemo(() => {
    const productId = detailProduct?.id ?? selectedProduct?.id;
    if (!productId) return false;
    return cartItems.some((item) => item?.id === productId);
  }, [cartItems, detailProduct?.id, selectedProduct?.id]);

  const handleSelectProduct = (product) => {
    const productId = product?.id ?? null;
    setProductDetailLoadingId(productId || null);
    setSelectedProduct(product);
  };

  const handleCloseProductDetail = () => {
    setProductDetailLoadingId(null);
    setSelectedProduct(null);
  };

  const handleAddToCart = (product, quantity, selection) => {
    if (!product) return;
    const safeQuantity = Math.max(1, Number(quantity) || 1);
    const itemId = product.id || product.title || `product-${Date.now()}`;
    const normalizedSelection =
      selection && typeof selection === "object"
        ? selection
        : { label: selection || "", source: "card", variationId: null, variationOptionId: null };

    if (normalizedSelection.source === "card" && productHasVariations(product)) {
      handleSelectProduct(product);
      return;
    }

    const selectedOptions = Array.isArray(normalizedSelection.selections)
      ? normalizedSelection.selections
          .map((entry) => ({
            variationId: entry?.variationId ?? null,
            variationName: entry?.variationName || "Variation",
            optionId: entry?.optionId ?? null,
            optionLabel: entry?.optionLabel || "",
          }))
          .filter((entry) => entry.optionLabel)
      : [];
    const sizeLabel =
      normalizedSelection.sizeLabel ||
      findVariationValue(selectedOptions, "size") ||
      normalizedSelection.label ||
      "";
    const colorLabel =
      normalizedSelection.colorLabel || findVariationValue(selectedOptions, ["color", "colour"]);
    const variationGroupCount = getProductVariationGroupCount(product);
    const checkoutItemMode =
      variationGroupCount > 1 ? "multi" : variationGroupCount === 1 ? "single" : "plain";
    const { variationId, variationOptionId } =
      normalizedSelection.variationId || normalizedSelection.variationOptionId
        ? {
            variationId: normalizedSelection.variationId ?? null,
            variationOptionId: normalizedSelection.variationOptionId ?? null,
          }
        : resolveVariationSelection(product, normalizedSelection.label);
    const resolvedVariantId =
      checkoutItemMode === "multi"
        ? normalizedSelection.variantId ?? resolveSelectedVariantId(product, selectedOptions)
        : null;
    const resolvedVariationOptionId =
      checkoutItemMode === "single"
        ? variationOptionId ?? selectedOptions[0]?.optionId ?? null
        : null;
    const nextItem = {
      id: itemId,
      product_id: product.id ?? product.product_id ?? null,
      title: product.title || "Product",
      image: product.image,
      priceLabel: normalizedSelection.priceLabel || product.price || "",
      unitPrice:
        normalizedSelection.priceValue !== undefined && normalizedSelection.priceValue !== null
          ? normalizedSelection.priceValue
          : parseAmount(product.price),
      size: sizeLabel,
      color: colorLabel,
      selectedOptions,
      checkout_item_mode: checkoutItemMode,
      variation_group_count: variationGroupCount,
      variation_count: variationGroupCount,
      variant_id: checkoutItemMode === "multi" ? resolvedVariantId : null,
      variation_id: checkoutItemMode !== "plain" ? variationId : null,
      variation_option_id: resolvedVariationOptionId,
      quantity: safeQuantity,
    };
    const nextItemSignature = getCartItemVariantSignature(nextItem);
    const alreadyInCart = cartItems.some(
      (item) => item?.id === itemId && getCartItemVariantSignature(item) === nextItemSignature
    );
    if (alreadyInCart) {
      Swal.fire({
        icon: "info",
        title: "Already in cart",
        text: "This product with the selected options is already in your cart.",
        confirmButtonText: "Ok",
        confirmButtonColor: customerThemeStyle["--customer-home-button"],
      });
      return;
    }

    setCartItems((prev) => {
      const items = Array.isArray(prev) ? [...prev] : [];
      items.push(nextItem);
      writeCartItems(items);
      return items;
    });
  };

  const handleViewCart = () => {
    navigate("/cart");
  };

  // useEffect(() => {
  //   if (!resolvedTenantId || activeTab !== "shop" || !selectedProduct?.id) return;
  //   dispatch(
  //     getProductDetails({
  //       tenant_id: resolvedTenantId,
  //       token,
  //       store: getStoreName,
  //       productId: selectedProduct.id,
  //     })
  //   );
  // }, [dispatch, resolvedTenantId, activeTab, selectedProduct, token, getStoreName]);


  // useEffect(() => {
  //   if (showProducts) {
  //     setActiveTab((current) => (current === "shop" || !showServices ? "shop" : current));
  //     return;
  //   }
  //   if (showServices) {
  //     setActiveTab("services");
  //   }
  // }, [showProducts, showServices]);

  // useEffect(() => {
  //   if (resolvedTenantId) {
  //     dispatch(updateBookingField({ field: "tenant_id", value: resolvedTenantId }));
  //   }
  // }, [dispatch, resolvedTenantId]);

  useEffect(() => {
    if (activeTab !== "shop" || !selectedProduct?.id) {
      setProductDetailLoadingId(null);
      return;
    }

    if (!resolvedTenantId || !resolvedStoreSlug) {
      setProductDetailLoadingId(null);
      return;
    }

    const requestedProductId = selectedProduct.id;
    let isCancelled = false;
    setProductDetailLoadingId(requestedProductId);

    dispatch(
      getProductDetails({
        tenant_id: resolvedTenantId,
        token,
        store: resolvedStoreSlug,
        productId: selectedProduct.id,
      })
    ).finally(() => {
      if (isCancelled) return;
      setProductDetailLoadingId((currentId) =>
        currentId === requestedProductId ? null : currentId
      );
    });

    return () => {
      isCancelled = true;
    };
  }, [activeTab, dispatch, resolvedStoreSlug, resolvedTenantId, selectedProduct, token]);


  useEffect(() => {
    if (showServices) {
      setActiveTab((current) => (current === "services" || !showProducts ? "services" : current));
      return;
    }
    if (showProducts) {
      setActiveTab("shop");
    }
  }, [showProducts, showServices]);

  useEffect(() => {
    if (!resolvedTenantId) return;
    dispatch(updateBookingField({ field: "tenant_id", value: resolvedTenantId }));
  }, [dispatch, resolvedTenantId]);

  useEffect(() => {
    if (!bookingPayload?.callback_url) {
      if (typeof window === "undefined") return;
      const callbackUrl = `${window.location.origin}/payment-callback`;
      dispatch(updateBookingField({ field: "callback_url", value: callbackUrl }));
    }
  }, [dispatch, bookingPayload?.callback_url]);

  useEffect(() => {
    let shouldShow = false;
    try {
      const params = new URLSearchParams(location.search);
      const queryFlag = params.get("showBooking") === "1";
      const sessionFlag = sessionStorage.getItem(SHOW_BOOKING_KEY) === "true";
      const localFlag = localStorage.getItem(SHOW_BOOKING_KEY) === "true";
      shouldShow = queryFlag || sessionFlag || localFlag;
    } catch {
      shouldShow = false;
    }
    if (!shouldShow) return;

    try {
      const pendingRaw =
        sessionStorage.getItem(PENDING_BOOKING_KEY) || localStorage.getItem(PENDING_BOOKING_KEY);
      if (!pendingRaw) return;
      const pending = JSON.parse(pendingRaw);
      if (pending?.service) {
        setConfirmedBooking({
          service: pending.service,
          scheduledAt: pending.scheduledAt || "",
          timezone: pending.timezone || defaultTimeZone,
          locationType: pending.locationType || "in_person",
        });
      }
    } catch {
      // Ignore parsing/storage errors
    } finally {
      try {
        localStorage.removeItem(SHOW_BOOKING_KEY);
        localStorage.removeItem(PENDING_BOOKING_KEY);
        sessionStorage.removeItem(SHOW_BOOKING_KEY);
        sessionStorage.removeItem(PENDING_BOOKING_KEY);
      } catch {
        // Ignore storage errors
      }
    }
  }, [defaultTimeZone, location.search]);

  useEffect(() => {
    if (!bookingMetadata?.timezone) {
      dispatch(updateBookingMetadataField({ field: "timezone", value: defaultTimeZone }));
    }
  }, [dispatch, bookingMetadata?.timezone, defaultTimeZone]);

  useEffect(() => {
    if (!bookingService) return;
    const amountValue = parseAmount(bookingService?.price ?? bookingMeta.price);
    if (amountValue !== null) {
      dispatch(updateBookingField({ field: "amount", value: amountValue }));
    }
    dispatch(updateBookingMetadataField({ field: "service_id", value: bookingService.id ?? "" }));
    dispatch(updateBookingMetadataField({ field: "booking_type", value: "service" }));
    dispatch(updateBookingMetadataField({ field: "is_booking", value: true }));
    if (bookingService?.locationType) {
      dispatch(
        updateBookingMetadataField({
          field: "location_type",
          value: bookingService.locationType,
        })
      );
    }
  }, [dispatch, bookingService, bookingMeta.price]);

  useEffect(() => {
    if (!bookingService) {
      setBookingDate("");
      setBookingTimeSlot("");
      setAvailabilityError("");
      setVisibleBookingMonth(minBookingMonth);
      return;
    }
    if (bookingMetadata?.scheduled_at) {
      setBookingDate(toDateInputValue(bookingMetadata.scheduled_at));
      setBookingTimeSlot(toTimeInputValue(bookingMetadata.scheduled_at));
    } else {
      setBookingDate("");
      setBookingTimeSlot("");
    }
    const visibleDate = createDateFromInputValue(toDateInputValue(bookingMetadata?.scheduled_at)) || todayDate;
    setVisibleBookingMonth(new Date(visibleDate.getFullYear(), visibleDate.getMonth(), 1));
  }, [bookingService, bookingMetadata?.scheduled_at, minBookingMonth, todayDate]);

  useEffect(() => {
    if (!bookingDate || !bookingTimeSlot) {
      dispatch(updateBookingMetadataField({ field: "scheduled_at", value: "" }));
      return;
    }
    const isoValue = buildScheduledAt(bookingDate, bookingTimeSlot);
    dispatch(updateBookingMetadataField({ field: "scheduled_at", value: isoValue }));
  }, [dispatch, bookingDate, bookingTimeSlot]);

  useEffect(() => {
    if (!hasAvailability || !bookingDate) {
      setAvailabilityError("");
      return;
    }
    const selectedDate = createDateFromInputValue(bookingDate);
    if (!selectedDate || !isBookingDateSelectable(selectedDate) || !selectedDayAvailability?.available) {
      setAvailabilityError("Selected day is not available for this service.");
      return;
    }
    setAvailabilityError("");
  }, [bookingDate, hasAvailability, isBookingDateSelectable, selectedDayAvailability]);

  const handleBookService = async () => {
    if (!bookingService) return;
    const amountValue = parseAmount(bookingService?.price ?? bookingMeta.price);
      const callbackUrl = `${window.location.origin}/payment-callback`;
    const payload = {
      ...bookingPayload,
      amount: bookingPayload?.amount ?? amountValue ?? 0,
      email: bookingPayload?.email || bookingMetadata?.customer_email || "",
      tenant_id: bookingPayload?.tenant_id || resolvedTenantId,
      callback_url: bookingPayload?.callback_url || callbackUrl,
      metadata: {
        ...bookingMetadata,
        is_booking: true,
        booking_type: "service",
        service_id: bookingMetadata?.service_id || bookingService.id || "",
        scheduled_at: bookingMetadata?.scheduled_at || "",
        customer_name: bookingMetadata?.customer_name || "",
        customer_email: bookingMetadata?.customer_email || "",
        customer_phone: bookingMetadata?.customer_phone || "",
        timezone: bookingMetadata?.timezone || defaultTimeZone,
        location_type: bookingMetadata?.location_type || "in_person",
        notes: bookingMetadata?.notes || null,
      },
    };

    console.log("Booking payload:", payload);
    dispatch(setBookingPayload(payload));
    const result = await dispatch(bookService({ payload, token }));
    if (bookService.fulfilled.match(result)) {
      const authorizationUrl = result?.payload?.data?.authorization_url;
      if (authorizationUrl) {
        const pendingBooking = {
          service: bookingService
            ? {
                id: bookingService.id,
                title: bookingService.title,
              }
            : null,
          scheduledAt: payload.metadata.scheduled_at,
          timezone: payload.metadata.timezone,
          locationType: payload.metadata.location_type,
        };
        try {
          const serializedBooking = JSON.stringify(pendingBooking);
          localStorage.setItem(PENDING_BOOKING_KEY, serializedBooking);
          sessionStorage.setItem(PENDING_BOOKING_KEY, serializedBooking);
          localStorage.setItem(PAYMENT_CONTEXT_KEY, "booking");
          sessionStorage.setItem(PAYMENT_CONTEXT_KEY, "booking");
          localStorage.removeItem(SHOW_BOOKING_KEY);
          sessionStorage.removeItem(SHOW_BOOKING_KEY);
        } catch {
          // Ignore storage errors
        }
        window.location.assign(authorizationUrl);
        return;
      }
      const { dateLabel, timeLabel } = getScheduleLabels(payload.metadata.scheduled_at);
      const scheduleText = payload.metadata.scheduled_at
        ? `Scheduled for ${dateLabel}${timeLabel ? ` at ${timeLabel}` : ""}.`
        : "Your booking has been confirmed.";
      await Swal.fire({
        icon: "success",
        title: "Booking confirmed",
        text: scheduleText,
        confirmButtonText: "Continue",
        confirmButtonColor: customerThemeStyle["--customer-home-button"]
      });
      resetBookingForm();
      setConfirmedBooking({
        service: bookingService,
        scheduledAt: payload.metadata.scheduled_at,
        timezone: payload.metadata.timezone,
        locationType: payload.metadata.location_type,
      });
      setBookingService(null);
    } else {
      const errorMessage =
        result?.payload?.message ||
        result?.error?.message ||
        (typeof bookingError === "string" ? bookingError : bookingError?.message) ||
        "Unable to book this service right now.";
      await Swal.fire({
        icon: "error",
        title: "Booking failed",
        text: errorMessage,
        confirmButtonText: "Try Again",
        confirmButtonColor: customerThemeStyle["--customer-home-button"]
      });
    }
  };

  const resetBookingSchedule = () => {
    dispatch(updateBookingMetadataField({ field: "scheduled_at", value: "" }));
    setBookingDate("");
    setBookingTimeSlot("");
    setAvailabilityError("");
  };

  const resetBookingForm = () => {
    resetBookingSchedule();
    dispatch(updateBookingMetadataField({ field: "customer_name", value: "" }));
    dispatch(updateBookingMetadataField({ field: "customer_email", value: "" }));
    dispatch(updateBookingMetadataField({ field: "customer_phone", value: "" }));
    dispatch(updateBookingMetadataField({ field: "notes", value: "" }));
    dispatch(updateBookingMetadataField({ field: "location_type", value: "in_person" }));
    dispatch(updateBookingField({ field: "email", value: "" }));
  };

  const openHomeSection = () => {
    if (isAboutPage) {
      navigate(`/${storefrontSearch}`);
      return;
    }
    setActiveTab("shop");
    setProductNavMode("shop");
    handleCloseProductDetail();
    setSelectedProductCollection(null);
    setSelectedServiceCollection(null);
    setActiveService(null);
    setBookingService(null);
    resetBookingSchedule();
  };

  const openShopSection = (navMode = "shop") => {
    if (isAboutPage) {
      navigate(`/${storefrontSearch}`, {
        state: navMode === "collections" ? null : { initialShopView: "all-products" },
      });
      return;
    }
    setActiveTab("shop");
    setProductNavMode(navMode);
    handleCloseProductDetail();
    setSelectedProductCollection(allProductsCollection || ALL_PRODUCTS_COLLECTION_FALLBACK);
    setSelectedServiceCollection(null);
    setActiveService(null);
    setBookingService(null);
    resetBookingSchedule();
  };

  const openCollectionsSection = () => {
    navigate(`/collections${storefrontSearch}`);
  };

  const openAboutSection = () => {
    if (isAboutPage) {
      return;
    }
    navigate(`/about${storefrontSearch}`);
  };

  const openServicesSection = () => {
    if (isAboutPage) {
      navigate(`/${storefrontSearch}`, { state: { initialTab: "services" } });
      return;
    }
    setActiveTab("services");
    handleCloseProductDetail();
    setSelectedProductCollection(null);
    setSelectedServiceCollection(null);
    setActiveService(null);
    setBookingService(null);
    resetBookingSchedule();
  };

  useEffect(() => {
    const navigationState = location.state;
    if (!navigationState || typeof navigationState !== "object") return;

    const clearNavigationState = () => {
      navigate(`${location.pathname}${location.search}`, { replace: true, state: null });
    };

    if (navigationState.initialTab === "services") {
      if (showServices) {
        setActiveTab("services");
      } else {
        setActiveTab("shop");
      }
      setProductNavMode("shop");
      setProductDetailLoadingId(null);
      setSelectedProduct(null);
      setSelectedProductCollection(null);
      setSelectedServiceCollection(null);
      setActiveService(null);
      setBookingService(null);
      dispatch(updateBookingMetadataField({ field: "scheduled_at", value: "" }));
      setBookingDate("");
      setBookingTimeSlot("");
      setAvailabilityError("");
      clearNavigationState();
      return;
    }

    if (navigationState.initialShopView === "all-products") {
      setActiveTab("shop");
      setProductNavMode("shop");
      setProductDetailLoadingId(null);
      setSelectedProduct(null);
      setSelectedProductCollection(allProductsCollection || ALL_PRODUCTS_COLLECTION_FALLBACK);
      setSelectedServiceCollection(null);
      setActiveService(null);
      setBookingService(null);
      dispatch(updateBookingMetadataField({ field: "scheduled_at", value: "" }));
      setBookingDate("");
      setBookingTimeSlot("");
      setAvailabilityError("");
      clearNavigationState();
      return;
    }

    const requestedCollection = navigationState.openCollection;
    if (!requestedCollection?.name) return;

    const requestedType = normalizeCollectionNavigationValue(requestedCollection.type);
    const targetCollections = requestedType === "service" ? serviceCollections : productCollections;
    if (!targetCollections.length) return;

    const requestedName = normalizeCollectionNavigationValue(requestedCollection.name);
    const matchedCollection =
      targetCollections.find((collection) =>
        normalizeCollectionNavigationValue(collection?.title) === requestedName
      ) || null;

    if (requestedType === "service") {
      if (showServices) {
        setActiveTab("services");
        setSelectedServiceCollection(matchedCollection);
      } else {
        setActiveTab("shop");
      }
      setProductNavMode("shop");
      setSelectedProductCollection(null);
    } else {
      setActiveTab("shop");
      setProductNavMode("collections");
      setSelectedProductCollection(matchedCollection);
      setSelectedServiceCollection(null);
    }

    setProductDetailLoadingId(null);
    setSelectedProduct(null);
    setActiveService(null);
    setBookingService(null);
    dispatch(updateBookingMetadataField({ field: "scheduled_at", value: "" }));
    setBookingDate("");
    setBookingTimeSlot("");
    setAvailabilityError("");
    clearNavigationState();
  }, [
    dispatch,
    location.pathname,
    location.search,
    location.state,
    navigate,
    allProductsCollection,
    productCollections,
    serviceCollections,
    showServices,
  ]);

  const isHomeNavigationActive = activeTab === "shop" && !selectedProduct && !selectedProductCollection;
  const isCollectionNavigationActive =
    activeTab === "shop" && Boolean(selectedProductCollection) && !isAllProductsOverviewView;
  const storeNavigationItems = [
    {
      id: "home",
      label: "Home",
      active: !isAboutPage && isHomeNavigationActive,
      onClick: openHomeSection,
    },
    showProducts
      ? {
          id: "shop",
          label: "Shop",
          active: !isAboutPage && isAllProductsOverviewView,
          onClick: () => openShopSection(),
        }
      : null,
    showProducts
      ? {
          id: "collections",
          label: "Collections",
          active: !isAboutPage && isCollectionNavigationActive,
          onClick: openCollectionsSection,
        }
      : null,
    showServices
      ? {
          id: "services",
          label: "Services",
          active: !isAboutPage && activeTab === "services",
          onClick: openServicesSection,
        }
      : null,
    {
      id: "about",
      label: "About",
      active: isAboutPage,
      onClick: openAboutSection,
    },
  ].filter(Boolean);

  return (
    <div className={styles.customerHomePage} style={customerThemeStyle}>
      {showStoreLoader ? (
        <div className={styles.customerHomeLoader} role="status" aria-live="polite">
          <img
            className={styles.customerHomeLoaderLogo}
            src={storeLogo}
            alt=""
            aria-hidden="true"
          />
          <div className={styles.customerHomeLoaderText}>
            <span>Preparing store</span>
            <small>Loading products and services</small>
          </div>
        </div>
      ) : null}
        <div
          className={`${styles.customerHomeContent} ${
            isNestedView ? styles.customerHomeContentDetail : ""
          } ${!isNestedView ? styles.customerHomeContentShop : ""} ${
            isWideProductCollectionView ? styles.customerHomeContentAllProductsOverview : ""
          }`}
      >
        <div
          className={`${styles.customerHomeScrollable} ${
            isNestedView ? styles.customerHomeScrollableDetail : ""
          } ${isWideProductCollectionView ? styles.customerHomeScrollableAllProductsOverview : ""}`}
          ref={scrollRef}
          onScroll={handleScrollableScroll}
        >
          {isAboutPage ? (
            <StoreAboutPage
              storeName={storeName}
              storeLogo={storeLogo}
              storeBannerImage={storeBannerImage}
              storeDescription={storeDescription}
              socialLinks={normalizedSocialLinks}
              addresses={footerAddresses}
              hours={footerHours}
              showProducts={showProducts}
              showServices={showServices}
              productCollections={productCollections}
              serviceCollections={serviceCollections}
              cartCount={cartCount}
              onHomeClick={openHomeSection}
              onViewCart={handleViewCart}
              navigationItems={storeNavigationItems}
              onExploreProducts={() => openShopSection()}
              onExploreServices={openServicesSection}
            />
          ) : !showServices && !showProducts ? (
            <div className={styles.customerHomeEmptyState}>
              <p className={styles.customerHomeEmptyTitle}>Nothing to display</p>
              <p className={styles.customerHomeEmptyText}>
                This store has hidden both products and services for now.
              </p>
            </div>
          ) : activeTab === "services" && showServices ? (
            activeService ? (
              <ServiceDetailView
                key={activeService?.id || activeService?.title || "service-detail"}
                service={activeService}
                storeName={storeName}
                shareOptions={shareOptions}
                onBack={() => setActiveService(null)}
                onBook={() => {
                  setBookingService(activeService);
                  resetBookingSchedule();
                }}
              />
            ) : selectedServiceCollection ? (
              <ServiceCollectionDetailView
                collection={selectedServiceCollection}
                onBack={() => setSelectedServiceCollection(null)}
                onSelectService={(service) => setActiveService(service)}
              />
            ) : (
            <>
              {serviceCollections.length ? (
                <ServiceCollectionsLanding
                  collections={serviceCollections}
                  sectionTitle={sectionTitle}
                  onSelectCollection={(collection) => setSelectedServiceCollection(collection)}
                  onSelectService={(service) => setActiveService(service)}
                  onHomeClick={openHomeSection}
                  onViewCart={handleViewCart}
                  storeLogo={storeLogo}
                  storeBannerImage={storeBannerImage}
                  storeName={storeName}
                  storeDescription={visibleStoreDescription}
                  cartCount={cartCount}
                  navigationItems={storeNavigationItems}
                  navigationMode={productNavMode}
                  onProductNavModeChange={setProductNavMode}
                  onReadMore={openAboutSection}
                  showReadMore={hasMoreStoreDescription}
                />
              ) : (
                <div className={styles.customerHomeEmptyState}>
                  <p className={styles.customerHomeEmptyTitle}>No services available</p>
                  <p className={styles.customerHomeEmptyText}>
                    Please check back soon for updated offerings.
                  </p>
                </div>
              )}
            </>
            )
          ) : selectedProduct ? (
            showProductDetailLoader ? (
              <ProductDetailLoader storeLogo={storeLogo} storeName={storeName} />
            ) : (
            <ProductDetailView
              key={`${detailProduct?.id || selectedProduct?.id || "product-detail"}-${
                detailProduct?.variations?.length || selectedProduct?.variations?.length || 0
              }-${detailProduct?.image || selectedProduct?.image || ""}`}
              product={detailProduct || selectedProduct}
              onBack={handleCloseProductDetail}
              storeName={storeName}
              cartCount={cartCount}
              onAddToCart={handleAddToCart}
              onViewCart={handleViewCart}
              isInCart={isDetailProductInCart}
            />
            )
          ) : selectedProductCollection ? (
            <CollectionDetailView
              key={selectedProductCollection?.id || selectedProductCollection?.title || "product-collection"}
              collection={selectedProductCollection}
              onHomeClick={openHomeSection}
              onSelectProduct={handleSelectProduct}
              onAddToCart={handleAddToCart}
              storeLogo={storeLogo}
              storeName={storeName}
              productCollections={productCollections}
              serviceCollections={serviceCollections}
              onSelectCollection={(collection) => setSelectedProductCollection(collection)}
              onSelectServiceCollection={(collection) => {
                setSelectedProductCollection(null);
                setActiveTab("services");
                setSelectedServiceCollection(collection);
              }}
              onViewCart={handleViewCart}
              cartCount={cartCount}
              navigationItems={storeNavigationItems}
            />
          ) : (
            <div className={styles.customerHomeCollections}>
              {productCollections.length ? (
                <ProductCollectionsLanding
                  collections={productCollections}
                  categories={storefrontCategories}
                  sectionTitle={sectionTitle}
                  onSelectCollection={(collection) => {
                    setProductNavMode("collections");
                    setSelectedProductCollection(collection);
                  }}
                  onSelectProduct={handleSelectProduct}
                  onAddToCart={handleAddToCart}
                  onHomeClick={openHomeSection}
                  onViewCart={handleViewCart}
                  onViewAllProducts={showProducts ? () => openShopSection() : null}
                  storeLogo={storeLogo}
                  storeBannerImage={storeBannerImage}
                  storeName={storeName}
                  storeDescription={visibleStoreDescription}
                  cartCount={cartCount}
                  navigationItems={storeNavigationItems}
                  onReadMore={openAboutSection}
                  showReadMore={hasMoreStoreDescription}
                />
              ) : (
                <div className={styles.customerHomeEmptyState}>
                  <p className={styles.customerHomeEmptyTitle}>No products available</p>
                  <p className={styles.customerHomeEmptyText}>
                    Check back soon for new arrivals.
                  </p>
                </div>
              )}
            </div>
          )}
          {!isNestedView && showScrollHint && (
            <div className={styles.customerHomeScrollHint} aria-hidden="true">
              <span className={styles.customerHomeScrollHintArrow}>↓</span>
            </div>
          )}
        </div>

        {bookingService && (
          <div className={styles.customerHomeBookingOverlay} role="dialog" aria-modal="true">
            <Button
              className={styles.customerHomeBookingBackdrop}
              type="button"
              aria-label="Close booking form"
              onClick={() => {
                setBookingService(null);
                resetBookingSchedule();
              }}
              unstyled
            />
            <div className={styles.customerHomeBookingSheet}>
              <div className={styles.customerHomeBookingHeader}>
                <span className={styles.customerHomeBookingTitle}>Bookings</span>
                <Button
                  className={styles.customerHomeBookingClose}
                  type="button"
                  aria-label="Close"
                  onClick={() => {
                    setBookingService(null);
                    resetBookingSchedule();
                  }}
                  unstyled
                >
                  ×
                </Button>
              </div>

              <div className={styles.customerHomeBookingSection}>
                <h3 className={styles.customerHomeBookingSectionTitle}>Booking Details</h3>
                <div className={styles.customerHomeBookingCard}>
                  <div className={styles.customerHomeBookingCardTop}>
                    <span className={styles.customerHomeBookingCardName}>
                      {bookingMeta.name || bookingService.title}
                    </span>
                    {bookingMeta.duration && (
                      <span className={styles.customerHomeBookingDuration}>
                        {bookingMeta.duration}
                      </span>
                    )}
                  </div>
                  <p className={`text-start ${styles.customerHomeBookingCardDesc}`}>
                    {bookingService.description}
                  </p>
                  <div className={styles.customerHomeBookingCardMeta}>
                    <span className={styles.customerHomeBookingCardTime}>
                      {bookingService.time}
                    </span>
                    {bookingMeta.price && (
                      <span className={styles.customerHomeBookingPrice}>
                        {bookingMeta.price}
                      </span>
                    )}
                  </div>
                </div>
              </div>

              <div className={styles.customerHomeBookingSection}>
                <h3 className={styles.customerHomeBookingSectionTitle}>Availability</h3>
                <div className={styles.customerHomeAvailability}>
                  {availableDays.length ? (
                    Object.entries(serviceAvailability).map(([day, details]) => {
                      if (!details?.available) {
                        return (
                          <div key={day} className={styles.customerHomeAvailabilityRow}>
                            <span className={styles.customerHomeAvailabilityDay}>{day}</span>
                            <span className={styles.customerHomeAvailabilityStatus}>Unavailable</span>
                          </div>
                        );
                      }
                      const slots = details?.time_slots || [];
                      return (
                        <div key={day} className={styles.customerHomeAvailabilityRow}>
                          <span className={styles.customerHomeAvailabilityDay}>{day}</span>
                          <div className={styles.customerHomeAvailabilitySlots}>
                            {slots.length ? (
                              slots.map((slot) => (
                                <span
                                  key={`${day}-${slot}`}
                                  className={styles.customerHomeAvailabilitySlot}
                                >
                                  {slot}
                                </span>
                              ))
                            ) : (
                              <span className={styles.customerHomeAvailabilityStatus}>
                                No time slots
                              </span>
                            )}
                          </div>
                        </div>
                      );
                    })
                  ) : (
                    <p className={styles.customerHomeAvailabilityEmpty}>
                      Availability not provided for this service.
                    </p>
                  )}
                </div>
              </div>

              <div className={styles.customerHomeBookingSection}>
                <h3 className={styles.customerHomeBookingSectionTitle}>Schedule</h3>
                <label className={styles.customerHomeBookingInputLabel}>
                  Date <span className={styles.customerHomeBookingRequired}>*</span>
                  <div className={styles.customerHomeBookingInputWrap}>
                    <input
                      className={styles.customerHomeBookingInput}
                      type="text"
                      value={bookingDate ? formatDateDisplayValue(bookingDate) : ""}
                      placeholder={
                        hasAvailability ? "Select an available date" : "Select a booking date"
                      }
                      readOnly
                    />
                  </div>
                  <div className={styles.customerHomeBookingCalendar}>
                    <div className={styles.customerHomeBookingCalendarHeader}>
                      <Button
                        className={styles.customerHomeBookingCalendarNav}
                        type="button"
                        onClick={() => setVisibleBookingMonth((prev) => shiftMonth(prev, -1))}
                        disabled={!canGoToPreviousBookingMonth}
                        unstyled
                      >
                        ‹
                      </Button>
                      <span className={styles.customerHomeBookingCalendarMonth}>
                        {bookingMonthLabel}
                      </span>
                      <Button
                        className={styles.customerHomeBookingCalendarNav}
                        type="button"
                        onClick={() => setVisibleBookingMonth((prev) => shiftMonth(prev, 1))}
                        unstyled
                      >
                        ›
                      </Button>
                    </div>
                    <div className={styles.customerHomeBookingCalendarWeekdays}>
                      {WEEKDAY_LABELS.map((day) => (
                        <span key={day} className={styles.customerHomeBookingCalendarWeekday}>
                          {day}
                        </span>
                      ))}
                    </div>
                    <div className={styles.customerHomeBookingCalendarGrid}>
                      {bookingCalendarDays.map((day) => {
                        const isSelected = bookingDate === day.iso;
                        return (
                          <Button
                            key={day.iso}
                            className={`${styles.customerHomeBookingCalendarDay} ${
                              !day.isCurrentMonth ? styles.customerHomeBookingCalendarDayMuted : ""
                            } ${
                              day.isSelectable ? styles.customerHomeBookingCalendarDayAvailable : ""
                            } ${
                              isSelected ? styles.customerHomeBookingCalendarDaySelected : ""
                            }`}
                            type="button"
                            disabled={!day.isSelectable}
                            onClick={() => {
                              setBookingDate(day.iso);
                              setBookingTimeSlot("");
                              setAvailabilityError("");
                            }}
                            unstyled
                          >
                            {day.dayLabel}
                          </Button>
                        );
                      })}
                    </div>
                  </div>
                </label>
                <label className={styles.customerHomeBookingInputLabel}>
                  Time <span className={styles.customerHomeBookingRequired}>*</span>
                  <div className={styles.customerHomeBookingInputWrap}>
                    {hasAvailability ? (
                      <>
                        <select
                          className={styles.customerHomeBookingSelect}
                          value={bookingTimeSlot}
                          onChange={(event) => setBookingTimeSlot(event.target.value)}
                          disabled={!selectedDayAvailability?.available}
                        >
                          <option value="" disabled>
                            Select Time
                          </option>
                          {availableTimeSlots.map((time) => (
                            <option key={time} value={time}>
                              {time}
                            </option>
                          ))}
                        </select>
                        <span className={styles.customerHomeBookingSelectIcon}>▾</span>
                      </>
                    ) : (
                      <input
                        className={styles.customerHomeBookingInput}
                        type="time"
                        value={bookingTimeSlot}
                        onChange={(event) => setBookingTimeSlot(event.target.value)}
                      />
                    )}
                  </div>
                </label>
                {availabilityError && (
                  <p className={styles.customerHomeBookingSubtle}>{availabilityError}</p>
                )}
                <label className={styles.customerHomeBookingInputLabel}>
                  Location Type <span className={styles.customerHomeBookingRequired}>*</span>
                  <div className={styles.customerHomeBookingInputWrap}>
                    <select
                      className={styles.customerHomeBookingSelect}
                      value={bookingMetadata.location_type || "in_person"}
                      onChange={(event) =>
                        dispatch(
                          updateBookingMetadataField({
                            field: "location_type",
                            value: event.target.value,
                          })
                        )
                      }
                    >
                      <option value="in_person">In-person</option>
                      <option value="virtual">Virtual</option>
                    </select>
                    <span className={styles.customerHomeBookingSelectIcon}>▾</span>
                  </div>
                </label>
              </div>

              <div className={styles.customerHomeBookingSection}>
                <h3 className={styles.customerHomeBookingSectionTitle}>Customer Details</h3>
                <label className={styles.customerHomeBookingInputLabel}>
                  Full Name <span className={styles.customerHomeBookingRequired}>*</span>
                  <div className={styles.customerHomeBookingInputWrap}>
                    <input
                      className={styles.customerHomeBookingInput}
                      type="text"
                      placeholder="Customer name"
                      value={bookingMetadata.customer_name || ""}
                      onChange={(event) =>
                        dispatch(
                          updateBookingMetadataField({
                            field: "customer_name",
                            value: event.target.value,
                          })
                        )
                      }
                    />
                  </div>
                </label>
                <label className={styles.customerHomeBookingInputLabel}>
                  Email <span className={styles.customerHomeBookingRequired}>*</span>
                  <div className={styles.customerHomeBookingInputWrap}>
                    <input
                      className={styles.customerHomeBookingInput}
                      type="email"
                      placeholder="Email"
                      value={bookingMetadata.customer_email || ""}
                      onChange={(event) => {
                        const value = event.target.value;
                        dispatch(
                          updateBookingMetadataField({
                            field: "customer_email",
                            value,
                          })
                        );
                        dispatch(updateBookingField({ field: "email", value }));
                      }}
                    />
                  </div>
                </label>
                <label className={styles.customerHomeBookingInputLabel}>
                  Mobile Phone <span className={styles.customerHomeBookingRequired}>*</span>
                  <div className={styles.customerHomeBookingInputWrap}>
                    <input
                      className={styles.customerHomeBookingInput}
                      type="tel"
                      placeholder="+2348012345678"
                      value={bookingMetadata.customer_phone || ""}
                      onChange={(event) =>
                        dispatch(
                          updateBookingMetadataField({
                            field: "customer_phone",
                            value: event.target.value,
                          })
                        )
                      }
                    />
                  </div>
                </label>
                <label className={styles.customerHomeBookingInputLabel}>
                  Notes
                  <div className={styles.customerHomeBookingInputWrap}>
                    <textarea
                      className={styles.customerHomeBookingInput}
                      placeholder="Additional notes (optional)"
                      rows={3}
                      value={bookingMetadata.notes || ""}
                      onChange={(event) =>
                        dispatch(
                          updateBookingMetadataField({
                            field: "notes",
                            value: event.target.value,
                          })
                        )
                      }
                    />
                  </div>
                </label>
              </div>

              <div className={styles.customerHomeBookingSection}>
                <h3 className={styles.customerHomeBookingSectionTitle}>Payment</h3>
                <p className={styles.customerHomeBookingSubtle}>
                  Pay securely with Paystack
                </p>
                <div className={styles.customerHomeBookingTotalRow}>
                  <span>Total</span>
                  <span>{bookingAmountLabel}</span>
                </div>
                <div className={styles.customerHomeBookingPaymentRow}>
                  <Button
                    className={`${styles.customerHomeBookingPaymentButton} ${styles.customerHomeBookingPaymentActive}`}
                    type="button"
                    aria-pressed="true"
                    unstyled
                  >
                    <span className={styles.customerHomeBookingPaymentDot} aria-hidden="true" />
                    <img
                      className={styles.customerHomeBookingPaymentLogo}
                      src="https://upload.wikimedia.org/wikipedia/commons/f/f9/Paystack_Logo.svg"
                      alt="Paystack"
                      loading="lazy"
                    />
                  </Button>
                  <Button
                    className={`${styles.customerHomeBookingSubmit} ${styles.customerHomeBookingSubmitInline}`}
                    type="button"
                    onClick={handleBookService}
                    disabled={bookingLoading || !isScheduleValid}
                    unstyled
                  >
                    {bookingLoading ? "Booking..." : "Pay and Book Appointment"}
                  </Button>
                </div>
                {bookingError && (
                  <p className={styles.customerHomeBookingSubtle}>
                    {typeof bookingError === "string"
                      ? bookingError
                      : bookingError?.message || "Unable to book this service right now."}
                  </p>
                )}
                <p className={styles.customerHomeBookingFinePrint}>
                  By clicking the Paystack payment button, you agree to make your
                  purchase from {storeName} as merchant of record for this transaction.
                </p>
              </div>
            </div>
          </div>
        )}

        {confirmedBooking && (
          <BookingConfirmation
            service={confirmedBooking.service}
            scheduledAt={confirmedBooking.scheduledAt}
            timezone={confirmedBooking.timezone}
            locationType={confirmedBooking.locationType}
            onClose={() => setConfirmedBooking(null)}
            onCancel={() => {
              setCancelBooking(confirmedBooking);
              setConfirmedBooking(null);
            }}
          />
        )}

        {cancelBooking && (
          <CancelAppointment
            service={cancelBooking.service}
            scheduledAt={cancelBooking.scheduledAt}
            timezone={cancelBooking.timezone}
            onClose={() => setCancelBooking(null)}
            onConfirm={() => {
              setCancelledBooking(cancelBooking);
              setCancelBooking(null);
            }}
          />
        )}

        {cancelledBooking && (
          <CancelledSuccess
            service={cancelledBooking.service}
            scheduledAt={cancelledBooking.scheduledAt}
            timezone={cancelledBooking.timezone}
            onClose={() => {
              setActiveTab("services");
              handleCloseProductDetail();
              setActiveService(null);
              setBookingService(null);
              resetBookingSchedule();
              setConfirmedBooking(null);
              setCancelBooking(null);
              setCancelledBooking(null);
            }}
            onReschedule={() => {
              setBookingService(cancelledBooking.service);
              dispatch(
                updateBookingMetadataField({
                  field: "scheduled_at",
                  value: cancelledBooking.scheduledAt || "",
                })
              );
              dispatch(
                updateBookingMetadataField({
                  field: "timezone",
                  value: cancelledBooking.timezone || bookingMetadata.timezone || defaultTimeZone,
                })
              );
              dispatch(
                updateBookingMetadataField({
                  field: "location_type",
                  value: cancelledBooking.locationType || bookingMetadata.location_type || "in_person",
                })
              );
              setCancelledBooking(null);
            }}
          />
        )}
      </div>

      <CustomerStoreFooter
        storeName={storeName}
        storeDescription={storeDescription}
        socialLinks={normalizedSocialLinks}
        addresses={footerAddresses}
        hours={footerHours}
        showProducts={showProducts}
        showServices={showServices}
        onShopAll={() => openShopSection()}
        onServices={openServicesSection}
        onViewCart={handleViewCart}
        onReadMore={openAboutSection}
      />
    </div>
  );
};

export default CustomersHome;
