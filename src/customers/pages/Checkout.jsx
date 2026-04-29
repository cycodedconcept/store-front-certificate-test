import React, { useMemo, useState, useEffect } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { useDispatch, useSelector } from "react-redux";
import Swal from "sweetalert2";
import {
  checkoutProduct,
  getOnlineEcommerceStore,
  getProductDetails,
  getShippingRates,
} from "../../slice/customerFacingSlice";
import styles from "../../styles.module.css";
import Button from "../../components/ui/Button";
import {
  buildCustomerThemeStyle,
  readStoredCustomerTheme,
  writeStoredCustomerTheme,
} from "../customerTheme";
import { resolveStorefrontContext } from "../../utils/storefrontContext";

const CART_KEY = "mycroshop.cart";
const DUTIES_FEE = 1;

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

const getCartItemKey = (item) =>
  `${item?.id ?? "item"}::${getCartItemVariantSignature(item) || "default"}`;

const getCartItemOptions = (item) => {
  const selectedOptions = Array.isArray(item?.selectedOptions)
    ? item.selectedOptions
        .map((entry) => ({
          label: entry?.variationName || "Option",
          value: entry?.optionLabel || "",
        }))
        .filter((entry) => entry.value)
    : [];
  if (selectedOptions.length) return selectedOptions;

  const fallbackOptions = [];
  if (item?.size) {
    fallbackOptions.push({ label: "Size", value: item.size });
  }
  if (item?.color) {
    fallbackOptions.push({ label: "Color", value: item.color });
  }
  return fallbackOptions;
};

const normalizeCartItems = (items) => {
  const map = new Map();
  (Array.isArray(items) ? items : []).forEach((item) => {
    const key = getCartItemKey(item);
    const existing = map.get(key);
    if (existing) {
      map.set(key, {
        ...existing,
        quantity: (existing.quantity || 0) + (Number(item?.quantity) || 0),
      });
    } else {
      map.set(key, { ...item, quantity: Number(item?.quantity) || 1 });
    }
  });
  return Array.from(map.values());
};

const formatNaira = (value) => {
  if (value === null || value === undefined || value === "") return "";
  const numberValue = Number(value);
  if (!Number.isFinite(numberValue)) return String(value);
  const hasDecimals = numberValue % 1 !== 0;
  return `₦${numberValue.toLocaleString("en-NG", {
    minimumFractionDigits: hasDecimals ? 2 : 0,
    maximumFractionDigits: hasDecimals ? 2 : 0,
  })}`;
};

const generateIdempotencyKey = (length = 12) => {
  const chars = "abcdefghijklmnopqrstuvwxyz0123456789";
  const bytes = new Uint8Array(length);
  if (globalThis.crypto?.getRandomValues) {
    globalThis.crypto.getRandomValues(bytes);
    return Array.from(bytes, (byte) => chars[byte % chars.length]).join("");
  }
  let result = "";
  for (let i = 0; i < length; i += 1) {
    result += chars[Math.floor(Math.random() * chars.length)];
  }
  return result;
};

const getCartSelectedOptionIds = (item) =>
  (Array.isArray(item?.selectedOptions) ? item.selectedOptions : [])
    .map((entry) => entry?.optionId)
    .map((value) => (value === null || value === undefined || value === "" ? "" : String(value)))
    .filter(Boolean)
    .sort();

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

  return candidates.find(Array.isArray) || [];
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
      .map((value) => (value === null || value === undefined || value === "" ? "" : String(value)))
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

  return nestedCollections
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
    .map((value) => (value === null || value === undefined || value === "" ? "" : String(value)))
    .filter(Boolean)
    .sort();
};

const resolveCheckoutVariantId = (item, product) => {
  const directVariantId = item?.variant_id ?? item?.variantId ?? null;
  if (directVariantId !== null && directVariantId !== undefined && directVariantId !== "") {
    return directVariantId;
  }

  const selectedOptionIdsFromCart = getCartSelectedOptionIds(item);
  const derivedSelections = product ? resolveDerivedSelectionEntries(item, product) : [];
  const selectedOptionIds = (selectedOptionIdsFromCart.length
    ? selectedOptionIdsFromCart
    : derivedSelections.map((entry) => entry.optionId)
  )
    .map(String)
    .sort();
  if (!selectedOptionIds.length || !product) return null;

  const matchedRecord = getProductVariantRecords(product).find((record) => {
    const recordOptionIds = getVariantRecordOptionIds(record);
    if (!recordOptionIds.length || recordOptionIds.length !== selectedOptionIds.length) {
      return false;
    }

    return recordOptionIds.every((value, index) => value === selectedOptionIds[index]);
  });

  return matchedRecord ? getExplicitVariantId(matchedRecord) : null;
};

const resolveCheckoutVariationOptionId = (item, product) => {
  const directVariationOptionId =
    item?.variation_option_id ?? item?.variationOptionId ?? null;
  if (
    directVariationOptionId !== null &&
    directVariationOptionId !== undefined &&
    directVariationOptionId !== ""
  ) {
    return directVariationOptionId;
  }

  const selectedOptionIdsFromCart = getCartSelectedOptionIds(item);
  if (selectedOptionIdsFromCart.length === 1) {
    return selectedOptionIdsFromCart[0];
  }

  const derivedSelections = product ? resolveDerivedSelectionEntries(item, product) : [];
  if (derivedSelections.length === 1) {
    return derivedSelections[0].optionId;
  }

  const variationGroups = getProductVariationGroups(product);
  if (variationGroups.length === 1) {
    const onlyOptions = getVariationOptions(variationGroups[0]);
    if (onlyOptions.length === 1) {
      return getVariationOptionId(onlyOptions[0]);
    }
  }

  return null;
};

