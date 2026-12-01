import api from "./api";
import type { BillingCycle } from "../utils/billingCycle";

export type CheckoutThemeMode = "light" | "dark";
/** "classic": imagem na coluna lateral; "banner": banner no topo, mobile first (estilo Viaje On). */
export type CheckoutLayout = "classic" | "banner";
export type CheckoutDiscountType = "fixed" | "percent";

export interface CheckoutAppearance {
  key: string;
  name: string;
  theme_mode: CheckoutThemeMode;
  layout?: CheckoutLayout;
  desktop_image_url?: string | null;
  mobile_banner_url?: string | null;
  active: boolean;
}

export interface CheckoutPixel {
  name: string;
  pixel_id: string;
  access_token: string;
  active: boolean;
  offer_keys: string[];
}

export interface CheckoutPublicPixel {
  name: string;
  pixel_id: string;
  active: boolean;
}

export type PriceHighlight = "installment" | "cash";

export interface CheckoutOffer {
  key: string;
  title: string;
  footer_product_label: string;
  plan_key: string;
  billing_cycle: BillingCycle;
  amount: string;
  active: boolean;
  subtitle?: string | null;
  checkout_key?: string | null;
  /** Plano único: esta oferta é a assinatura mensal, trimestral ou anual da página de vendas. */
  sales_slot?: BillingCycle | null;
  /** Trimestral e anual: parcelas no cartão (1 = só à vista) e valor fixo por número de parcelas ({"12": "97.00"}). */
  max_installments?: number;
  installment_fixed_values?: Record<string, string>;
  /** Com parcelas: o que fica em destaque no preço da página de vendas (a parcela ou o à vista). */
  price_highlight?: PriceHighlight;
  /** Mensal: 1ª mensalidade promocional e quando a promoção termina (ISO). */
  first_payment_amount?: string | null;
  first_payment_ends_at?: string | null;
}

/** Plano único à venda (página de vendas e tela de planos): a oferta mensal e a anual. */
export interface SalesPlanOffer {
  key: string;
  title: string;
  billing_cycle: BillingCycle;
  amount: string;
  /** Maior parcelamento no cartão (ex.: 12) e o valor da parcela nele. */
  max_installments?: number;
  installment_value?: string | null;
  /** Com parcelas: destaque na parcela ("12x de R$ 97") ou no à vista ("R$ 997/ano"). */
  price_highlight?: PriceHighlight;
  /** Promoção da 1ª mensalidade em vigor. */
  first_payment_amount?: string | null;
  first_payment_ends_at?: string | null;
}

export interface SalesPlan {
  monthly: SalesPlanOffer | null;
  /** Só quando marcado no Admin Master; marcado, entra no lugar do anual que não estiver marcado. */
  quarterly?: SalesPlanOffer | null;
  annual: SalesPlanOffer | null;
}

export const getPublicSalesPlan = async () => {
  const response = await api.get<SalesPlan>("/checkout/public/sales-plan");
  return response.data;
};

export const getPublicSalesVideo = async () => {
  const response = await api.get<SalesVideo | null>("/checkout/public/sales-video");
  return response.data;
};

const SALES_VIDEO_PARALLEL = 3;
const SALES_VIDEO_RETRIES = 3;

/**
 * Envia o vídeo da página de vendas em partes (o servidor diz o tamanho de cada uma), até três ao
 * mesmo tempo e com nova tentativa quando a rede falha. Devolve o endereço do arquivo final.
 */
