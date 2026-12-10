export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[];

export type UserRole = "CONDUCTOR" | "ADMIN_GRIFO" | "SUPER_ADMIN";
export type RegisterableRole = "CONDUCTOR" | "ADMIN_GRIFO";

export type StationStatus = "PENDIENTE" | "APROBADO" | "RECHAZADO" | "SUSPENDIDO";
export type FuelType = "REGULAR" | "PREMIUM" | "DIESEL" | "GLP" | "GNV";
export type SubscriptionPlan = "GRATUITO" | "BASICO" | "PRO" | "CORPORATIVO";
export type SubscriptionStatus = "ACTIVA" | "PENDIENTE" | "CANCELADA" | "VENCIDA";
export type RouteAdCategory =
  | "TALLER"
  | "AUTOPARTES"
  | "LLANTERIA"
  | "LUBRICENTRO"
  | "LAVADERO"
  | "GRUA"
  | "OTRO";

export type SealState = "VIGENTE" | "SUSPENDIDO" | "SIN_VERIFICAR" | "PRECIOS_DESACTUALIZADOS" | "SIN_CONFIRMACIONES" | "CON_REPORTES";
export type AdReviewState = "PENDIENTE" | "APROBADO" | "RECHAZADO" | "SUSPENDIDO";
export type StationReportTopic = "IDENTIDAD" | "UBICACION" | "HORARIO" | "SERVICIOS" | "FOTOGRAFIA" | "OTRO";
type StationReportRow = {
  id: string; station_id: string; user_id: string; topic: StationReportTopic; description: string;
  created_at: string; resolved_at: string | null; resolution: string | null;
};
export type PublicStation = Pick<GasStationRow, "name" | "address" | "district" | "latitude" | "longitude"> & {
  station_id: string;
  seal: SealState;
  verified: boolean;
};
export type PublicAd = Pick<RouteAdRow, "id" | "business_name" | "category" | "description" | "address" |
  "district" | "latitude" | "longitude" | "phone" | "whatsapp" | "hours_description" | "promotion"> & {
  ends_at: string;
  distance_meters: number | null;
};
export type ReleaseSettings = {
  singleton: boolean;
  max_price_age_hours: number;
  confirmation_age_hours: number;
  min_confirmers: number;
  max_open_reports: number;
  weekly_ad_price: number;
  require_verified_identity: boolean;
};

export type HuamangaDistrict =
  | "Ayacucho"
  | "Carmen Alto"
  | "San Juan Bautista"
  | "Jesús Nazareno"
  | "Andrés Avelino Cáceres Dorregaray";

export type ProfileRow = {
  id: string;
  email: string;
  full_name: string | null;
  avatar_url: string | null;
  role: UserRole;
  role_assigned_at: string | null;
  preferred_district: HuamangaDistrict | null;
  created_at: string;
  updated_at: string;
};

export type GasStationRow = {
  id: string;
  owner_id: string;
  ruc: string;
  name: string;
  brand: string | null;
  address: string;
  district: HuamangaDistrict;
  latitude: number;
  longitude: number;
  location: unknown;
  phone: string | null;
  services: Json;
  hours: Json;
  payment_methods: string[];
  verification_source: string | null;
  verification_reference: string | null;
  seal_reason: string | null;
  status: StationStatus;
  is_transparent_sealed: boolean;
  qr_code_token: string | null;
  reviewed_by: string | null;
  reviewed_at: string | null;
  rejection_reason: string | null;
  created_at: string;
  updated_at: string;
};

export type FuelPriceRow = {
  id: string;
  station_id: string;
  fuel_type: FuelType;
  price: number;
  in_stock: boolean;
  updated_by: string | null;
  updated_at: string;
};

export type PriceConfirmationRow = {
  id: string;
  station_id: string;
  fuel_type: FuelType;
  user_id: string;
  reported_price: number;
  is_accurate: boolean;
  comment: string | null;
  observed_price_at: string | null;
  resolved_at: string | null;
  resolution: string | null;
  created_at: string;
};

export type FlashOfferRow = {
  id: string;
  station_id: string;
  title: string;
  description: string | null;
  fuel_type: FuelType | null;
  discount_amount: number | null;
  promo_price: number | null;
  starts_at: string;
  expires_at: string;
  is_active: boolean;
  created_at: string;
};