const extractStoreProduct = (entry) =>
  entry?.Product ||
  entry?.StoreProduct ||
  entry?.product ||
  entry?.store_product ||
  entry;

const normalizeSelectionValue = (value) =>
  (value ?? "").toString().trim().toLowerCase();

const getProductVariationGroups = (product) => {
  const candidates = [
    product?.variations,
    product?.variants,
    product?.product_variations,
    product?.product_variants,
    product?.ProductVariations,
    product?.ProductVariation,
    product?.ProductVariants,
    product?.StoreProductVariations,
    product?.StoreProductVariants,
    product?.variation_groups,
    product?.VariationGroups,
    product?.options,
    product?.variant_options,
    product?.ProductVariationOptions,
    product?.variation_options,
    product?.raw?.variations,
    product?.raw?.variants,
    product?.raw?.product_variations,
    product?.raw?.product_variants,
    product?.raw?.ProductVariations,
    product?.raw?.ProductVariation,
    product?.raw?.ProductVariants,
    product?.raw?.StoreProductVariations,
    product?.raw?.StoreProductVariants,
    product?.raw?.variation_groups,
    product?.raw?.VariationGroups,
    product?.raw?.options,
    product?.raw?.variant_options,
    product?.raw?.ProductVariationOptions,
    product?.raw?.variation_options,
  ];

  const groups = candidates.find((candidate) => Array.isArray(candidate) || Boolean(candidate));
  if (Array.isArray(groups)) return groups;
  return groups ? [groups] : [];
};

const getVariationOptions = (variation) => {
  const candidates = [
    variation?.options,
    variation?.variation_options,
    variation?.ProductVariationOptions,
    variation?.ProductVariationOption,
    variation?.StoreProductVariationOptions,
    variation?.VariantOptions,
    variation?.variant_options,
    variation?.values,
  ];

  const options = candidates.find((candidate) => Array.isArray(candidate) || Boolean(candidate));
  if (Array.isArray(options) && options.length) return options;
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
  if (Array.isArray(options)) return options;
  return options ? [options] : [];
};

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

const getVariationName = (variation) =>
  (
    variation?.variation_name ||
    variation?.variation_type ||
    "Variation"
  )
    .toString()
    .trim();

const getVariationOptionLabel = (option) =>
  (
    option?.option_display_name ||
    option?.option_value ||
    option?.value ||
    option?.label ||
    option?.name ||
    option?.title ||
    ""
  )
    .toString()
    .trim();

const getVariationOptionId = (option) =>
  option?.id ??
  option?.variation_option_id ??
  option?.variationOptionId ??
  option?.option_id ??
  option?.optionId ??
  null;

const getStoredSelectionLabel = (item, variation) => {
  const variationName = normalizeSelectionValue(getVariationName(variation));
  const directMatch = (Array.isArray(item?.selectedOptions) ? item.selectedOptions : []).find((entry) => {
    const entryVariationId = entry?.variationId ?? entry?.variation_id ?? null;
    const variationId = variation?.id ?? null;
    if (entryVariationId !== null && variationId !== null && String(entryVariationId) === String(variationId)) {
      return true;
    }

    const entryVariationName = normalizeSelectionValue(entry?.variationName || entry?.label);
    return Boolean(entryVariationName && variationName && entryVariationName === variationName);
  });

  if (directMatch?.optionLabel) return directMatch.optionLabel;
  if (directMatch?.value) return directMatch.value;

  const variationType = getVariationType(variation);
  if (variationType.includes("size") && item?.size) return item.size;
  if ((variationType.includes("color") || variationType.includes("colour")) && item?.color) {
    return item.color;
  }

  return "";
};

const resolveDerivedSelectionEntries = (item, product) => {
  const variationGroups = getProductVariationGroups(product);

  return variationGroups
    .map((variation) => {
      const optionIdFromCart = (Array.isArray(item?.selectedOptions) ? item.selectedOptions : [])
        .find((entry) => {
          const entryVariationId = entry?.variationId ?? entry?.variation_id ?? null;
          const variationId = variation?.id ?? null;
          if (entryVariationId !== null && variationId !== null && String(entryVariationId) === String(variationId)) {
            return true;
          }

          const entryVariationName = normalizeSelectionValue(entry?.variationName || entry?.label);
          const variationName = normalizeSelectionValue(getVariationName(variation));
          return Boolean(entryVariationName && variationName && entryVariationName === variationName);
        })
        ?.optionId;

      if (optionIdFromCart !== null && optionIdFromCart !== undefined && optionIdFromCart !== "") {
        return {
          variation,
          optionId: String(optionIdFromCart),
        };
      }

      const selectedLabel = normalizeSelectionValue(getStoredSelectionLabel(item, variation));
      if (!selectedLabel) return null;

      const matchedOption = getVariationOptions(variation).find(
        (option) => normalizeSelectionValue(getVariationOptionLabel(option)) === selectedLabel
      );
      const matchedOptionId = matchedOption ? getVariationOptionId(matchedOption) : null;
      if (matchedOptionId === null || matchedOptionId === undefined || matchedOptionId === "") {
        return null;
      }

      return {
        variation,
        optionId: String(matchedOptionId),
      };
    })
    .filter(Boolean);
};

