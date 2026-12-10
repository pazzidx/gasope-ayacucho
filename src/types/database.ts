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
  | "OTRO";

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
  specialty: string | null;
  coupon_text: string | null;
  weekly_plan_pen: number;
  description: string | null;
  address: string;
  district: HuamangaDistrict;
  phone: string | null;
  latitude: number;
  longitude: number;
  location: unknown;
  radius_meters: number;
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
          specialty?: string | null;
          coupon_text?: string | null;
          weekly_plan_pen?: number;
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
          specialty?: string | null;
          coupon_text?: string | null;
          weekly_plan_pen?: number;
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
      get_public_fuel_prices: {
        Args: { requested_fuel: FuelType };
        Returns: {
          station_id: string;
          name: string;
          brand?: string | null;
          address: string;
          district: HuamangaDistrict;
          latitude: number;
          longitude: number;
          price: number;
          in_stock: boolean;
          updated_at: string;
          is_transparent_sealed?: boolean;
          qr_code_token?: string | null;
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
          specialty?: string | null;
          coupon_text?: string | null;
          weekly_plan_pen?: number;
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