export const uploadSalesVideo = async (file: Blob, onProgress?: (fraction: number) => void): Promise<string> => {
  const { data: start } = await api.post<{ name: string; chunk_size: number }>("/admin/checkout-settings/sales-video/uploads", {
    content_type: file.type,
    size: file.size
  });
  const base = `/admin/checkout-settings/sales-video/uploads/${start.name}`;
  const total = Math.max(1, Math.ceil(file.size / start.chunk_size));
  const sent = new Array<number>(total).fill(0);
  const report = () => onProgress?.(Math.min(1, sent.reduce((sum, value) => sum + value, 0) / file.size));

  const sendChunk = async (index: number) => {
    const part = file.slice(index * start.chunk_size, (index + 1) * start.chunk_size);
    for (let attempt = 1; ; attempt += 1) {
      try {
        await api.put(`${base}/chunks/${index}`, part, {
          headers: { "Content-Type": "application/octet-stream" },
          onUploadProgress: event => {
            sent[index] = event.loaded;
            report();
          }
        });
        sent[index] = part.size;
        report();
        return;
      } catch (error) {
        sent[index] = 0;
        if (attempt >= SALES_VIDEO_RETRIES) throw error;
        await new Promise(resolve => setTimeout(resolve, 1500 * attempt));
      }
    }
  };

  let next = 0;
  const worker = async () => {
    while (next < total) await sendChunk(next++);
  };
  await Promise.all(Array.from({ length: Math.min(SALES_VIDEO_PARALLEL, total) }, worker));
  const { data } = await api.post<{ url: string }>(`${base}/finish`, { chunks: total });
  return data.url;
};

export interface CheckoutCoupon {
  code: string;
  title: string;
  discount_type: CheckoutDiscountType;
  value: string;
  offer_keys: string[];
  active: boolean;
  usage_count?: number;
}

/** Vídeo da capa da página de vendas, no player próprio; sem ele, a página usa o do Panda. */
export interface SalesVideo {
  url: string;
  poster_url?: string | null;
  width?: number | null;
  height?: number | null;
  /** Cor do aviso de som e da barra de progresso (#RRGGBB). */
  color?: string | null;
}

export interface CheckoutSettings {
  id: number;
  is_active: boolean;
  offers: CheckoutOffer[];
  coupons: CheckoutCoupon[];
  checkouts: CheckoutAppearance[];
  pixels: CheckoutPixel[];
  sales_video?: SalesVideo | null;
  created_at: string;
  updated_at: string;
}

export interface CheckoutPublicConfig {
  theme_mode: CheckoutThemeMode;
  layout?: CheckoutLayout;
  desktop_image_url?: string | null;
  mobile_banner_url?: string | null;
  offer: CheckoutOffer;
  pixels: CheckoutPublicPixel[];
}

export interface CheckoutSessionPayload {
  offer_key: string;
  customer_name: string;
  customer_email: string;
  customer_document: string;
  customer_phone: string;
  customer_zipcode: string;
  coupon_code?: string | null;
  /** Origem da compra: UTMs do anúncio e o site de onde a pessoa veio. */
  utm?: Partial<Record<"utm_source" | "utm_medium" | "utm_campaign" | "utm_term" | "utm_content" | "referrer", string>>;
}

export interface CheckoutSession {
  token: string;
  offer_key: string;
  product_name: string;
  billing_cycle: string;
  amount: string;
  original_amount?: string | null;
  discount_amount?: string | null;
  applied_coupon_code?: string | null;
  status: string;
  payment_method?: string | null;
  pix_mode?: "automatic" | "conventional" | null;
  customer_name: string;
  customer_email: string;
  customer_document: string;
  customer_phone: string;
  customer_zipcode: string;
  pix_copy_paste?: string | null;
  pix_qr_code_base64?: string | null;
  pix_expiration_date?: string | null;
  paid_at?: string | null;
  password_defined_at?: string | null;
  user_exists: boolean;
  requires_password_setup: boolean;
  is_upgrade?: boolean;
  /** Renovação do plano antigo pelo valor que o cliente pagava (sem cupom e sem promoção). */
  is_legacy_renewal?: boolean;
  /** Upgrade de Profissional ou Agência antigo para o plano único (valor cheio, sem cupom e sem promoção). */
  is_legacy_upgrade?: boolean;
  locked_profile_fields?: Record<string, boolean> | null;
  /** 1ª cobrança promocional desta compra (mensal). */
  first_payment_amount?: string | null;
  /** Parcelas do cartão (1x à vista primeiro). */
  installment_options?: CheckoutInstallmentOption[];
}