const getCheckoutItemSelectionDepth = (item) => {
  const explicitVariationCount = Number(item?.variation_count);
  if (Number.isFinite(explicitVariationCount) && explicitVariationCount >= 0) {
    return explicitVariationCount;
  }

  const selectedOptions = Array.isArray(item?.selectedOptions) ? item.selectedOptions : [];
  if (selectedOptions.length) {
    return selectedOptions.filter((entry) => entry?.optionId || entry?.optionLabel).length;
  }

  if (item?.variation_option_id ?? item?.variationOptionId) {
    return 1;
  }

  if (item?.variation_id ?? item?.variationId ?? item?.variant_id ?? item?.variantId) {
    return 2;
  }

  return 0;
};

const getProductVariationGroupCount = (product) =>
  getProductVariationGroups(product).filter((variation) => getVariationOptions(variation).length)
    .length;

const normalizeCheckoutItemMode = (value) => {
  const normalized = (value ?? "").toString().trim().toLowerCase();
  if (!normalized) return "";
  if (["multi", "multiple", "multi_variation", "multi-variation"].includes(normalized)) {
    return "multi";
  }
  if (["single", "single_variation", "single-variation"].includes(normalized)) {
    return "single";
  }
  if (["plain", "none", "no_variation", "no-variation"].includes(normalized)) {
    return "plain";
  }
  return "";
};

const resolveCheckoutItemMode = (item, product) => {
  const explicitMode = normalizeCheckoutItemMode(
    item?.checkout_item_mode ?? item?.checkoutItemMode
  );
  if (explicitMode) return explicitMode;

  const variationGroupCount = getProductVariationGroupCount(product);
  if (variationGroupCount > 1) return "multi";
  if (variationGroupCount === 1) return "single";

  const directVariantId = item?.variant_id ?? item?.variantId ?? null;
  if (directVariantId !== null && directVariantId !== undefined && directVariantId !== "") {
    return "multi";
  }

  const directVariationOptionId =
    item?.variation_option_id ?? item?.variationOptionId ?? null;
  if (
    directVariationOptionId !== null &&
    directVariationOptionId !== undefined &&
    directVariationOptionId !== ""
  ) {
    return "single";
  }

  const selectionDepth = getCheckoutItemSelectionDepth(item);
  if (selectionDepth > 1) return "multi";
  if (selectionDepth === 1) return "single";
  return "plain";
};

const hydrateCheckoutCartItem = (item, product) => {
  const checkoutItemMode = resolveCheckoutItemMode(item, product);
  const variationGroupCount = getProductVariationGroupCount(product);
  const resolvedVariantId =
    checkoutItemMode === "multi" ? resolveCheckoutVariantId(item, product) : null;
  const resolvedVariationOptionId =
    checkoutItemMode === "single" ? resolveCheckoutVariationOptionId(item, product) : null;
  const fallbackVariationCount =
    checkoutItemMode === "multi" ? 2 : checkoutItemMode === "single" ? 1 : 0;

  return {
    ...item,
    checkout_item_mode: checkoutItemMode,
    variation_group_count: variationGroupCount || fallbackVariationCount,
    variation_count: variationGroupCount || fallbackVariationCount,
    variant_id:
      checkoutItemMode === "multi"
        ? resolvedVariantId ?? item?.variant_id ?? item?.variantId ?? null
        : null,
    variation_option_id:
      checkoutItemMode === "single"
        ? resolvedVariationOptionId ??
          item?.variation_option_id ??
          item?.variationOptionId ??
          null
        : null,
  };
};

