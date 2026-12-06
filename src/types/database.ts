export type UserRole = "CONDUCTOR" | "ADMIN_GRIFO" | "SUPER_ADMIN";
export type RegisterableRole = "CONDUCTOR" | "ADMIN_GRIFO";

export type StationStatus = "PENDIENTE" | "APROBADO" | "RECHAZADO" | "SUSPENDIDO";
export type FuelType = "REGULAR" | "PREMIUM" | "DIESEL" | "GLP" | "GNV";
export type SubscriptionPlan = "GRATUITO" | "BASICO" | "PRO" | "CORPORATIVO";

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
    };
    Views: {
      [_ in never]: never;
    };
    Functions: {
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
    };
    Enums: {
      user_role: UserRole;
      station_status: StationStatus;
      fuel_type: FuelType;
      subscription_plan: SubscriptionPlan;
    };
  };
};