export type SubscriptionRow = {
  id: string;
  user_id: string;
  station_id: string | null;
  plan: SubscriptionPlan;
  price_pen: number;
  status: SubscriptionStatus;
  starts_at: string;
  ends_at: string | null;
  created_at: string;
  updated_at: string;
};

export type RouteAdRow = {
  id: string;
  business_name: string;
  category: RouteAdCategory;
  description: string | null;
  address: string;
  district: HuamangaDistrict;
  phone: string | null;
  latitude: number;
  longitude: number;
  location: unknown;
  radius_meters: number;
  review_status: AdReviewState;
  review_note: string | null;
  hours_description: string | null;
  whatsapp: string | null;
  promotion: string | null;
  weekly_price: number | null;
  is_active: boolean;
  starts_at: string;
  ends_at: string | null;
  created_by: string | null;
  created_at: string;
  updated_at: string;
};

export type Database = {
  public: {
    Tables: {
      station_information_reports: {
        Row: StationReportRow;
        Insert: never;
        Update: never;
        Relationships: [];
      };
      release_2_settings: {
        Row: ReleaseSettings;
        Insert: Partial<ReleaseSettings>;
        Update: Partial<ReleaseSettings>;
        Relationships: [];
      };
      profiles: {
        Row: ProfileRow;
        Insert: {
          id: string;
          email: string;
          full_name?: string | null;
          avatar_url?: string | null;
          role?: UserRole;
          preferred_district?: HuamangaDistrict | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          email?: string;
          full_name?: string | null;
          avatar_url?: string | null;
          role?: UserRole;
          preferred_district?: HuamangaDistrict | null;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      gas_stations: {
        Row: GasStationRow;
        Insert: {
          id?: string;
          owner_id: string;
          ruc: string;
          name: string;
          brand?: string | null;
          address: string;
          district: HuamangaDistrict;
          latitude: number;
          longitude: number;
          location?: unknown;
          phone?: string | null;
          services?: Json;
          status?: StationStatus;
          is_transparent_sealed?: boolean;
          qr_code_token?: string | null;
          reviewed_by?: string | null;
          reviewed_at?: string | null;
          rejection_reason?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          hours?: Json;
          payment_methods?: string[];
          id?: string;
          owner_id?: string;
          ruc?: string;
          name?: string;
          brand?: string | null;
          address?: string;
          district?: HuamangaDistrict;
          latitude?: number;
          longitude?: number;
          location?: unknown;
          phone?: string | null;
          services?: Json;
          status?: StationStatus;
          is_transparent_sealed?: boolean;
          qr_code_token?: string | null;
          reviewed_by?: string | null;
          reviewed_at?: string | null;
          rejection_reason?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      fuel_prices: {
        Row: FuelPriceRow;
        Insert: {
          id?: string;
          station_id: string;
          fuel_type: FuelType;
          price: number;
          in_stock?: boolean;
          updated_by?: string | null;
          updated_at?: string;
        };
        Update: {
          id?: string;
          station_id?: string;
          fuel_type?: FuelType;
          price?: number;
          in_stock?: boolean;
          updated_by?: string | null;
          updated_at?: string;
        };
        Relationships: [];
      };
      price_confirmations: {
        Row: PriceConfirmationRow;
        Insert: {
          id?: string;
          station_id: string;
          fuel_type: FuelType;
          user_id: string;
          reported_price: number;
          is_accurate: boolean;
          comment?: string | null;
          created_at?: string;
        };
        Update: {
          id?: string;
          station_id?: string;
          fuel_type?: FuelType;
          user_id?: string;
          reported_price?: number;
          is_accurate?: boolean;
          comment?: string | null;
          created_at?: string;
        };
        Relationships: [];
      };
      flash_offers: {
        Row: FlashOfferRow;
        Insert: {
          id?: string;
          station_id: string;
          title: string;
          description?: string | null;
          fuel_type?: FuelType | null;
          discount_amount?: number | null;
          promo_price?: number | null;
          starts_at?: string;
          expires_at: string;
          is_active?: boolean;
          created_at?: string;
        };
        Update: {
          id?: string;
          station_id?: string;
          title?: string;
          description?: string | null;
          fuel_type?: FuelType | null;
          discount_amount?: number | null;
          promo_price?: number | null;
          starts_at?: string;
          expires_at?: string;
          is_active?: boolean;
          created_at?: string;
        };
        Relationships: [];
      };
      subscriptions: {
        Row: SubscriptionRow;
        Insert: {
          id?: string;
          user_id: string;
          station_id?: string | null;
          plan?: SubscriptionPlan;
          price_pen?: number;
          status?: SubscriptionStatus;
          starts_at?: string;
          ends_at?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          user_id?: string;
          station_id?: string | null;
          plan?: SubscriptionPlan;
          price_pen?: number;
          status?: SubscriptionStatus;
          starts_at?: string;
          ends_at?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      route_ads: {
        Row: RouteAdRow;
        Insert: {
          id?: string;
          business_name: string;
          category: RouteAdCategory;
          description?: string | null;
          address: string;
          district: HuamangaDistrict;
          phone?: string | null;
          latitude: number;
          longitude: number;
          location?: unknown;
          radius_meters?: number;
          is_active?: boolean;
          starts_at?: string;
          ends_at?: string | null;
          created_by?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          business_name?: string;
          category?: RouteAdCategory;
          description?: string | null;
          address?: string;
          district?: HuamangaDistrict;
          phone?: string | null;
          latitude?: number;
          longitude?: number;
          location?: unknown;
          radius_meters?: number;
          is_active?: boolean;
          starts_at?: string;
          ends_at?: string | null;
          created_by?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
    };
    Views: {
      [_ in never]: never;
    };
    Functions: {
      get_release_2_stations: { Args: Record<PropertyKey, never>; Returns: PublicStation[] };
      get_release_2_station: { Args: { target: string }; Returns: Json };
      get_release_2_managed_seal: { Args: { target: string }; Returns: SealState | null };
      submit_price_feedback: {
        Args: { target_station: string; target_fuel: FuelType; expected_at: string; matches_price: boolean; observed_price: number; notes?: string };
        Returns: number;
      };
      manage_release_2_station: {
        Args: { target: string; decision: string; note?: string; registry_reference?: string; identity_source?: string };
        Returns: undefined;
      };
      resolve_release_2_report: { Args: { target: string; resolution_note: string }; Returns: undefined };
      set_release_2_user_role: { Args: { target: string; assigned_role: UserRole }; Returns: undefined };
      get_release_2_ad_rate: { Args: Record<PropertyKey, never>; Returns: number };
      get_release_2_ads: { Args: { ref_lat?: number; ref_lng?: number }; Returns: PublicAd[] };
      submit_release_2_ad: {
        Args: {
          ad_name: string; ad_category: RouteAdCategory; ad_description: string | null; ad_address: string;
          ad_district: HuamangaDistrict; ad_lat: number; ad_lng: number; ad_phone: string | null;
          ad_whatsapp: string | null; ad_hours: string | null; ad_promotion: string | null; ad_starts: string; ad_ends: string;
          target?: string;
        };
        Returns: string;
      };
      review_release_2_ad: { Args: { target: string; decision: AdReviewState; notes: string }; Returns: undefined };
      manage_release_2_subscription: { Args: { target: string; decision: string }; Returns: undefined };
      report_release_2_station: { Args: { target: string; report_topic: StationReportTopic; notes: string }; Returns: number };
      resolve_release_2_station_report: { Args: { target: string; resolution_note: string }; Returns: undefined };
      get_public_fuel_prices: {
        Args: { requested_fuel: FuelType };
        Returns: {
          station_id: string;
          name: string;
          address: string;
          district: HuamangaDistrict;
          latitude: number;
          longitude: number;
          price: number;
          in_stock: boolean;
          updated_at: string;
        }[];
      };
      is_super_admin: {
        Args: Record<PropertyKey, never>;
        Returns: boolean;
      };
      set_initial_registration_role: {
        Args: {
          requested_role: UserRole;
        };
        Returns: UserRole;
      };
      get_nearby_route_ads: {
        Args: {
          ref_lat: number;
          ref_lng: number;
          max_distance_meters?: number;
        };
        Returns: {
          id: string;
          business_name: string;
          category: string;
          description: string | null;
          address: string;
          district: string;
          phone: string | null;
          latitude: number;
          longitude: number;
          distance_meters: number;
        }[];
      };
    };
    Enums: {
      user_role: UserRole;
      station_status: StationStatus;
      fuel_type: FuelType;
      subscription_plan: SubscriptionPlan;
    };
  };
};