export interface CheckoutInstallmentOption {
  count: number;
  value: string;
  total: string;
  no_interest: boolean;
}

export interface CheckoutCouponPreviewPayload {
  offer_key: string;
  coupon_code: string;
}

export interface CheckoutCouponPreview {
  offer_key: string;
  amount: string;
  original_amount: string;
  discount_amount: string;
  applied_coupon_code: string;
}

export interface CheckoutCardPayload {
  token: string;
  holder_name: string;
  card_number: string;
  expiry_month: string;
  expiry_year: string;
  ccv: string;
  installment_count: number;
  remote_ip?: string | null;
}

export interface CheckoutTrackPayload {
  event_name: string;
  step?: string | null;
  status?: string | null;
  payment_method?: string | null;
  duration_ms?: number | null;
  error_message?: string | null;
  metadata?: Record<string, unknown> | null;
}

export interface CheckoutTrackingItem {
  id: number;
  token: string;
  offer_key: string;
  customer_name: string;
  customer_email: string;
  customer_document?: string | null;
  customer_phone: string;
  customer_zipcode: string;
  payment_method_selected?: string | null;
  signed_at?: string | null;
  password_defined_at?: string | null;
  created_at: string;
  updated_at: string;
  events_count: number;
  success_events_count: number;
  error_events_count: number;
  last_event_name?: string | null;
  last_event_at?: string | null;
  last_ip_address?: string | null;
  last_ip_city?: string | null;
  last_ip_region?: string | null;
  last_ip_country?: string | null;
  total_time_seconds?: number | null;
  sessions_count?: number;
}

export interface CheckoutTrackingEventItem {
  id: number;
  token: string;
  offer_key: string;
  event_name: string;
  step?: string | null;
  status?: string | null;
  payment_method?: string | null;
  duration_ms?: number | null;
  error_message?: string | null;
  ip_address?: string | null;
  ip_country?: string | null;
  ip_region?: string | null;
  ip_city?: string | null;
  created_at: string;
}

export interface CheckoutTrackingDocumentDetail {
  customer_document: string;
  customer_name: string;
  customer_email: string;
  customer_phone: string;
  sessions_count: number;
  events_count: number;
  error_events_count: number;
  signed_count: number;
  password_defined_count: number;
  first_seen_at?: string | null;
  last_seen_at?: string | null;
  events: CheckoutTrackingEventItem[];
}

export interface CheckoutOfferReportItem {
  offer_key: string;
  offer_title: string;
  checkout_key?: string | null;
  is_active: boolean;
  signed_count: number;
  upgrade_count: number;
  direct_count: number;
  total_count: number;
  last_signed_at?: string | null;
}

export const getAdminCheckoutSettings = async () => {
  const response = await api.get<CheckoutSettings>("/admin/checkout-settings");
  return response.data;
};

export const saveAdminCheckoutSettings = async (payload: Omit<CheckoutSettings, "id" | "created_at" | "updated_at">) => {
  const response = await api.put<CheckoutSettings>("/admin/checkout-settings", payload);
  return response.data;
};

export const getCheckoutConfig = async (offerKey: string) => {
  const response = await api.get<CheckoutPublicConfig>(`/checkout/public/config/${offerKey}`);
  return response.data;
};

export const createCheckoutSession = async (payload: CheckoutSessionPayload) => {
  const response = await api.post<CheckoutSession>("/checkout/public/session", payload);
  return response.data;
};

export const createUpgradeCheckoutSession = async (offerKey: string, couponCode?: string | null) => {
  const response = await api.post<CheckoutSession>("/checkout/public/session/upgrade", {
    offer_key: offerKey,
    coupon_code: couponCode || null,
  });
  return response.data;
};

