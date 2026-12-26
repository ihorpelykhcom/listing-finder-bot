import type { D1Database } from '@cloudflare/workers-types';

export interface Env {
  DB: D1Database;
  BOT_TOKEN: string;
  WEBHOOK_SECRET: string;
  BACKEND_API_URL?: string;
  INTERNAL_API_SECRET?: string;
  NVIDIA_API_KEY?: string;
  AI_BASE_URL?: string;
  AI_MODEL?: string;
  AGENCY_NAME?: string;
  ADMIN_IDS?: string;
  TIME_ZONE?: string;
}

export interface AppConfig {
  readonly botToken: string;
  readonly webhookSecret: string;
  readonly backendApiUrl: string;
  readonly internalApiSecret: string;
  readonly nvidiaApiKey: string;
  readonly aiBaseUrl: string;
  readonly aiModel: string;
  readonly agencyName: string;
  readonly adminIds: ReadonlySet<string>;
  readonly timeZone: string;
  readonly db: D1Database;
}

export type WaitUntilFn = (promise: Promise<unknown>) => void;

export type DealType = 'rent' | 'buy';
export type PropertyType = 'apartment' | 'house';
export type ListingStatus = 'active' | 'paused' | 'sold' | 'rented';
export type LeadStatus = 'new' | 'in_progress' | 'viewing' | 'closed';
export type CarouselMode = 'search' | 'all' | 'fav' | 'ai';
export type SortOption = 'newest' | 'price_asc' | 'price_desc' | 'area_desc';

export interface ListingRow {
  id: number;
  deal_type: DealType;
  property_type: PropertyType;
  title: string;
  city: string;
  district: string;
  rooms: number;
  area_sqm: number;
  floor_info: string;
  price_usd: number;
  metro: string;
  pets_allowed: number;
  has_generator: number;
  near_metro: number;
  description: string;
  photos_json: string;
  active: number;
  status?: ListingStatus;
  created_at: number;
  updated_at: number;
}

export interface Listing extends ListingRow {
  photos: string[];
}

export interface ListingFilter {
  dealType?: DealType | null;
  propertyType?: PropertyType | null;
  district?: string | null;
  rooms?: number | null;
  maxPriceUsd?: number | null;
  petsAllowed?: boolean;
  hasGenerator?: boolean;
  nearMetro?: boolean;
  sort?: SortOption;
  aiMatchedIds?: number[] | null;
}

export interface SavedSearchRow {
  id: number;
  telegram_id: string;
  deal_type: DealType | null;
  district: string | null;
  rooms: number | null;
  max_price_usd: number | null;
  pets_allowed: number;
  has_generator: number;
  near_metro: number;
  active: number;
  created_at: number;
}

export interface AlertMatchCriteria {
  deal_type?: DealType | null;
  district?: string | null;
  rooms?: number | null;
  max_price_usd?: number | null;
  pets_allowed?: number | boolean;
  has_generator?: number | boolean;
  near_metro?: number | boolean;
}

export interface ListingMatchTarget {
  deal_type: DealType;
  district: string;
  rooms: number;
  price_usd: number;
  pets_allowed: number;
  has_generator: number;
  near_metro: number;
}

export interface UserRow {
  telegram_id: string;
  username: string | null;
  first_name: string | null;
  phone: string | null;
}

export interface AdminDraft {
  dealType?: DealType;
  propertyType?: PropertyType;
  title?: string;
  city?: string;
  district?: string;
  rooms?: number;
  areaSqm?: number;
  floorInfo?: string;
  priceUsd?: number;
  metro?: string;
  petsAllowed?: boolean;
  hasGenerator?: boolean;
  nearMetro?: boolean;
  description?: string;
  photos: string[];
}

export interface UserSession {
  telegram_id: string;
  step: string | null;
  filter: ListingFilter;
  pending_listing_id: number | null;
  admin_draft: AdminDraft | null;
}

export interface SessionPatch {
  step?: string | null;
  filter?: ListingFilter;
  pendingListingId?: number | null;
  adminDraft?: AdminDraft | null;
}

export interface LeadListItem {
  id: number;
  telegram_id: string;
  listing_id: number;
  client_name: string;
  client_phone: string;
  status: LeadStatus;
  preferred_time?: string | null;
  created_at: number;
  listing_title: string | null;
  price_usd: number | null;
  deal_type: DealType | null;
}

export interface LeadDetailRow extends LeadListItem {
  district: string | null;
  updated_at: number;
}

export interface AdminAnalytics {
  activeListings: number;
  totalLeads: number;
  newLeads: number;
  activeAlerts: number;
}

export interface AiRecommendationResult {
  reply: string | null;
  matchedIds: number[] | null;
  filter: ListingFilter;
}

export interface AiSearchParser {
  recommendListings(
    query: string,
    allListings: Listing[],
    knownDistricts?: string[],
  ): Promise<AiRecommendationResult>;
  parseListingDraftFromText(rawText: string, knownDistricts?: string[]): Promise<AdminDraft | null>;
}
