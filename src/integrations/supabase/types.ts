export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export type Database = {
  // Allows to automatically instantiate createClient with right options
  // instead of createClient<Database, { PostgrestVersion: 'XX' }>(URL, KEY)
  __InternalSupabase: {
    PostgrestVersion: "17.2"
  }
  public: {
    Tables: {
      expenses: {
        Row: {
          amount: number
          created_at: string
          id: string
          line_item_id: string
          note: string
          occurred_on: string
          user_id: string
          wallet: string
        }
        ComputedFields: never
        Insert: {
          amount: number
          created_at?: string
          id?: string
          line_item_id: string
          note?: string
          occurred_on?: string
          user_id?: string
          wallet?: string
        }
        Update: {
          amount?: number
          created_at?: string
          id?: string
          line_item_id?: string
          note?: string
          occurred_on?: string
          user_id?: string
          wallet?: string
        }
        Relationships: [
          {
            foreignKeyName: "expenses_line_item_id_fkey"
            columns: ["line_item_id"]
            isOneToOne: false
            referencedRelation: "line_items"
            referencedColumns: ["id"]
          },
        ]
      }
      line_items: {
        Row: {
          active: boolean
          base_weekly: number
          bucket: string
          contingency_weekly: number
          created_at: string
          id: string
          name: string
          sort: number
          user_id: string
        }
        ComputedFields: never
        Insert: {
          active?: boolean
          base_weekly?: number
          bucket: string
          contingency_weekly?: number
          created_at?: string
          id?: string
          name: string
          sort?: number
          user_id?: string
        }
        Update: {
          active?: boolean
          base_weekly?: number
          bucket?: string
          contingency_weekly?: number
          created_at?: string
          id?: string
          name?: string
          sort?: number
          user_id?: string
        }
        Relationships: []
      }
      profiles: {
        Row: {
          checking_target: number
          created_at: string
          display_name: string
          fuel_cashout: number
          fuel_price: number
          fuel_topup_litres: number
          fuel_weekly_drive: number
          id: string
          open_checking: number
          open_emergency: number
          open_fuel: number
          open_savings: number
          open_tuition: number
          payday_day: number
          savings_monthly: number
          setup_done: boolean
          tuition_monthly: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          checking_target?: number
          created_at?: string
          display_name?: string
          fuel_cashout?: number
          fuel_price?: number
          fuel_topup_litres?: number
          fuel_weekly_drive?: number
          id: string
          open_checking?: number
          open_emergency?: number
          open_fuel?: number
          open_savings?: number
          open_tuition?: number
          payday_day?: number
          savings_monthly?: number
          setup_done?: boolean
          tuition_monthly?: number
          updated_at?: string
        }
        Update: {
          checking_target?: number
          created_at?: string
          display_name?: string
          fuel_cashout?: number
          fuel_price?: number
          fuel_topup_litres?: number
          fuel_weekly_drive?: number
          id?: string
          open_checking?: number
          open_emergency?: number
          open_fuel?: number
          open_savings?: number
          open_tuition?: number
          payday_day?: number
          savings_monthly?: number
          setup_done?: boolean
          tuition_monthly?: number
          updated_at?: string
        }
        Relationships: []
      }
      transactions: {
        Row: {
          amount: number
          category: string
          created_at: string
          id: string
          kind: string
          note: string
          occurred_on: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          amount: number
          category?: string
          created_at?: string
          id?: string
          kind: string
          note?: string
          occurred_on?: string
          user_id?: string
        }
        Update: {
          amount?: number
          category?: string
          created_at?: string
          id?: string
          kind?: string
          note?: string
          occurred_on?: string
          user_id?: string
        }
        Relationships: []
      }
      wallet_moves: {
        Row: {
          amount: number
          batch_id: string | null
          created_at: string
          id: string
          kind: string
          note: string
          occurred_on: string
          user_id: string
          wallet: string
        }
        ComputedFields: never
        Insert: {
          amount: number
          batch_id?: string | null
          created_at?: string
          id?: string
          kind: string
          note?: string
          occurred_on?: string
          user_id?: string
          wallet: string
        }
        Update: {
          amount?: number
          batch_id?: string | null
          created_at?: string
          id?: string
          kind?: string
          note?: string
          occurred_on?: string
          user_id?: string
          wallet?: string
        }
        Relationships: []
      }
      week_closes: {
        Row: {
          action: string
          amount: number
          batch_id: string | null
          closed_at: string
          user_id: string
          week_start: string
        }
        ComputedFields: never
        Insert: {
          action: string
          amount: number
          batch_id?: string | null
          closed_at?: string
          user_id?: string
          week_start: string
        }
        Update: {
          action?: string
          amount?: number
          batch_id?: string | null
          closed_at?: string
          user_id?: string
          week_start?: string
        }
        Relationships: []
      }
    }
    Views: {
      monthly_totals: {
        Row: {
          expenses: number | null
          income: number | null
          month: string | null
          user_id: string | null
        }
        ComputedFields: never
        Relationships: []
      }
    }
    Functions: {
      close_week: {
        Args: { p_action: string; p_amount: number; p_week_start: string }
        Returns: undefined
      }
      ensure_setup: { Args: Record<PropertyKey, never>; Returns: undefined }
      reopen_week: { Args: { p_week_start: string }; Returns: undefined }
      wallet_balances: {
        Args: { as_of: string }
        Returns: {
          balance: number
          wallet: string
        }[]
      }
      week_line_spend: {
        Args: { week_start: string }
        Returns: {
          bucket: string
          line_item_id: string
          name: string
          spent: number
        }[]
      }
      week_transfers: { Args: { week_start: string }; Returns: number }
    }
    Enums: {
      [_ in never]: never
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
}

type DatabaseWithoutInternals = Omit<Database, "__InternalSupabase">

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] &
        DefaultSchema["Views"])
    ? (DefaultSchema["Tables"] &
        DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R
      }
      ? R
      : never
    : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I
      }
      ? I
      : never
    : never

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U
      }
      ? U
      : never
    : never

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    | keyof DefaultSchema["Enums"]
    | { schema: keyof DatabaseWithoutInternals },
  EnumName extends (DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never) = never,
> = DefaultSchemaEnumNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
    ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
    : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends (PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never) = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never

export const Constants = {
  public: {
    Enums: {},
  },
} as const