/** Chave usada na rota do checkout para a renovação do plano antigo (não é uma oferta do Admin Master). */
export const LEGACY_RENEWAL_OFFER_KEY = "renovacao-assinatura";

/** Aparência do checkout e resumo da renovação do cliente logado (plano, ciclo e valor vêm do servidor). */
export const getLegacyRenewalCheckoutConfig = async () => {
  const response = await api.get<CheckoutPublicConfig>("/checkout/public/renewal/config");
  return response.data;
};

/** Renovação no contrato do cliente: serve qualquer cliente pago, não só os planos antigos. */
export const createLegacyRenewalCheckoutSession = async () => {
  const response = await api.post<CheckoutSession>("/checkout/public/session/renewal");
  return response.data;
};

/**
 * Upgrade do plano antigo (Profissional ou Agência) para o plano único. O cliente escolhe só o
 * ciclo; a oferta e o valor (cheio, sem promoção) são decididos no servidor.
 */
export const createLegacyUpgradeCheckoutSession = async (billingCycle: BillingCycle) => {
  const response = await api.post<CheckoutSession>("/checkout/public/session/legacy-upgrade", {
    billing_cycle: billingCycle,
  });
  return response.data;
};

export const updateUpgradeCheckoutSessionDetails = async (
  token: string,
  payload: Pick<
    CheckoutSessionPayload,
    "customer_name" | "customer_email" | "customer_document" | "customer_phone" | "customer_zipcode"
  >
) => {
  const response = await api.put<CheckoutSession>(`/checkout/public/session/${encodeURIComponent(token)}/upgrade-details`, payload);
  return response.data;
};

export const previewCheckoutCoupon = async (payload: CheckoutCouponPreviewPayload) => {
  const response = await api.post<CheckoutCouponPreview>("/checkout/public/coupon-preview", payload);
  return response.data;
};

export const getCheckoutSession = async (token: string) => {
  const response = await api.get<CheckoutSession>(`/checkout/public/session/${token}`);
  return response.data;
};

export const refreshCheckoutSession = async (token: string) => {
  const response = await api.post<CheckoutSession>(`/checkout/public/session/${token}/refresh`);
  return response.data;
};

export const startPixCheckout = async (token: string) => {
  const response = await api.post<CheckoutSession>(`/checkout/public/session/${token}/pix`);
  return response.data;
};

export const startCardCheckout = async (token: string, payload: CheckoutCardPayload) => {
  const response = await api.post<CheckoutSession>(`/checkout/public/session/${token}/card`, payload);
  return response.data;
};

export const finishCheckoutPassword = async (token: string, password: string) => {
  const response = await api.post<{ detail: string; email: string }>(`/checkout/public/session/${token}/password`, {
    token,
    password,
  });
  return response.data;
};

export const trackCheckoutEvent = async (token: string, payload: CheckoutTrackPayload) => {
  await api.post<{ ok: boolean }>(`/checkout/public/session/${token}/track`, payload);
};

export const getAdminCheckoutTracking = async (offerKey?: string, limit = 200) => {
  const response = await api.get<CheckoutTrackingItem[]>("/admin/checkout-settings/tracking", {
    params: { offer_key: offerKey || undefined, limit },
  });
  return response.data;
};

export const getAdminCheckoutTrackingDocument = async (customerDocument: string, offerKey?: string) => {
  const response = await api.get<CheckoutTrackingDocumentDetail>(`/admin/checkout-settings/tracking/document/${encodeURIComponent(customerDocument)}`, {
    params: { offer_key: offerKey || undefined },
  });
  return response.data;
};

export const getAdminCheckoutOfferReports = async (params?: { startDate?: string | null; endDate?: string | null }) => {
  const response = await api.get<CheckoutOfferReportItem[]>("/admin/checkout-settings/reports/offers", {
    params: {
      start_date: params?.startDate || undefined,
      end_date: params?.endDate || undefined,
    },
  });
  return response.data;
};