const Checkout = () => {
  const dispatch = useDispatch();
  const navigate = useNavigate();
  const location = useLocation();
  const token = localStorage.getItem("token");
  const {
    content,
    checkoutLoading,
    shippingRates,
    shippingRatesLoading,
    shippingRatesError,
  } = useSelector((state) => state.customer);
  const storeData = content?.data?.store;
  const { tenantId: resolvedTenantId, storeSlug: resolvedStoreSlug } = useMemo(
    () => resolveStorefrontContext({ search: location.search, storeData }),
    [location.search, storeData]
  );
  const [storedTheme, setStoredTheme] = useState(() => readStoredCustomerTheme());
  const storeName = storeData?.store_name || "Awesome Store";
  const customerThemeStyle = useMemo(
    () => buildCustomerThemeStyle(storeData?.selected_theme || storedTheme),
    [storeData?.selected_theme, storedTheme]
  );
  const onlineStoreId =
    storeData?.id ?? storeData?.store_id ?? storeData?.online_store_id ?? null;
  const [cartItems, setCartItems] = useState(() => readCartItems());
  const [showOrderSummary, setShowOrderSummary] = useState(false);
  const [billing, setBilling] = useState({
    firstName: "",
    lastName: "",
    email: "",
    address: "",
    country: "",
    state: "",
    city: "",
    phone: "",
  });
  const [idempotencyKey] = useState(() => generateIdempotencyKey(12));
  const [selectedShippingRateId, setSelectedShippingRateId] = useState("");
  const storefrontProductsById = useMemo(() => {
    const map = new Map();
    const collectionEntries = content?.data?.product_collections?.items ?? [];
    const looseProducts = content?.data?.products_not_in_collections?.items ?? [];

    collectionEntries.forEach((collection) => {
      const products = Array.isArray(collection?.StoreCollectionProducts)
        ? collection.StoreCollectionProducts
        : [];
      products.forEach((entry) => {
        const product = extractStoreProduct(entry);
        const productId = product?.id ?? product?.product_id;
        if (productId !== null && productId !== undefined) {
          map.set(String(productId), product);
        }
      });
    });

    looseProducts.forEach((product) => {
      const productId = product?.id ?? product?.product_id;
      if (productId !== null && productId !== undefined) {
        map.set(String(productId), product);
      }
    });

    return map;
  }, [content]);
  const cartCount = useMemo(() => cartItems.length, [cartItems]);
  const cartSubtotal = useMemo(
    () =>
      cartItems.reduce(
        (sum, item) => sum + (Number(item?.unitPrice) || 0) * (Number(item?.quantity) || 0),
        0
      ),
    [cartItems]
  );
  const sortedShippingRates = useMemo(
    () =>
      [...(Array.isArray(shippingRates) ? shippingRates : [])].sort((left, right) => {
        const orderDelta = Number(left?.sort_order ?? 0) - Number(right?.sort_order ?? 0);
        if (orderDelta !== 0) return orderDelta;
        return String(left?.zone_name ?? "").localeCompare(String(right?.zone_name ?? ""));
      }),
    [shippingRates]
  );
  const selectedShippingRate = useMemo(
    () =>
      sortedShippingRates.find(
        (rate) => String(rate?.id ?? "") === String(selectedShippingRateId)
      ) || null,
    [selectedShippingRateId, sortedShippingRates]
  );
  const shippingRatesErrorMessage = useMemo(() => {
    if (!shippingRatesError) return "";
    if (typeof shippingRatesError === "string") return shippingRatesError;
    return (
      shippingRatesError?.message ||
      shippingRatesError?.error ||
      "We couldn't load shipping rates right now."
    );
  }, [shippingRatesError]);
  const selectedShippingAmount =
    cartCount && selectedShippingRate ? Number(selectedShippingRate?.price) || 0 : 0;
  const dutiesAmount = cartCount ? DUTIES_FEE : 0;

  useEffect(() => {
    if (!storeData && resolvedTenantId && resolvedStoreSlug) {
      dispatch(
        getOnlineEcommerceStore({
          token,
          tenant_id: resolvedTenantId,
          store: resolvedStoreSlug,
        })
      );
    }
  }, [dispatch, resolvedStoreSlug, resolvedTenantId, storeData, token]);

  useEffect(() => {
    if (!resolvedTenantId || !resolvedStoreSlug) return;
    dispatch(
      getShippingRates({
        token,
        tenant_id: resolvedTenantId,
        store: resolvedStoreSlug,
      })
    );
  }, [dispatch, resolvedStoreSlug, resolvedTenantId, token]);

  useEffect(() => {
    if (!sortedShippingRates.length) {
      setSelectedShippingRateId("");
      return;
    }

    setSelectedShippingRateId((currentRateId) => {
      if (
        currentRateId &&
        sortedShippingRates.some(
          (rate) => String(rate?.id ?? "") === String(currentRateId)
        )
      ) {
        return currentRateId;
      }

      return String(sortedShippingRates[0]?.id ?? "");
    });
  }, [sortedShippingRates]);

  useEffect(() => {
    if (!storeData?.selected_theme) return;
    writeStoredCustomerTheme(storeData.selected_theme);
    setStoredTheme(storeData.selected_theme);
  }, [storeData?.selected_theme]);

  useEffect(() => {
    console.log("Checkout cart items:", cartItems);
  }, [cartItems]);

  const feesTotal = selectedShippingAmount + dutiesAmount;
  const orderTotal = cartSubtotal + feesTotal;

  const updateCart = (updater) => {
    setCartItems((prev) => {
      const next = normalizeCartItems(updater(prev));
      writeCartItems(next);
      return next;
    });
  };

  const handleClearCart = () => updateCart(() => []);

  const handleRemoveItem = (itemId, itemSignature) => {
    updateCart((prev) =>
      prev.filter(
        (item) =>
          !(
            item.id === itemId &&
            getCartItemVariantSignature(item) === itemSignature
          )
      )
    );
  };

  const handleQuantityChange = (itemId, itemSignature, delta) => {
    updateCart((prev) =>
      prev.map((item) => {
        if (item.id === itemId && getCartItemVariantSignature(item) === itemSignature) {
          const nextQuantity = Math.max(1, (Number(item.quantity) || 1) + delta);
          return { ...item, quantity: nextQuantity };
        }
        return item;
      })
    );
  };

  const updateBillingField = (field, value) => {
    setBilling((prev) => ({ ...prev, [field]: value }));
  };

  const buildCheckoutProductLookup = async () => {
    const lookup = new Map(storefrontProductsById);
    if (!resolvedTenantId || !resolvedStoreSlug) return lookup;

    const missingProductIds = Array.from(
      new Set(
        cartItems
          .map((item) => {
            const productId = item?.product_id ?? item?.id ?? null;
            if (!productId) return null;

            const productRecord = lookup.get(String(productId)) || null;
            const checkoutItemMode = resolveCheckoutItemMode(item, productRecord);
            const needsVariantRecovery =
              checkoutItemMode === "multi" &&
              resolveCheckoutVariantId(item, productRecord) == null;
            const needsVariationOptionRecovery =
              checkoutItemMode === "single" &&
              resolveCheckoutVariationOptionId(item, productRecord) == null;

            return needsVariantRecovery || needsVariationOptionRecovery ? String(productId) : null;
          })
          .filter(Boolean)
      )
    );

    if (!missingProductIds.length) return lookup;

    const results = await Promise.all(
      missingProductIds.map((productId) =>
        dispatch(
          getProductDetails({
            tenant_id: resolvedTenantId,
            token,
            store: resolvedStoreSlug,
            productId,
          })
        )
      )
    );

    results.forEach((result, index) => {
      if (!getProductDetails.fulfilled.match(result)) return;
      const detailProduct = result?.payload?.data?.product ?? null;
      if (!detailProduct) return;

      const fallbackProductId = missingProductIds[index];
      const resolvedProductId = detailProduct?.id ?? detailProduct?.product_id ?? fallbackProductId;
      lookup.set(String(resolvedProductId), detailProduct);
    });

    return lookup;
  };

  const buildCheckoutItems = (productLookup = storefrontProductsById, sourceItems = cartItems) =>
    sourceItems.map((item) => {
      const productId = item?.product_id ?? item?.id ?? null;
      const quantity = Math.max(1, Number(item?.quantity) || 1);
      const productRecord =
        productId !== null && productId !== undefined
          ? productLookup.get(String(productId)) || null
          : null;
      const checkoutItemMode = resolveCheckoutItemMode(item, productRecord);
      const variantId = resolveCheckoutVariantId(item, productRecord);
      const variationOptionId = resolveCheckoutVariationOptionId(item, productRecord);

      if (
        checkoutItemMode === "multi" &&
        variantId !== null &&
        variantId !== undefined &&
        variantId !== ""
      ) {
        return {
          product_id: productId,
          variant_id: variantId,
          quantity,
        };
      }

      if (
        checkoutItemMode === "single" &&
        variationOptionId !== null &&
        variationOptionId !== undefined &&
        variationOptionId !== ""
      ) {
        return {
          product_id: productId,
          variation_option_id: variationOptionId,
          quantity,
        };
      }

      return {
        product_id: productId,
        quantity,
      };
    });

  const handleCheckoutOrder = async () => {
    const customerName = [billing.firstName, billing.lastName].filter(Boolean).join(" ").trim();
    const resolvedIdempotencyKey =
      idempotencyKey || generateIdempotencyKey(12);

    if (!cartItems.length) {
      await Swal.fire({
        icon: "info",
        title: "Cart is empty",
        text: "Please add at least one item to your cart before checking out.",
        confirmButtonText: "Ok",
        confirmButtonColor: customerThemeStyle["--customer-home-button"],
      });
      return;
    }
    if (!resolvedTenantId || !onlineStoreId || !resolvedStoreSlug) {
      await Swal.fire({
        icon: "error",
        title: "Store details missing",
        text: "We couldn't resolve the store information needed to place your order.",
        confirmButtonText: "Ok",
        confirmButtonColor: customerThemeStyle["--customer-home-button"],
      });
      return;
    }

    if (shippingRatesLoading) {
      await Swal.fire({
        icon: "info",
        title: "Shipping rates loading",
        text: "Please wait while we load the available shipping rates.",
        confirmButtonText: "Ok",
        confirmButtonColor: customerThemeStyle["--customer-home-button"],
      });
      return;
    }

    if (!selectedShippingRate) {
      await Swal.fire({
        icon: "warning",
        title: "Shipping option required",
        text: "Please select a shipping rate before placing your order.",
        confirmButtonText: "Ok",
        confirmButtonColor: customerThemeStyle["--customer-home-button"],
      });
      return;
    }

    const checkoutProductLookup = await buildCheckoutProductLookup();
    const resolvedCartItems = cartItems.map((item) => {
      const productId = item?.product_id ?? item?.id ?? null;
      const productRecord =
        productId !== null && productId !== undefined
          ? checkoutProductLookup.get(String(productId)) || null
          : null;
      return hydrateCheckoutCartItem(item, productRecord);
    });
    const cartItemsChanged =
      JSON.stringify(resolvedCartItems) !== JSON.stringify(cartItems);
    if (cartItemsChanged) {
      writeCartItems(resolvedCartItems);
      setCartItems(resolvedCartItems);
    }

    console.log("Resolved checkout cart items:", resolvedCartItems);

    const invalidVariationItem = resolvedCartItems.find((item) => {
      const productId = item?.product_id ?? item?.id ?? null;
      const productRecord =
        productId !== null && productId !== undefined
          ? checkoutProductLookup.get(String(productId)) || null
          : null;
      const checkoutItemMode = resolveCheckoutItemMode(item, productRecord);
      if (checkoutItemMode === "multi") {
        return resolveCheckoutVariantId(item, productRecord) == null;
      }
      if (checkoutItemMode === "single") {
        return resolveCheckoutVariationOptionId(item, productRecord) == null;
      }
      return false;
    });

    if (invalidVariationItem) {
      const productId = invalidVariationItem?.product_id ?? invalidVariationItem?.id ?? null;
      const productRecord =
        productId !== null && productId !== undefined
          ? checkoutProductLookup.get(String(productId)) || null
          : null;
      console.warn("Checkout item resolution failed:", {
        item: invalidVariationItem,
        checkoutItemMode: resolveCheckoutItemMode(invalidVariationItem, productRecord),
        variationGroupCount: getProductVariationGroupCount(productRecord),
        productRecord,
        derivedSelections: productRecord
          ? resolveDerivedSelectionEntries(invalidVariationItem, productRecord)
          : [],
        resolvedVariantId: productRecord
          ? resolveCheckoutVariantId(invalidVariationItem, productRecord)
          : null,
        resolvedVariationOptionId: productRecord
          ? resolveCheckoutVariationOptionId(invalidVariationItem, productRecord)
          : null,
      });
      await Swal.fire({
        icon: "warning",
        title: "Product option missing",
        text: `Please reselect the options for ${invalidVariationItem?.title || "this product"} before checking out.`,
        confirmButtonText: "Ok",
        confirmButtonColor: customerThemeStyle["--customer-home-button"],
      });
      return;
    }

    const items = buildCheckoutItems(checkoutProductLookup, resolvedCartItems);
    if (!customerName || !billing.email || !billing.address || !billing.city || !billing.state || !billing.country) {
      await Swal.fire({
        icon: "warning",
        title: "Incomplete details",
        text: "Please complete your billing details before placing the order.",
        confirmButtonText: "Ok",
        confirmButtonColor: customerThemeStyle["--customer-home-button"],
      });
      return;
    }

    const payload = {
      tenant_id: resolvedTenantId,
      online_store_id: onlineStoreId,
      customer_name: customerName,
      customer_email: billing.email,
      idempotency_key: resolvedIdempotencyKey,
      customer_phone: billing.phone || "",
      customer_address: billing.address,
      city: billing.city,
      state: billing.state,
      country: billing.country,
      payment_method: "paystack",
      items,
      shipping_amount: selectedShippingAmount,
      discount_amount: 0,
    };

    console.log("Checkout payload:", payload);

    const result = await dispatch(checkoutProduct({ payload, token }));
    if (checkoutProduct.fulfilled.match(result)) {
      const orderId =
        result?.payload?.data?.order?.id ??
        result?.payload?.data?.id ??
        result?.payload?.order?.id ??
        result?.payload?.order_id ??
        null;

      if (orderId !== null && orderId !== undefined) {
        localStorage.setItem("orderId", JSON.stringify(orderId));
      }

      writeCartItems([]);
      setCartItems([]);
      await Swal.fire({
        icon: "success",
        title: "Order placed",
        text: "Your order has been created successfully.",
        confirmButtonText: "Continue",
        confirmButtonColor: customerThemeStyle["--customer-home-button"],
      });
      navigate("/order", {
        state: {
          orderResponse: result.payload,
          storeName,
        },
      });
      return;
    }

    const errorMessage =
      result?.payload?.message ||
      result?.error?.message ||
      "Unable to place your order right now.";
    await Swal.fire({
      icon: "error",
      title: "Checkout failed",
      text: errorMessage,
      confirmButtonText: "Try Again",
      confirmButtonColor: customerThemeStyle["--customer-home-button"],
    });
  };

  return (
    <div className={styles.customerCheckoutPage} style={customerThemeStyle}>
      <div className={styles.customerCheckoutContent}>
        <header className={styles.customerCheckoutHeader}>
          <Button
            className={styles.customerCheckoutBackButton}
            type="button"
            onClick={() => {
              if (showOrderSummary) {
                setShowOrderSummary(false);
                return;
              }
              navigate(-1);
            }}
            aria-label="Back"
            unstyled
          >
            ←
          </Button>
          <h1 className={styles.customerCheckoutTitle}>{storeName}</h1>
          <Button
            className={styles.customerCheckoutCartButton}
            type="button"
            aria-label="Cart"
            onClick={() => navigate("/cart")}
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
            <span className={styles.customerCheckoutCartBadge}>{cartCount}</span>
          </Button>
        </header>

        {!showOrderSummary ? (
          <>
            <div className={styles.customerCheckoutCartMeta}>
              <div className={styles.customerCheckoutCartTitle}>
                <span>Your Cart</span>
                <span className={styles.customerCheckoutCartDivider}>|</span>
                <span>
                  {cartCount} Item{cartCount === 1 ? "" : "s"}
                </span>
              </div>
              <Button
                className={styles.customerCheckoutClear}
                type="button"
                onClick={handleClearCart}
                disabled={!cartCount}
                unstyled
              >
                Clear cart
              </Button>
            </div>

            <div className={styles.customerCheckoutBody}>
              <div className={styles.customerCheckoutLeft}>
                {cartItems.length ? (
                  cartItems.map((item) => {
                    const itemSignature = getCartItemVariantSignature(item);
                    const itemOptions = getCartItemOptions(item);
                    return (
                      <section className={styles.customerCheckoutItem} key={getCartItemKey(item)}>
                        <img
                          className={styles.customerCheckoutItemImage}
                          src={item.image}
                          alt={item.title}
                        />
                        <div className={styles.customerCheckoutItemInfo}>
                          <div className={styles.customerCheckoutItemTop}>
                            <div>
                              <h2 className={styles.customerCheckoutItemTitle}>{item.title}</h2>
                              <span className={styles.customerCheckoutItemPrice}>
                                {item.priceLabel || formatNaira(item.unitPrice) || "Contact for price"}
                              </span>
                            </div>
                            <Button
                              className={styles.customerCheckoutTrash}
                              type="button"
                              aria-label="Remove"
                              onClick={() => handleRemoveItem(item.id, itemSignature)}
                              unstyled
                            >
                              <svg
                                viewBox="0 0 24 24"
                                width="18"
                                height="18"
                                fill="none"
                                stroke="currentColor"
                              >
                                <path d="M3 6h18" strokeWidth="2" strokeLinecap="round" />
                                <path d="M8 6V4h8v2" strokeWidth="2" strokeLinecap="round" />
                                <path d="M6 6l1 14h10l1-14" strokeWidth="2" strokeLinecap="round" />
                              </svg>
                            </Button>
                          </div>

                          <div className={styles.customerCheckoutQuantity}>
                            <Button
                              className={styles.customerCheckoutQtyButton}
                              type="button"
                              onClick={() => handleQuantityChange(item.id, itemSignature, -1)}
                              unstyled
                            >
                              −
                            </Button>
                            <span className={styles.customerCheckoutQtyValue}>{item.quantity}</span>
                            <Button
                              className={styles.customerCheckoutQtyButton}
                              type="button"
                              onClick={() => handleQuantityChange(item.id, itemSignature, 1)}
                              unstyled
                            >
                              +
                            </Button>
                          </div>

                          {itemOptions.length ? (
                            <div className={styles.customerCheckoutSizeBlock}>
                              <span className={styles.customerCheckoutLabel}>Options</span>
                              <div className={styles.customerCheckoutSizeOptions}>
                                {itemOptions.map((option) => (
                                  <span
                                    className={styles.customerCheckoutSizeOption}
                                    key={`${option.label}-${option.value}`}
                                  >
                                    {option.label}: {option.value}
                                  </span>
                                ))}
                              </div>
                            </div>
                          ) : null}
                        </div>
                      </section>
                    );
                  })
                ) : (
                  <p className={styles.customerCheckoutEmpty}>Your cart is empty.</p>
                )}

              </div>

              <aside className={styles.customerCheckoutRight}>
                <section className={styles.customerCheckoutTotal}>
                  <div className={styles.customerCheckoutTotalRow}>
                    <span>Total</span>
                    <span>{formatNaira(cartSubtotal)}</span>
                  </div>
                  <Button
                    className={styles.customerCheckoutCta}
                    type="button"
                    onClick={() => {
                      setShowOrderSummary(true);
                      window.scrollTo({ top: 0, behavior: "smooth" });
                    }}
                    disabled={!cartCount}
                    unstyled
                  >
                    Proceed to Checkout
                  </Button>
                </section>
              </aside>
            </div>
          </>
        ) : (
          <>
            <section className={styles.customerCheckoutOrderSummary}>
              <h2 className={styles.customerCheckoutSectionTitle}>Order Summary</h2>
              {cartItems.length ? (
                cartItems.map((item) => {
                  const itemOptions = getCartItemOptions(item);
                  return (
                    <div
                      className={styles.customerCheckoutSummaryCard}
                      key={`${getCartItemKey(item)}-summary`}
                    >
                      <img
                        className={styles.customerCheckoutSummaryImage}
                        src={item.image}
                        alt={item.title}
                      />
                      <div className={styles.customerCheckoutSummaryDetails}>
                        <h3>{item.title}</h3>
                        {itemOptions.map((option) => (
                          <div
                            className={styles.customerCheckoutSummaryMeta}
                            key={`${option.label}-${option.value}-summary`}
                          >
                            <span>{option.label}:</span>
                            <span>{option.value}</span>
                          </div>
                        ))}
                        <div className={styles.customerCheckoutSummaryMeta}>
                          <span>Quantity:</span>
                          <span>{item.quantity}</span>
                        </div>
                        <div className={styles.customerCheckoutSummaryMeta}>
                          <span>Total</span>
                          <span>
                            {formatNaira((Number(item.unitPrice) || 0) * (Number(item.quantity) || 0))}
                          </span>
                        </div>
                      </div>
                    </div>
                  );
                })
              ) : (
                <p className={styles.customerCheckoutEmpty}>Your cart is empty.</p>
              )}
              <div className={styles.customerCheckoutSummaryTotal}>
                <span>Total</span>
                <span>{formatNaira(orderTotal)}</span>
              </div>
            </section>

            <section className={styles.customerCheckoutBilling}>
              <h2 className={styles.customerCheckoutSectionTitle}>Billing Address</h2>
              <form className={styles.customerCheckoutBillingForm}>
                <label>
                  First Name <span>*</span>
                  <input
                    type="text"
                    placeholder="First Name"
                    value={billing.firstName}
                    onChange={(event) => updateBillingField("firstName", event.target.value)}
                  />
                </label>
                <label>
                  Last Name <span>*</span>
                  <input
                    type="text"
                    placeholder="Last Name"
                    value={billing.lastName}
                    onChange={(event) => updateBillingField("lastName", event.target.value)}
                  />
                </label>
                <label>
                  Email <span>*</span>
                  <input
                    type="email"
                    placeholder="Email"
                    value={billing.email}
                    onChange={(event) => updateBillingField("email", event.target.value)}
                  />
                </label>
                <label>
                  Address <span>*</span>
                  <input
                    type="text"
                    placeholder="Shipping address"
                    value={billing.address}
                    onChange={(event) => updateBillingField("address", event.target.value)}
                  />
                </label>
                <label>
                  Country <span>*</span>
                  <input
                    type="text"
                    placeholder="Country"
                    value={billing.country}
                    onChange={(event) => updateBillingField("country", event.target.value)}
                  />
                </label>
                <label>
                  State <span>*</span>
                  <input
                    type="text"
                    placeholder="State"
                    value={billing.state}
                    onChange={(event) => updateBillingField("state", event.target.value)}
                  />
                </label>
                <label>
                  City / Town <span>*</span>
                  <input
                    type="text"
                    placeholder="City / Town"
                    value={billing.city}
                    onChange={(event) => updateBillingField("city", event.target.value)}
                  />
                </label>
                <label>
                  Mobile Phone
                  <input
                    type="tel"
                    placeholder="Mobile Phone"
                    value={billing.phone}
                    onChange={(event) => updateBillingField("phone", event.target.value)}
                  />
                </label>
                <label>
                  Shipping Zone <span>*</span>
                  <select
                    value={selectedShippingRateId}
                    onChange={(event) => setSelectedShippingRateId(event.target.value)}
                    disabled={shippingRatesLoading || !sortedShippingRates.length}
                  >
                    {shippingRatesLoading ? (
                      <option value="">Loading shipping rates...</option>
                    ) : sortedShippingRates.length ? (
                      sortedShippingRates.map((rate) => (
                        <option key={rate.id} value={String(rate.id)}>
                          {rate.zone_name} - {formatNaira(rate.price)}
                        </option>
                      ))
                    ) : (
                      <option value="">No shipping rates available</option>
                    )}
                  </select>
                  {selectedShippingRate ? (
                    <small className={styles.customerCheckoutFieldHint}>
                      {selectedShippingRate.description || selectedShippingRate.zone_name}
                      {selectedShippingRate.estimated_days
                        ? ` · Delivery: ${selectedShippingRate.estimated_days}`
                        : ""}
                    </small>
                  ) : null}
                  {shippingRatesErrorMessage ? (
                    <small className={styles.customerCheckoutFieldError}>
                      {shippingRatesErrorMessage}
                    </small>
                  ) : null}
                </label>
              </form>
            </section>

            <section className={styles.customerCheckoutBillingSummary}>
              <h2 className={styles.customerCheckoutSectionTitle}>Billing Summary</h2>
              <div className={styles.customerCheckoutBillingRows}>
                <div>
                  <span>Total Items</span>
                  <span>{formatNaira(cartSubtotal)}</span>
                </div>
                <div>
                  <span>Shipping</span>
                  <span>{formatNaira(selectedShippingAmount)}</span>
                </div>
                <div>
                  <span>Duties, taxes & fees</span>
                  <span>{formatNaira(dutiesAmount)}</span>
                </div>
                <div className={styles.customerCheckoutBillingTotal}>
                  <span>Total Order</span>
                  <span>{formatNaira(orderTotal)}</span>
                </div>
              </div>
            </section>

            <section className={styles.customerCheckoutPayment}>
              <h2 className={styles.customerCheckoutSectionTitle}>Payment</h2>
              <p className={styles.customerCheckoutPaymentHint}>Select a payment Method</p>
              <div className={styles.customerCheckoutPaymentActions}>
                <div
                  className={`${styles.customerCheckoutPaymentOption} ${styles.customerCheckoutPaymentActive}`}
                  aria-label="Paystack"
                  role="img"
                >
                  <span className={styles.customerCheckoutRadio} />
                  <img
                    className={styles.customerCheckoutPaymentLogo}
                    src="https://upload.wikimedia.org/wikipedia/commons/f/f9/Paystack_Logo.svg"
                    alt="Paystack"
                    loading="lazy"
                  />
                </div>

                <Button
                  className={styles.customerCheckoutPayButton}
                  type="button"
                  onClick={handleCheckoutOrder}
                  disabled={checkoutLoading}
                  unstyled
                >
                  {checkoutLoading ? (
                    <>
                      <span
                        className="spinner-border spinner-border-sm"
                        role="status"
                        aria-hidden="true"
                        style={{ marginRight: "8px" }}
                      />
                      Processing...
                    </>
                  ) : (
                    "Pay and Place Order"
                  )}
                </Button>
              </div>
              <p className={styles.customerCheckoutPaymentNote}>
                By clicking on “Pay and Place Order”, you agree to make your purchase from{" "}
                {storeName} as merchant of record for this transaction
              </p>
            </section>
          </>
        )}
      </div>
    </div>
  );
};

export default Checkout;
